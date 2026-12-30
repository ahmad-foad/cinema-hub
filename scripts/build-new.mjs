// Finds recent films worth seeing, for the "New and worth seeing" row:  node scripts/build-new.mjs
//
// Wikidata says what came out lately; OMDb says whether people liked it. Writes the chosen ids to
// data/new.json and their details into data/titles.json, so visitors never spend an OMDb request on them.
// Run it before build-titles.mjs. Uses at most MAX_CHECKS of the shared daily OMDb requests.
// When either service is having a bad day, yesterday's row stays.
import { readFile, writeFile } from "node:fs/promises";
import { normalise } from "../js/omdb.js";

const API_KEY = "41bcba27";
const DAYS = 75;          // how long a film counts as new
const MIN_RATING = 6.5;
const MIN_VOTES = 2000;   // fewer than this and the rating is mostly the film's friends
const MAX_CHECKS = 60;
const MAX_FILMS = 14;
const DAY = 864e5;

const newFile = new URL("../data/new.json", import.meta.url);
const titlesFile = new URL("../data/titles.json", import.meta.url);
const read = (file) => readFile(file, "utf8").then(JSON.parse).catch(() => ({}));

// Short windows side by side: one long one is more than Wikidata allows in a minute.
async function released(from, to) {
    const query = `SELECT ?imdb ?links WHERE {
        ?film wdt:P577 ?date. hint:Prior hint:rangeSafe true.
        FILTER(?date >= "${from}T00:00:00Z"^^xsd:dateTime && ?date < "${to}T00:00:00Z"^^xsd:dateTime)
        VALUES ?kind { wd:Q11424 wd:Q29168811 wd:Q202866 wd:Q24869 } ?film wdt:P31 ?kind; wdt:P345 ?imdb; wikibase:sitelinks ?links. FILTER(?links >= 5) }`;
    const response = await fetch("https://query.wikidata.org/sparql", {
        method: "POST",
        headers: { accept: "application/sparql-results+json", "user-agent": "recent-films-script/1.0" },
        body: new URLSearchParams({ query }),
    });
    if (!response.ok) throw new Error(`Wikidata ${response.status}`);
    return (await response.json()).results.bindings.map((r) => ({ id: r.imdb.value, links: Number(r.links.value) }));
}

const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const now = Date.now();
const windows = Array.from({ length: 5 }, (_, i) => [iso(now - DAYS * DAY + (i * DAYS * DAY) / 5), iso(now - DAYS * DAY + ((i + 1) * DAYS * DAY) / 5 + (i === 4 ? DAY : 0))]);

const before = await read(newFile);
const known = new Map();
let failed = 0;
for (const result of await Promise.allSettled(windows.map(([a, b]) => released(a, b)))) {
    if (result.status === "rejected") { failed++; console.warn(result.reason.message); continue; }
    for (const { id, links } of result.value) if (/^tt\d+$/.test(id)) known.set(id, Math.max(links, known.get(id) || 0));
}
if (failed === windows.length) { console.log("Wikidata didn’t answer: kept the previous row"); process.exit(0); }

// Yesterday's films first, then the most written-about.
const candidates = [...new Set([...(before.ids || []), ...[...known].sort((a, b) => b[1] - a[1]).map(([id]) => id)])].slice(0, MAX_CHECKS);
const good = [];
let answered = 0;
for (const id of candidates) {
    const raw = await fetch(`https://www.omdbapi.com/?apikey=${API_KEY}&i=${id}&plot=full`).then((r) => r.json()).catch(() => null);
    if (!raw || raw.Response === "False") continue;
    answered++;
    const t = normalise(raw);
    // OMDb's own release date decides: Wikidata also lists re-releases and late openings in other countries.
    const age = (now - Date.parse(`${t.released} UTC`)) / DAY;
    const votes = Number(String(t.ratings.votes || 0).replace(/,/g, ""));
    if (raw.Type === "movie" && t.poster && age >= 0 && age <= DAYS && t.ratings.imdb >= MIN_RATING && votes >= MIN_VOTES) good.push({ t, age, votes });
}
if (answered < candidates.length / 2) { console.log("OMDb didn’t answer: kept the previous row"); process.exit(0); }

const chosen = good.sort((a, b) => b.votes - a.votes).slice(0, MAX_FILMS).sort((a, b) => a.age - b.age).map((g) => g.t);
const saved = await read(titlesFile);
for (const t of chosen) saved.titles[t.id] = t;
await writeFile(titlesFile, JSON.stringify(saved));
await writeFile(newFile, `${JSON.stringify({ savedAt: iso(now), ids: chosen.map((t) => t.id) })}\n`);
console.log(`${chosen.length} new films from ${candidates.length} checked:`);
for (const t of chosen) console.log(`  ${t.released}  ${t.ratings.imdb} (${t.ratings.votes})  ${t.title}`);
