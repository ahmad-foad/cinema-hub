// Builds data/top250.json: Movie Night's own Top 250, ranked from OMDb ratings and vote counts.
//
//   scripts/top-seed.txt  the candidate films ("Title|Year", one per line). Edit this to change the pool.
//   scripts/top-ids.json  their IMDb ids, looked up once and remembered, so nightly runs only refresh ratings.
//
// Ranking: a weighted rating, so a 9.0 from 2,000 votes doesn't beat an 8.6 from 2 million:
//   score = v/(v+m) * R + m/(v+m) * C      (R = IMDb rating, v = votes, C = average rating of the pool, m = MIN_VOTES)
//
// Run:  node scripts/build-top250.mjs
import { readFile, writeFile, readdir, mkdir, unlink } from "node:fs/promises";
import { normalise } from "../js/omdb.js";

const API_KEY = "41bcba27";
const MIN_VOTES = 25000;
const SIZE = 250;
const seedFile = new URL("./top-seed.txt", import.meta.url);
const idsFile = new URL("./top-ids.json", import.meta.url);
const outFile = new URL("../data/top250.json", import.meta.url);
const filmsDir = new URL("../data/films/", import.meta.url);

let limitHit = false;
const omdb = (params) =>
    fetch(`https://www.omdbapi.com/?${new URLSearchParams({ apikey: API_KEY, ...params })}`)
        .then((r) => r.json())
        .then((d) => {
            if (/limit/i.test(d.Error || "")) limitHit = true;
            return d.Response === "False" ? null : d;
        })
        .catch(() => null);

const clean = (v) => (v && v !== "N/A" ? v : null);
const stripRank = ({ rank, ...film }) => film;

const seed = [...new Set((await readFile(seedFile, "utf8")).split(/\r?\n/).map((l) => l.trim()).filter(Boolean))];
const ids = await readFile(idsFile, "utf8").then(JSON.parse).catch(() => ({}));
const before = await readFile(outFile, "utf8").then(JSON.parse).catch(() => ({ films: [] }));
const previous = Object.fromEntries(before.films.map((f) => [f.id, f]));

// 1. Find the IMDb id of any film we haven't looked up yet.
for (const line of seed) {
    if (ids[line]) continue;
    const [title, year] = line.split("|");
    // OMDb sometimes files a film under its US release year, so allow a year or two either side.
    const near = (h) => h && Math.abs(parseInt(h.Year, 10) - Number(year)) <= 2;
    let hit = await omdb({ t: title, y: year, type: "movie" });
    if (!hit) hit = (await omdb({ s: title, y: year, type: "movie" }))?.Search?.[0] || null;
    if (!hit) hit = [await omdb({ t: title, type: "movie" })].find(near) || null;
    if (!hit) hit = (await omdb({ s: title, type: "movie" }))?.Search?.find(near) || null;
    if (hit?.imdbID) ids[line] = hit.imdbID;
    else console.warn("not found:", line);
}
await writeFile(idsFile, JSON.stringify(ids, null, 1));

// 2. Fresh ratings for every film in the pool.
// A guard against wrong ids: the title OMDb gives back has to resemble the one in the seed list.
const squash = (s) => s.toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "");
const resembles = (a, b) => { const x = squash(a), y = squash(b); return x === y || x.includes(y) || y.includes(x); };
const pool = [];
const details = {}; // full film data, saved per film so film pages don't need OMDb
const lineOf = Object.fromEntries(Object.entries(ids).map(([line, id]) => [id, line]));
for (const id of new Set(seed.map((line) => ids[line]).filter(Boolean))) {
    const raw = await omdb({ i: id, plot: "full" });
    if (!raw) {
        if (previous[id]) pool.push(stripRank(previous[id])); // OMDb hiccup: keep yesterday's numbers.
        continue;
    }
    const [seedTitle, seedYear] = lineOf[id].split("|");
    // Foreign films often reach OMDb with a later (US) release year: allow more slack when the title is an exact match.
    const yearGap = Math.abs(parseInt(raw.Year, 10) - Number(seedYear));
    const exact = squash(raw.Title) === squash(seedTitle);
    if (!resembles(raw.Title, seedTitle) || yearGap > (exact ? 5 : 2)) {
        console.warn(`skipped ${id}: OMDb says "${raw.Title}" (${raw.Year}), expected "${seedTitle}" (${seedYear})`);
        continue;
    }
    const rating = Number(clean(raw.imdbRating));
    const votes = Number(String(clean(raw.imdbVotes) || "0").replace(/,/g, ""));
    if (raw.Type !== "movie" || !rating || votes < MIN_VOTES) continue;
    details[id] = normalise(raw);
    pool.push({
        id,
        title: raw.Title,
        year: clean(raw.Year),
        runtime: clean(raw.Runtime),
        genres: (clean(raw.Genre) || "").split(",").map((g) => g.trim()).filter(Boolean),
        director: (clean(raw.Director) || "").split(",")[0]?.trim() || null,
        country: (clean(raw.Country) || "").split(",")[0]?.trim() || null,
        poster: clean(raw.Poster),
        rating,
        votes,
    });
}

// OMDb's daily limit ran out partway: keep the existing list rather than publish a thin one.
if (limitHit) {
    console.error("OMDb request limit reached; data/top250.json left unchanged.");
    process.exit(1);
}

// 3. Rank.
const C = pool.reduce((s, f) => s + f.rating, 0) / pool.length;
const score = (f) => (f.votes / (f.votes + MIN_VOTES)) * f.rating + (MIN_VOTES / (f.votes + MIN_VOTES)) * C;
const films = pool
    .sort((a, b) => score(b) - score(a) || b.votes - a.votes)
    .slice(0, SIZE)
    .map((f, i) => ({ rank: i + 1, ...stripRank(f) }));

// 4. One small file per ranked film, for its film page. Films that dropped out lose theirs.
await mkdir(filmsDir, { recursive: true });
const keep = new Set(films.map((f) => `${f.id}.json`));
let filesChanged = 0;
for (const f of films) {
    if (!details[f.id]) continue; // kept from last time: its file is still there
    const file = new URL(`${f.id}.json`, filmsDir);
    const next = JSON.stringify(details[f.id]);
    if ((await readFile(file, "utf8").catch(() => "")) !== next) { await writeFile(file, next); filesChanged++; }
}
for (const name of await readdir(filmsDir)) {
    if (name.endsWith(".json") && !keep.has(name)) { await unlink(new URL(name, filmsDir)); filesChanged++; }
}

if (JSON.stringify(before.films) === JSON.stringify(films) && !filesChanged) {
    console.log("no changes");
    process.exit(0);
}
await writeFile(outFile, JSON.stringify({ savedAt: new Date().toISOString().slice(0, 10), films }));
console.log(`ranked ${films.length} of ${pool.length} films`);
