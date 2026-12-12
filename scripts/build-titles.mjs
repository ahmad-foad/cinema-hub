// Saves OMDb data for every featured title into data/titles.json, so visitors
// browsing the curated shelves don't spend the shared daily OMDb request limit.
// Run again to refresh ratings:  node scripts/build-titles.mjs
import { writeFile } from "node:fs/promises";
import { allIds } from "../js/catalog.js";
import { normalise } from "../js/omdb.js";

const API_KEY = "41bcba27";
const titles = {};
for (const id of allIds()) {
    const res = await fetch(`https://www.omdbapi.com/?apikey=${API_KEY}&i=${id}&plot=full`);
    const raw = await res.json();
    if (raw.Response === "False") { console.warn("skipped", id, raw.Error); continue; }
    titles[id] = normalise(raw);
}
const out = { savedAt: new Date().toISOString().slice(0, 10), titles };
await writeFile(new URL("../data/titles.json", import.meta.url), JSON.stringify(out));
console.log(`saved ${Object.keys(titles).length} titles`);
