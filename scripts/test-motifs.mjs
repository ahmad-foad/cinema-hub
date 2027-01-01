// Run: node --test scripts/test-motifs.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { motifFor, motifNames, draw } from "../js/film-motifs.js";

const root = new URL("../", import.meta.url);
const titles = JSON.parse(await readFile(new URL("data/titles.json", root), "utf8")).titles;
for (const file of await readdir(new URL("data/films/", root))) {
    const film = JSON.parse(await readFile(new URL(`data/films/${file}`, root), "utf8"));
    titles[film.id] ??= film;
}
const source = await readFile(new URL("js/film-motifs.js", root), "utf8");
const own = Object.fromEntries([...source.split("const byFilm")[0].matchAll(/(\w+): "(tt[\d t]+)"/g)].map((m) => [m[1], m[2].split(" ")]));

test("every film named exists here, once, with a drawing", () => {
    const ids = Object.values(own).flat();
    assert.ok(ids.length > 80);
    assert.equal(new Set(ids).size, ids.length);
    for (const [name, list] of Object.entries(own)) { assert.ok(motifNames.includes(name), name); for (const id of list) assert.ok(titles[id], `${name}: ${id}`); }
});

test("famous films get their own, others one for their kind, unknown ones the warm light", () => {
    assert.equal(motifFor("tt0816692", ["Sci-Fi"]), "space");
    assert.equal(motifFor("tt9999999", ["Drama", "Horror"]), "candle");
    assert.equal(motifFor("", [undefined]), "light");
    for (const t of Object.values(titles)) assert.ok(motifNames.includes(motifFor(t.id, t.genres)), t.title);
});

test("every drawing leaves the canvas as it found it, from the first frame to the last", () => {
    for (const name of motifNames) {
        let depth = 0;
        const c = new Proxy({}, { get: (_, key) => key === "save" ? () => depth++ : key === "restore" ? () => depth-- : /Gradient$/.test(key) ? (...a) => { assert.ok(a.every(Number.isFinite), `${name} ${key}`); return { addColorStop: (at) => assert.ok(at >= 0 && at <= 1, name) }; }
            : (...a) => { assert.ok(a.every((v) => typeof v !== "number" || Number.isFinite(v)), `${name} ${String(key)}`); if (key === "arc") assert.ok(a[2] >= 0, `${name} radius`); if (key === "ellipse") assert.ok(a[2] >= 0 && a[3] >= 0, `${name} radius`); }, set: () => true });
        const g = { c, bits: [], t: 0, age: 0 };
        for (let k = 0; k < 400; k++) { const dt = k % 9 ? 0.016 : 0.04; Object.assign(g, { dt, p: Math.min(1, k / 20), dx: k % 50 - 25, dy: 3, vx: Math.sin(k / 9) * 6000, vy: Math.cos(k / 7) * 6000, down: k % 60 > 50 }); g.t += dt; g.age += dt; draw(name, g); }
        assert.equal(depth, 0, name);
        assert.ok(g.bits.length <= 150, name);
    }
});
