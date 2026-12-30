// Checks how "Pick for me" chooses, against the real film data.   node --test scripts/test-picker.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { COMPANY, TIMES, MOODS, matches, pick, tasteFrom, tuned, tunesFor, minutesOf } from "../js/picker.js";
import { flagsOf, moodsOf } from "../js/moods.js";

const json = (p) => readFile(new URL(p, import.meta.url), "utf8").then(JSON.parse);
const curated = Object.values((await json("../data/titles.json")).titles);
const top = (await json("../data/top250.json")).films;
const have = new Set(curated.map((t) => t.id));
const titles = [...curated, ...top.filter((f) => !have.has(f.id)).map((f) => ({ ...f, type: "movie", ratings: { imdb: f.rating }, topRank: f.rank }))];
const byTitle = (name) => titles.find((t) => t.title === name);

// A repeatable random, so a failure can be reproduced.
const seeded = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const ctx = (more = {}) => ({ seen: new Set(), saved: new Set(), recent: [], taste: null, onlySaved: false, ...more });
const everyAnswer = COMPANY.flatMap((c) => TIMES.flatMap((t) => MOODS.map((m) => ({ company: c.id, time: t.id, mood: m.id }))));

test("exact picks always keep every promise", () => {
    const random = seeded(7);
    for (const a of everyAnswer) for (let i = 0; i < 15; i++) {
        const r = pick(titles, a, ctx(), random);
        if (!r) continue;
        const where = `${JSON.stringify(a)} gave ${r.title.title}`;
        for (const t of [r.title, ...r.others]) {
            assert.equal(t.type === "series", a.time === "episode", where);
            if (a.company === "kids") assert.ok(flagsOf(t).kids, where);
            if (r.fit !== "exact") continue;
            const max = TIMES.find((x) => x.id === a.time).max;
            if (max) assert.ok(minutesOf(t) <= max, where);
            if (a.mood !== "any") assert.ok(moodsOf(t).includes(a.mood), where);
        }
    }
});

test("grown-up answers always find something", () => {
    for (const a of everyAnswer.filter((x) => x.company !== "kids")) assert.ok(pick(titles, a, ctx(), seeded(3)), JSON.stringify(a));
});

test("nothing you've seen, while anything unseen fits", () => {
    const a = { company: "solo", time: "standard", mood: "laugh" };
    const all = matches(titles, a, ctx());
    const seen = new Set(all.slice(0, -1).map((t) => t.id));
    const r = pick(titles, a, ctx({ seen }), seeded(5));
    assert.equal(r.title.id, all.at(-1).id);
    assert.equal(r.fit, "exact");
    assert.equal(pick(titles, a, ctx({ seen: new Set(all.map((t) => t.id)) }), seeded(5)).fit, "rewatch");
});

test("pressing Another ten times gives ten different titles", () => {
    const a = { company: "friends", time: "standard", mood: "edge" };
    const recent = [];
    const random = seeded(11);
    for (let i = 0; i < 10; i++) recent.push(pick(titles, a, ctx({ recent }), random).title.id);
    assert.equal(new Set(recent).size, 10);
});

test("Grave of the Fireflies is never 'something warm' or for children", () => {
    const t = byTitle("Grave of the Fireflies");
    assert.ok(!moodsOf(t).includes("warm") && !flagsOf(t).kids && flagsOf(t).heavy);
});

test("your ratings change what comes up", () => {
    const loves = ["Inception", "Interstellar", "The Prestige"].map((n) => ({ id: byTitle(n).id, rating: 5 }));
    const taste = tasteFrom(loves, titles);
    const a = { company: "solo", time: "long", mood: "any" };
    const share = (c) => { const r = seeded(42); let n = 0; for (let i = 0; i < 600; i++) n += [pick(titles, a, c, r).title.director].flat().includes("Christopher Nolan"); return n; };
    const seen = new Set(loves.map((l) => l.id));
    assert.ok(share(ctx({ taste, seen })) > share(ctx({ seen })) * 1.4);
    assert.match(pick([byTitle("Memento")], a, ctx({ taste })).reasons[0], /Christopher Nolan also made/);
});

test("only from my list stays on the list", () => {
    const saved = new Set([byTitle("Up").id, byTitle("Heat").id]);
    for (let i = 1; i < 40; i++) {
        const r = pick(titles, { company: "solo", time: "short", mood: "any" }, ctx({ saved, onlySaved: true }), seeded(i));
        assert.ok(saved.has(r.title.id));
    }
});

test("nudges are only offered when they work, and do what they say", () => {
    const a = { company: "solo", time: "long", mood: "epic" };
    const t = byTitle("Schindler's List");
    const tunes = tunesFor(t, titles, a, ctx());
    assert.deepEqual(tunes, ["shorter", "lighter", "newer", "older"]);
    assert.ok(minutesOf(pick(titles, tuned(a, "shorter", t), ctx(), seeded(2)).title) < minutesOf(t));
    assert.ok(!flagsOf(pick(titles, tuned(a, "lighter", t), ctx(), seeded(2)).title).heavy);
});

test("picks are varied, not the same five films", () => {
    const random = seeded(99);
    const got = new Set();
    for (let i = 0; i < 200; i++) got.add(pick(titles, { company: "solo", time: "long", mood: "any" }, ctx(), random).title.id);
    assert.ok(got.size > 60, `only ${got.size}`);
});

test("everything offered with the kids is rated for families", async () => {
    for (const t of titles.filter((x) => flagsOf(x).kids)) {
        const rated = t.rated || (await json(`../data/films/${t.id}.json`)).rated;
        assert.ok(["G", "PG", "Approved", "Passed", "TV-G", "TV-PG"].includes(rated), `${t.title} is ${rated}`);
    }
});
