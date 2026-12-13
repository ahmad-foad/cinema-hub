// People: cast lists, actor and director pages. The only place that knows about Wikidata and Wikipedia.
//
// Interface:
//   castOf(imdbId)            -> Promise<Person[]>  billing order: { id, name, character, photo }
//   getPerson(qid)            -> Promise<Profile | null>
//   worksOf(qid)              -> Promise<Work[]>     newest first; rejects if Wikidata can't be reached
//   matchWorks(qid, imdbIds)  -> Promise<{ wd: imdb }> which of their titles are among these IMDb ids
//   imdbOf(wd)                -> Promise<"tt…" | null>
//   findPerson(name, imdbId?) -> Promise<qid | null>  (uses the film's own credits first, so the right
//                                                     "Chris Evans" is found; then a name search)
//   photoAt(url, width)       -> the same Wikimedia photo at another width
//
// Profile: { id, name, description, photo, photoPage, born, died, birthPlace, deathPlace,
//            bio: { text, url } | null }
// Work:    { wd (Q…), imdb: null, title, year, kind: "movie" | "series", roles: ["cast" | "director"], fame }
//
// Both services are free, need no key and allow browser requests. Results are cached for 7 days,
// so a cast row or a person page costs nothing on a second visit. OMDb is never used here.

const WD = "https://www.wikidata.org/w/api.php";
const WP = "https://en.wikipedia.org/w/api.php";
const CACHE_PREFIX = "cinemaHub.people.v1:";
const CACHE_TTL = 7 * 24 * 60 * 60 * 1000;
const LANGS = "en|mul";

const get = (url, params) =>
    fetch(`${url}?${new URLSearchParams({ format: "json", origin: "*", ...params })}`).then((r) => {
        if (!r.ok) throw new Error(`${r.status}`);
        return r.json();
    });

function cached(key, load) {
    try {
        const entry = JSON.parse(localStorage.getItem(CACHE_PREFIX + key));
        if (entry && Date.now() - entry.at < CACHE_TTL) return Promise.resolve(entry.value);
    } catch { /* corrupt entry: load again */ }
    return load().then((value) => {
        if (value) {
            try { localStorage.setItem(CACHE_PREFIX + key, JSON.stringify({ at: Date.now(), value })); }
            catch { /* storage full: still works, just uncached */ }
        }
        return value;
    });
}

// wbgetentities takes at most 50 ids at a time.
async function entities(ids, props) {
    const out = {};
    for (let i = 0; i < ids.length; i += 50) {
        const data = await get(WD, {
            action: "wbgetentities", ids: ids.slice(i, i + 50).join("|"), props,
            languages: LANGS, languagefallback: "1", sitefilter: "enwiki",
        });
        Object.assign(out, data.entities);
    }
    return out;
}

const label = (e) => e?.labels?.en?.value || e?.labels?.mul?.value || null;
const claims = (e, p) => (e?.claims?.[p] || []).filter((c) => c.rank !== "deprecated" && c.mainsnak.datavalue);
const itemIds = (e, p) => claims(e, p).map((c) => c.mainsnak.datavalue.value.id);
const firstValue = (e, p) => claims(e, p)[0]?.mainsnak.datavalue.value;

// Wikimedia thumbnails come in fixed steps; this keeps every request on one.
export function photoAt(url, width) {
    if (!url) return null;
    const step = [120, 250, 330, 500, 960].find((w) => w >= width) || 960;
    return url.replace(/\/(\d+)px-([^/]+)$/, `/${step}px-$2`).replace(/[?&]width=\d+/, `?width=${step}`);
}

// Commons file name (from P18) -> a resizable URL. Used when there's no Wikipedia lead photo.
const commons = (file) => file && `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file)}?width=330`;

// Wikipedia's lead photos are already cropped to the person, so prefer them. Up to 50 titles a call.
async function leadPhotos(titles) {
    const out = {};
    const list = [...new Set(titles.filter(Boolean))];
    for (let i = 0; i < list.length; i += 50) {
        const data = await get(WP, {
            action: "query", prop: "pageimages", piprop: "thumbnail", pithumbsize: "330",
            titles: list.slice(i, i + 50).join("|"), redirects: "1", formatversion: "2",
        }).catch(() => null);
        const redirects = Object.fromEntries((data?.query?.redirects || []).map((r) => [r.to, r.from]));
        for (const page of data?.query?.pages || []) {
            if (page.thumbnail) out[redirects[page.title] || page.title] = page.thumbnail.source;
        }
    }
    return out;
}

function filmItem(imdbId) {
    return cached(`film:${imdbId}`, async () => {
        const data = await get(WD, { action: "query", list: "search", srsearch: `haswbstatement:P345=${imdbId}`, srlimit: "1" });
        return data.query?.search?.[0]?.title || null;
    });
}

async function filmCredits(imdbId) {
    const qid = await filmItem(imdbId);
    if (!qid) return null;
    return (await entities([qid], "claims"))[qid];
}

export function castOf(imdbId) {
    return cached(`cast:${imdbId}`, async () => {
        const film = await filmCredits(imdbId);
        if (!film) return [];
        const credits = claims(film, "P161").slice(0, 30).map((c) => ({
            id: c.mainsnak.datavalue.value.id,
            roleItem: c.qualifiers?.P453?.[0]?.datavalue?.value?.id || null,
            roleText: c.qualifiers?.P4633?.[0]?.datavalue?.value || null,
        }));
        if (!credits.length) return [];
        const found = await entities([...new Set([...credits.map((c) => c.id), ...credits.map((c) => c.roleItem).filter(Boolean)])], "labels|claims|sitelinks");
        const wiki = (id) => found[id]?.sitelinks?.enwiki?.title;
        const photos = await leadPhotos(credits.map((c) => wiki(c.id)));
        const seen = new Set();
        return credits
            .filter((c) => !seen.has(c.id) && seen.add(c.id) && label(found[c.id]))
            .map((c) => ({
                id: c.id,
                name: label(found[c.id]),
                character: c.roleText || (c.roleItem && label(found[c.roleItem])) || null,
                photo: photos[wiki(c.id)] || commons(firstValue(found[c.id], "P18")),
            }));
    }).catch(() => []);
}

// Wikidata dates look like "+1899-12-25T00:00:00Z" with a precision: 11 = day, 10 = month, 9 = year.
function dateOf(value) {
    if (!value?.time) return null;
    const [, y, m, d] = value.time.match(/^[+-](\d+)-(\d\d)-(\d\d)/) || [];
    if (!y) return null;
    return { year: Number(y), month: value.precision >= 10 ? Number(m) : null, day: value.precision >= 11 ? Number(d) : null };
}

// Every film and series they acted in or directed, from Wikidata's search index and plain labels:
// light (about 30 KB for a busy career) and quick. Year and kind come from each title's short
// description ("2006 film by Christopher Nolan", "American television series").
const search = async (query) => {
    const data = await get(WD, { action: "query", list: "search", srsearch: query, srlimit: "500", srprop: "" });
    if (data.error) throw new Error(data.error.code);
    return (data.query?.search || []).map((s) => s.title);
};

async function fame(ids) {
    const out = {};
    for (let i = 0; i < ids.length; i += 50) {
        const data = await get(WD, { action: "query", prop: "pageprops", ppprop: "wb-sitelinks", titles: ids.slice(i, i + 50).join("|"), formatversion: "2" });
        for (const page of data.query?.pages || []) out[page.title] = Number(page.pageprops?.["wb-sitelinks"] || 0);
    }
    return out;
}

const SKIP = /\b(episode|video game|song|single|album|music video|concert|award ceremony|podcast)\b/i;
const SERIES = /\b(television|tv|web|mini-?)\s?series\b|\bsitcom\b|\bsoap opera\b|\banime\b/i;

export function worksOf(qid) {
    return cached(`works:${qid}`, async () => {
        const [cast, directed] = await Promise.all([
            search(`haswbstatement:P161=${qid} haswbstatement:P345`),
            search(`haswbstatement:P57=${qid} haswbstatement:P345`),
        ]);
        const roles = new Map();
        cast.forEach((id) => roles.set(id, ["cast"]));
        directed.forEach((id) => roles.set(id, [...(roles.get(id) || []), "director"]));
        const ids = [...roles.keys()];
        if (!ids.length) return [];
        const [found, links] = await Promise.all([entities(ids, "labels|descriptions"), fame(ids)]);
        return ids
            .map((id) => {
                const description = found[id]?.descriptions?.en?.value || found[id]?.descriptions?.mul?.value || "";
                const year = description.match(/\b(18[89]\d|19\d\d|20\d\d)\b/);
                return {
                    wd: id,
                    imdb: null,
                    title: label(found[id]),
                    year: year ? Number(year[1]) : null,
                    kind: SERIES.test(description) ? "series" : "movie",
                    roles: roles.get(id),
                    fame: links[id] || 0,
                    skip: SKIP.test(description),
                };
            })
            .filter((w) => w.title && !w.skip)
            .map(({ skip, ...w }) => w)
            .sort((a, b) => (b.year || 0) - (a.year || 0) || b.fame - a.fame);
    });
}

// IMDb ids, one small request per title, remembered for good (they never change).
export async function imdbOf(wd) {
    return cached(`imdb:${wd}`, async () => {
        const data = await fetch(`https://www.wikidata.org/w/rest.php/wikibase/v1/entities/items/${wd}/statements?property=P345`)
            .then((r) => (r.ok ? r.json() : null));
        return data?.P345?.map((st) => st.value?.content).find((v) => /^tt\d+$/.test(v || "")) || null;
    }).catch(() => null);
}

// Which of this person's titles are among the given IMDb ids (the Top 250, your diary)?
// One search answers it; only the matches are then looked up one by one.
export async function matchWorks(qid, imdbIds) {
    const wanted = [...new Set(imdbIds)].slice(0, 320);
    if (!wanted.length) return {};
    const query = (prop) => `haswbstatement:${prop}=${qid} haswbstatement:${wanted.map((id) => `P345=${id}`).join("|")}`;
    const hits = [...new Set((await Promise.all([search(query("P161")), search(query("P57"))]).catch(() => [[], []])).flat())];
    const pairs = await Promise.all(hits.map(async (wd) => [wd, await imdbOf(wd)]));
    return Object.fromEntries(pairs.filter(([, imdb]) => imdb));
}

async function biography(wikiTitle) {
    if (!wikiTitle) return null;
    const data = await get(WP, {
        action: "query", prop: "extracts", exintro: "1", explaintext: "1",
        titles: wikiTitle, redirects: "1", formatversion: "2",
    }).catch(() => null);
    const page = data?.query?.pages?.[0];
    // Drop the opening "(born 30 January 1974)" / "(December 25, 1899 – January 14, 1957)": the page shows dates itself.
    const text = page?.extract
        ?.replace(/^([^.(]{0,160}?)\s*\(((?:[^()]|\([^()]*\))*)\)/, (all, before, inside) =>
            (/\d{4}|\bborn\b|pronounced|^\s*[;,]/.test(inside) ? before : all))
        .replace(/\n{2,}/g, "\n").trim();
    if (!text) return null;
    return { text, url: `https://en.wikipedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, "_"))}` };
}

export function getPerson(qid) {
    if (!/^Q\d+$/.test(qid || "")) return Promise.resolve(null);
    return cached(`person:${qid}`, async () => {
        const person = (await entities([qid], "labels|descriptions|claims|sitelinks"))[qid];
        if (!person || person.missing !== undefined) return null;
        const wiki = person.sitelinks?.enwiki?.title;
        const places = [...itemIds(person, "P19"), ...itemIds(person, "P20")].slice(0, 2);
        const [bio, photos, placeItems] = await Promise.all([
            biography(wiki),
            wiki ? leadPhotos([wiki]) : {},
            places.length ? entities(places, "labels") : {},
        ]);
        const file = firstValue(person, "P18");
        return {
            id: qid,
            name: label(person),
            description: person.descriptions?.en?.value || person.descriptions?.mul?.value || null,
            photo: photos[wiki] || commons(file),
            photoPage: file ? `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file.replace(/ /g, "_"))}` : (wiki ? `https://en.wikipedia.org/wiki/${encodeURIComponent(wiki.replace(/ /g, "_"))}` : null),
            born: dateOf(firstValue(person, "P569")),
            died: dateOf(firstValue(person, "P570")),
            birthPlace: label(placeItems[itemIds(person, "P19")[0]]),
            deathPlace: label(placeItems[itemIds(person, "P20")[0]]),
            bio,
        };
    }).catch(() => null);
}

const same = (a, b) => a.normalize("NFD").replace(/[^\p{L}\p{N}]/gu, "").toLowerCase()
    === b.normalize("NFD").replace(/[^\p{L}\p{N}]/gu, "").toLowerCase();

export function findPerson(name, imdbId) {
    if (!name) return Promise.resolve(null);
    return cached(`find:${name}|${imdbId || ""}`, async () => {
        // 1. The film's own cast and crew: no guessing between people who share a name.
        if (imdbId) {
            const film = await filmCredits(imdbId).catch(() => null);
            const ids = [...new Set(["P161", "P57", "P58", "P162"].flatMap((p) => itemIds(film, p)))];
            if (ids.length) {
                const found = await entities(ids, "labels");
                const hit = ids.find((id) => label(found[id]) && same(label(found[id]), name));
                if (hit) return hit;
            }
        }
        // 2. A name search, keeping only people with an IMDb name id (actors, directors, writers).
        const data = await get(WD, { action: "wbsearchentities", search: name, language: "en", type: "item", limit: "7" });
        const ids = (data.search || []).map((s) => s.id);
        if (!ids.length) return null;
        const found = await entities(ids, "claims");
        return ids.find((id) => itemIds(found[id], "P31").includes("Q5")
            && claims(found[id], "P345").some((c) => String(c.mainsnak.datavalue.value).startsWith("nm"))) || null;
    }).catch(() => null);
}
