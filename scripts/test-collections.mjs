// Run: node --test scripts/test-collections.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { collections, collectionById, collectionsWith, collectionProgress, collectionIds } from "../js/collections.js";
import { trailers } from "../js/trailers.js";
import { filmHead, collectionHead, renderHead } from "../js/page-head.js";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const titles = JSON.parse(await read("../data/titles.json")).titles;
const film = async (id) => titles[id] || JSON.parse(await read(`../data/films/${id}.json`));
const all = Object.fromEntries(await Promise.all(collectionIds().map(async (id) => [id, await film(id)])));

test("every collection is in order, without repeats, and has its words", () => {
    assert.equal(new Set(collections.map((c) => c.id)).size, collections.length);
    for (const c of collections) {
        assert.ok(c.title && c.short && c.mood && c.eyebrow && /^#\w{6}$/.test(c.tint), c.id);
        assert.equal(new Set(c.films.map((f) => f.id)).size, c.films.length, c.id);
        const years = c.films.map((f) => Number(f.year));
        assert.deepEqual(years, [...years].sort((a, b) => a - b), c.id);
    }
});

test("every film is the right one, with a poster and a trailer", () => {
    const director = { nolan: "Christopher Nolan", miyazaki: "Hayao Miyazaki", tarantino: "Quentin Tarantino", hitchcock: "Alfred Hitchcock",
        scorsese: "Martin Scorsese", kubrick: "Stanley Kubrick", kurosawa: "Akira Kurosawa", godfather: "Francis Ford Coppola",
        "lord-of-the-rings": "Peter Jackson", "dark-knight": "Christopher Nolan", before: "Richard Linklater", dollars: "Sergio Leone",
        "indiana-jones": "Steven Spielberg",
        fincher: "David Fincher", villeneuve: "Denis Villeneuve" };
    for (const c of collections) for (const f of c.films) {
        const t = all[f.id];
        assert.ok(t.poster, `${t.title} poster`);
        assert.ok(trailers[f.id], `${t.title} trailer`);
        if (director[c.id]) assert.ok(t.director.includes(director[c.id]), `${c.id}: ${t.title}`);
        // OMDb gives the US release, which can only be the same year or later.
        assert.ok(parseInt(t.year, 10) >= Number(f.year), `${t.title} ${f.year}`);
    }
});

test("progress counts what you've seen and points at the next one in order", () => {
    const godfather = collectionById("godfather");
    const [one, two, three] = godfather.films.map((f) => f.id);
    assert.deepEqual(collectionProgress(godfather, new Set()), { seen: 0, total: 3, next: godfather.films[0] });
    assert.equal(collectionProgress(godfather, new Set([one, three])).next.id, two);
    assert.equal(collectionProgress(godfather, new Set([one, two, three])).next, null);
});

test("a film knows its collections", () => {
    assert.deepEqual(collectionsWith("tt0468569").map((c) => c.id), ["nolan", "dark-knight"]);
    assert.deepEqual(collectionsWith("tt0000001"), []);
});

test("page details: one title, one canonical, valid data, and no borrowed ratings", async () => {
    const html = await read("../movie.html");
    const nasty = { ...all.tt0068646, title: 'A "$&" </script> <b>', plot: "Text </script><script>alert(1)</script> $1" };
    const out = renderHead(html, filmHead(nasty));
    for (const tag of ["<title>", 'rel="canonical"', 'name="description"', 'property="og:title"', 'property="og:image"', 'id="page-data"'])
        assert.equal(out.split(tag).length, 2, tag);
    assert.ok(!out.includes("alert(1)</script>"));
    assert.ok(!out.includes("og:image:width"));
    const data = JSON.parse(/id="page-data">([\s\S]*?)<\/script>/.exec(out)[1]);
    assert.equal(data.name, nasty.title);
    assert.ok(!("aggregateRating" in data));
    const real = filmHead(all.tt0068646);
    assert.equal(real.data.datePublished, "1972-03-24");
    assert.equal(real.data.duration, "PT175M");
    assert.ok(real.description.length <= 300);
});

test("collection pages have their own details too", async () => {
    const out = renderHead(await read("../movie.html"), collectionHead(collectionById("nolan")));
    assert.match(out, /<title>Every Christopher Nolan film/);
    assert.match(out, /collections\.html\?c=nolan/);
});

test("the sitemap lists every film and collection once", async () => {
    const xml = await read("../sitemap.xml");
    const urls = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
    assert.equal(new Set(urls).size, urls.length);
    for (const id of [...Object.keys(titles), ...collectionIds()]) assert.ok(urls.some((u) => u.endsWith(`?id=${id}`)), id);
    for (const c of collections) assert.ok(urls.some((u) => u.endsWith(`?c=${c.id}`)), c.id);
});
