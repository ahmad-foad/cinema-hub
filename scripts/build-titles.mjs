// Saves OMDb data for every featured title into data/titles.json, so visitors
// browsing the curated shelves don't spend the shared daily OMDb request limit.
// Run again to refresh ratings:  node scripts/build-titles.mjs
import { readFile, readdir, writeFile } from "node:fs/promises";
import { allIds } from "../js/catalog.js";
import { collectionIds } from "../js/collections.js";
import { normalise } from "../js/omdb.js";

const API_KEY = "41bcba27";
const file = new URL("../data/titles.json", import.meta.url);
const before = await readFile(file, "utf8").then(JSON.parse).catch(() => ({}));
// Collection films too, unless the Top 250 already keeps a copy of them in data/films/.
const inTop = new Set((await readdir(new URL("../data/films/", import.meta.url))).map((f) => f.replace(".json", "")));
const wanted = new Set([...allIds(), ...collectionIds().filter((id) => !inTop.has(id))]);
const titles = {};
// The "New and worth seeing" films were fetched minutes ago by build-new.mjs: keep those copies as they are.
const fresh = await readFile(new URL("../data/new.json", import.meta.url), "utf8").then(JSON.parse).catch(() => ({ ids: [] }));
for (const id of fresh.ids) if (before.titles?.[id] && !wanted.has(id)) titles[id] = before.titles[id];
for (const id of wanted) {
    const raw = await fetch(`https://www.omdbapi.com/?apikey=${API_KEY}&i=${id}&plot=full`).then((r) => r.json()).catch(() => null);
    if (!raw || raw.Response === "False") {
        // Keep yesterday's copy rather than dropping a title when OMDb hiccups.
        console.warn("kept previous copy of", id, raw?.Error || "");
        if (before.titles?.[id]) titles[id] = before.titles[id];
        continue;
    }
    titles[id] = normalise(raw);
}
if (JSON.stringify(before.titles) === JSON.stringify(titles)) {
    console.log("no changes");
    process.exit(0);
}
await writeFile(file, JSON.stringify({ savedAt: new Date().toISOString().slice(0, 10), titles }));
console.log(`saved ${Object.keys(titles).length} titles`);
