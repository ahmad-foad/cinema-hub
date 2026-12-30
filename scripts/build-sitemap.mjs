// Writes sitemap.xml: every page worth finding on a search engine.
// Film pages come from the saved data, so run this after build-titles.mjs or build-top250.mjs:
//   node scripts/build-sitemap.mjs
import { readFile, readdir, writeFile } from "node:fs/promises";
import { collections } from "../js/collections.js";
import { SITE } from "../js/page-head.js";

const root = new URL("../", import.meta.url);
const saved = JSON.parse(await readFile(new URL("data/titles.json", root), "utf8")).titles;
const top = (await readdir(new URL("data/films/", root))).map((f) => f.replace(".json", ""));
const films = [...new Set([...Object.keys(saved), ...top])].filter((id) => /^tt\d+$/.test(id)).sort();

const urls = [
    "/", "/top250.html", "/collections.html", "/about-us.html",
    ...collections.map((c) => `/collections.html?c=${c.id}`),
    ...films.map((id) => `/movie.html?id=${id}`),
];
await writeFile(new URL("sitemap.xml", root), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((path) => `<url><loc>${SITE}${path}</loc></url>`).join("\n")}
</urlset>
`);
console.log(`sitemap: ${urls.length} pages`);
