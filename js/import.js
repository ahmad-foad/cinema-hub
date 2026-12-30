// Reads the files Letterboxd, IMDb and Movie Night let you download, and works out which films they mean.
//
// Interface:
//   readExport(files)            -> Promise<{ from, rated, saved, unrated, other }>   files: File[] from an <input> or a drop
//        rated: [{ id|null, title, year, rating 1-5, note, at, film? }]   saved: [{ id|null, title, year }]
//        unrated: films marked as watched without stars.  other: rows we don't keep (episodes, games).
//        Throws Error("unknown_file") when none of the files is an export we know.
//   identify(items, { onProgress }) -> Promise<{ found, missing }>    fills in every missing IMDb id it can
//   parseCSV(text), unzip(buffer), pickMatch(item, candidates)        pure pieces, exported for the tests
//
// Letterboxd exports have no IMDb ids, only a title and a year. Those are looked up in our own saved films
// first, then on Wikidata, forty at a time. OMDb is never used here: a big diary would empty the site's
// shared daily allowance.

import { loadTop } from "./top-list.js";

/* ----- Files ---------------------------------------------------------------- */

export function parseCSV(text) {
    const rows = [];
    let row = [];
    let cell = "";
    let quoted = false;
    const s = text.replace(/^\uFEFF/, "");
    for (let i = 0; i < s.length; i++) {
        const c = s[i];
        if (quoted) {
            if (c !== '"') cell += c;
            else if (s[i + 1] === '"') { cell += '"'; i++; }
            else quoted = false;
        } else if (c === '"') quoted = true;
        else if (c === ",") { row.push(cell); cell = ""; }
        else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
        else if (c !== "\r") cell += c;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    const [head, ...rest] = rows;
    if (!head) return [];
    return rest.filter((r) => r.some(Boolean)).map((r) => Object.fromEntries(head.map((name, i) => [name.trim(), (r[i] ?? "").trim()])));
}

// A small ZIP reader: the list at the end of the file says where everything is.
export async function unzip(buffer) {
    const view = new DataView(buffer);
    const bytes = new Uint8Array(buffer);
    let end = buffer.byteLength - 22;
    while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
    if (end < 0) throw new Error("unknown_file");
    const files = {};
    let at = view.getUint32(end + 16, true);
    for (let n = view.getUint16(end + 10, true); n > 0; n--) {
        if (view.getUint32(at, true) !== 0x02014b50) throw new Error("unknown_file");
        const method = view.getUint16(at + 10, true);
        const size = view.getUint32(at + 20, true);
        const full = view.getUint32(at + 24, true);
        const nameLength = view.getUint16(at + 28, true);
        const skip = view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
        const local = view.getUint32(at + 42, true);
        const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
        at += 46 + nameLength + skip;
        // Only the lists at the top: "deleted/", "orphaned/" and "likes/" are not your diary.
        if (!/^[^/]+\.csv$/i.test(name) || full > 30e6) continue;
        const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
        const data = new Blob([bytes.subarray(start, start + size)]);
        files[name.toLowerCase()] = method === 0 ? await data.text() : await new Response(data.stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
    }
    return files;
}

const stars = (value, outOf) => Math.min(5, Math.max(1, Math.round((Number(value) * 5) / outOf)));
const noon = (date) => { const d = new Date(/^\d{4}-\d\d-\d\d$/.test(date) ? `${date}T12:00:00Z` : date || NaN); return Number.isNaN(+d) ? new Date().toISOString() : d.toISOString(); };
const plain = (html) => {
    const text = html.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]*>/g, "").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
    return text.length <= 140 ? text : `${text.slice(0, 139).replace(/\s+\S*$/, "")}…`;
};

function fromImdb(rows, out) {
    for (const r of rows) {
        const kind = r["Title Type"] || "";
        const type = /mini ?series|tv ?series/i.test(kind) ? "series" : /episode|game|podcast|music/i.test(kind) ? null : "movie";
        if (!type || !/^tt\d+$/.test(r.Const)) { out.other++; continue; }
        const base = { id: r.Const, title: r.Title, year: r.Year };
        if ("Position" in r) { out.saved.push(base); continue; }
        if (!Number(r["Your Rating"])) { out.unrated++; continue; }
        out.rated.push({
            ...base, rating: stars(r["Your Rating"], 10), note: "", at: noon(r["Date Rated"]),
            film: {
                title: r.Title, year: r.Year, type,
                runtime: Number(r["Runtime (mins)"]) || null,
                genres: (r.Genres || "").split(/,\s*/).filter(Boolean),
                director: (r.Directors || "").split(/,\s*/).filter(Boolean),
                imdb: Number(r["IMDb Rating"]) || null,
            },
        });
    }
}

function fromLetterboxd(files, out) {
    const key = (r) => `${r.Name}|${r.Year}`;
    const base = (r) => ({ id: null, title: r.Name, year: r.Year });
    const seen = new Map();
    // Oldest first, so the latest viewing and the latest words win.
    const byDate = (rows) => [...rows].sort((a, b) => (a["Watched Date"] || a.Date || "").localeCompare(b["Watched Date"] || b.Date || ""));
    for (const r of byDate([...(files.diary || []), ...(files.reviews || [])])) {
        const old = seen.get(key(r)) || {};
        seen.set(key(r), { rating: r.Rating || old.rating, at: r["Watched Date"] || r.Date || old.at, note: r.Review ? plain(r.Review) : old.note });
    }
    const rated = new Map();
    for (const r of files.ratings || []) if (Number(r.Rating)) rated.set(key(r), { row: r, rating: r.Rating });
    for (const r of [...(files.diary || []), ...(files.reviews || [])]) {
        if (!rated.has(key(r)) && Number(seen.get(key(r)).rating)) rated.set(key(r), { row: r, rating: seen.get(key(r)).rating });
    }
    for (const [k, { row, rating }] of rated) {
        const more = seen.get(k) || {};
        out.rated.push({ ...base(row), rating: stars(rating, 5), note: more.note || "", at: noon(more.at || row.Date) });
    }
    const watched = new Set([...(files.watched || []), ...(files.diary || [])].map(key));
    out.unrated += [...watched].filter((k) => !rated.has(k)).length;
    out.saved.push(...(files.watchlist || []).map(base));
}

function fromMovieNight(data, out) {
    for (const e of data.diary || []) {
        if (/^tt\d+$/.test(e.id) && e.rating >= 1 && e.rating <= 5) out.rated.push({ id: e.id, title: e.title || e.id, year: e.year || "", rating: Math.round(e.rating), note: String(e.note || "").slice(0, 140), at: noon(e.at) });
    }
    for (const t of data.watchlist || []) if (/^tt\d+$/.test(t.id)) out.saved.push({ id: t.id, title: t.title || t.id, year: t.year || "" });
}

export async function readExport(files) {
    const out = { from: "", rated: [], saved: [], unrated: 0, other: 0 };
    const letterboxd = {};
    for (const file of files) {
        if (/\.json$/i.test(file.name)) {
            let data;
            try { data = JSON.parse(await file.text()); } catch { continue; }
            if (data?.app === "Movie Night") { fromMovieNight(data, out); out.from ||= "Movie Night"; }
            continue;
        }
        const zipped = /\.zip$/i.test(file.name);
        const texts = zipped ? await unzip(await file.arrayBuffer()) : { [file.name.toLowerCase()]: await file.text() };
        for (const [name, text] of Object.entries(texts)) {
            const rows = parseCSV(text);
            if (!rows.length) continue;
            if ("Const" in rows[0]) { fromImdb(rows, out); out.from ||= "IMDb"; }
            else if ("Name" in rows[0] && "Year" in rows[0]) {
                const kind = "Review" in rows[0] ? "reviews" : "Watched Date" in rows[0] ? "diary" : "Rating" in rows[0] ? "ratings" : /watchlist/.test(name) ? "watchlist" : /watched/.test(name) ? "watched" : null;
                if (kind) { letterboxd[kind] = [...(letterboxd[kind] || []), ...rows]; out.from ||= "Letterboxd"; }
            }
        }
    }
    fromLetterboxd(letterboxd, out);
    if (!out.from) throw new Error("unknown_file");
    return out;
}

/* ----- Which film is it? ------------------------------------------------------ */

const simple = (title) => String(title).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, "and").replace(/[^\p{L}\p{N}]+/gu, "");

// candidates: [{ id, years: [2019], links, film }]. The year may be one out (festival or cinema release).
// Two films with the same name in the same year: the better known one.
export function pickMatch(item, candidates) {
    const year = parseInt(item.year, 10);
    const gap = (c) => Math.min(...c.years.map((y) => Math.abs(y - year)));
    return candidates
        .filter((c) => c.years.length && (!year || gap(c) <= 1))
        .sort((a, b) => (year ? gap(a) - gap(b) : 0) || b.links - a.links)[0] || null;
}

const GENRES = [[/documentary/, "Documentary"], [/science fiction|sci-fi/, "Sci-Fi"], [/drama/, "Drama"], [/comedy/, "Comedy"], [/horror/, "Horror"], [/thriller/, "Thriller"], [/action/, "Action"],
    [/adventure/, "Adventure"], [/crime|gangster|heist/, "Crime"], [/roman/, "Romance"], [/fantasy/, "Fantasy"], [/animat|anime/, "Animation"], [/\bwar\b/, "War"], [/western/, "Western"],
    [/musical|music/, "Music"], [/biograph/, "Biography"], [/family|children/, "Family"], [/mystery|detective/, "Mystery"], [/histor/, "History"], [/sport/, "Sport"]];
const genresFrom = (labels) => GENRES.filter(([pattern]) => pattern.test(labels.toLowerCase())).map(([, name]) => name);

async function sparql(query) {
    for (let attempt = 0; ; attempt++) {
        try {
            const response = await fetch("https://query.wikidata.org/sparql", {
                method: "POST",
                headers: { accept: "application/sparql-results+json" },
                body: new URLSearchParams({ query }),
            });
            if (!response.ok) throw new Error(`Wikidata ${response.status}`);
            return (await response.json()).results.bindings;
        } catch (error) {
            if (attempt === 2) throw error;
            await new Promise((resolve) => { setTimeout(resolve, 1500 * (attempt + 1)); });
        }
    }
}

const quote = (text) => JSON.stringify(String(text)); // SPARQL strings escape the same way

async function askWikidata(titles) {
    const labels = titles.flatMap((t) => [`${quote(t)}@en`, `${quote(t)}@mul`]).join(" ");
    const rows = await sparql(`SELECT ?label ?film ?imdb ?links (GROUP_CONCAT(DISTINCT STR(YEAR(?date));separator=",") AS ?years)
        WHERE { VALUES ?label { ${labels} } ?film rdfs:label|skos:altLabel ?label; wdt:P345 ?imdb; wikibase:sitelinks ?links; wdt:P577 ?date. FILTER(STRSTARTS(?imdb,"tt")) }
        GROUP BY ?label ?film ?imdb ?links`);
    const found = new Map();
    for (const r of rows) {
        const list = found.get(r.label.value) || [];
        list.push({ id: r.imdb.value, item: r.film.value.split("/").pop(), links: Number(r.links.value), years: r.years.value.split(",").map(Number).filter(Boolean) });
        found.set(r.label.value, list);
    }
    return found;
}

// Director, length and genres, so your taste and your year work without fetching every film.
async function describe(items) {
    const rows = await sparql(`SELECT ?film (GROUP_CONCAT(DISTINCT ?d;separator="|") AS ?directors) (GROUP_CONCAT(DISTINCT ?g;separator="|") AS ?genres) (MAX(?min) AS ?minutes)
        WHERE { VALUES ?film { ${items.map((i) => `wd:${i}`).join(" ")} }
        OPTIONAL { ?film wdt:P57/rdfs:label ?d. FILTER(LANG(?d) = "en") }
        OPTIONAL { ?film wdt:P136/rdfs:label ?g. FILTER(LANG(?g) = "en") }
        OPTIONAL { ?film wdt:P2047 ?min } } GROUP BY ?film`);
    return new Map(rows.map((r) => [r.film.value.split("/").pop(), {
        director: (r.directors?.value || "").split("|").filter(Boolean),
        genres: genresFrom(r.genres?.value || ""),
        runtime: Math.round(Number(r.minutes?.value)) || null,
    }]));
}

const chunk = (list, size) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

async function ourFilms() {
    const [top, titles] = await Promise.all([
        loadTop().catch(() => []),
        fetch("/data/titles.json").then((r) => r.json()).then((d) => Object.values(d.titles)).catch(() => []),
    ]);
    const index = new Map();
    for (const t of [...top, ...titles]) {
        const film = { title: t.title, year: t.year, type: t.type || "movie", runtime: parseInt(t.runtime, 10) || null, genres: t.genres || [], director: [t.director || []].flat(), imdb: t.rating || t.ratings?.imdb || null };
        const key = simple(t.title);
        index.set(key, [...(index.get(key) || []), { id: t.id, years: [parseInt(t.year, 10)], links: 0, film }]);
    }
    return index;
}

export async function identify(items, { onProgress = () => {} } = {}) {
    const found = items.filter((i) => i.id);
    let left = items.filter((i) => !i.id);
    if (!left.length) return { found, missing: [] };

    const ours = await ourFilms();
    left = left.filter((item) => {
        const match = pickMatch(item, ours.get(simple(item.title)) || []);
        if (match) found.push({ ...item, id: match.id, film: match.film });
        return !match;
    });

    const total = left.length;
    const missing = [];
    const toDescribe = [];
    let done = 0;
    for (const group of chunk(left, 40)) {
        const answers = await askWikidata([...new Set(group.map((i) => i.title))]);
        for (const item of group) {
            const match = pickMatch(item, answers.get(item.title) || []);
            if (!match) { missing.push(item); continue; }
            const hit = { ...item, id: match.id };
            found.push(hit);
            toDescribe.push([hit, match.item]);
        }
        done += group.length;
        onProgress(done / total);
    }
    // Nice to have: without it the import still works, only the statistics know less.
    await Promise.all(chunk(toDescribe.filter(([hit]) => hit.rating), 120).slice(0, 12).map(async (group) => {
        const about = await describe(group.map(([, item]) => item)).catch(() => new Map());
        for (const [hit, item] of group) hit.film = { title: hit.title, year: hit.year, type: "movie", ...about.get(item) };
    }));
    return { found, missing };
}
