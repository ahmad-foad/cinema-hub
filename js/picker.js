// How "Pick for me" decides. No page, no network: titles and answers in, a ranked list out.
//
// Interface:
//   COMPANY, TIMES, MOODS                       the choices offered for each question
//   matches(titles, answers, ctx)            -> title[]   everything that fits
//   pick(titles, answers, ctx, random)       -> null | { title, others, fit, reasons }
//        fit: "exact" | "rewatch" (you've seen every match) | "loose" (nothing matched, so the closest)
//   reasonsFor(title, answers, ctx, max)     -> string[]
//   tunesFor(title, titles, answers, ctx)    -> tune[]    which "not quite" nudges would find something
//   tuned(answers, tune, title)              -> answers   the same answers, nudged
//   tasteFrom(entries, titles)               -> taste     what your ratings say you like
//   minutesOf(title)                         -> number | null
//
// answers: { company, time, mood, maxMinutes?, minYear?, maxYear?, light? }
// ctx:     { seen: Set, saved: Set, recent: id[], taste, onlySaved }

import { moodsOf, flagsOf } from "./moods.js";

export const COMPANY = [
    { id: "solo", label: "Just me", hint: "Anything goes" },
    { id: "date", label: "Two of us", hint: "Good to share" },
    { id: "friends", label: "Friends", hint: "Crowd-pleasers" },
    { id: "kids", label: "With the kids", hint: "Family-friendly only" },
];

export const TIMES = [
    { id: "short", label: "Something short", max: 100 },
    { id: "standard", label: "About two hours", max: 130 },
    { id: "long", label: "All evening", hint: "Any length" },
    { id: "episode", label: "Just an episode", hint: "A series to start" },
];

export const MOODS = [
    { id: "laugh", label: "Make me laugh", glow: "hsl(44 90% 58%)", because: "Picked for a laugh" },
    { id: "edge", label: "Keep me on edge", glow: "hsl(356 72% 50%)", because: "Picked to keep you on edge" },
    { id: "warm", label: "Something warm", glow: "hsl(24 88% 60%)", because: "Picked to warm you up" },
    { id: "action", label: "Pure adrenaline", glow: "hsl(12 90% 54%)", because: "Picked for the adrenaline" },
    { id: "worlds", label: "Take me somewhere else", glow: "hsl(200 80% 56%)", because: "Picked to take you somewhere else" },
    { id: "think", label: "Make me think", glow: "hsl(262 60% 64%)", because: "Picked to stay in your head" },
    { id: "crime", label: "Crime and secrets", glow: "hsl(172 50% 42%)", because: "Picked for crime and secrets" },
    { id: "cry", label: "A good cry", glow: "hsl(222 68% 62%)", because: "Picked to move you" },
    { id: "epic", label: "Something epic", glow: "hsl(36 80% 50%)", because: "Picked for its scale" },
    { id: "western", label: "A slow showdown", glow: "hsl(28 62% 48%)", because: "Picked for the showdown" },
    { id: "any", label: "Surprise me", glow: "hsl(36 86% 62%)", because: "" },
];

// OMDb's episode lengths are unreliable ("2 min", "409 min"), so a series only gets one if it's believable.
export function minutesOf(title) {
    const n = parseInt(title.runtime, 10);
    if (!n) return null;
    return title.type === "series" && (n < 15 || n > 95) ? null : n;
}
const yearOf = (t) => parseInt(t.year, 10) || 0;
const directorsOf = (t) => [t.director].flat().filter(Boolean);

function fits(t, a, { mood = true, time = true } = {}) {
    // These three are promises, never loosened.
    if ((t.type === "series") !== (a.time === "episode")) return false;
    if (a.company === "kids" && !flagsOf(t).kids) return false;
    if (a.light && flagsOf(t).heavy) return false;

    if (time && t.type !== "series") {
        const limit = Math.min(TIMES.find((x) => x.id === a.time)?.max ?? Infinity, a.maxMinutes ?? Infinity);
        if ((minutesOf(t) ?? 999) > limit) return false;
    }
    if (a.minYear && yearOf(t) < a.minYear) return false;
    if (a.maxYear && yearOf(t) > a.maxYear) return false;
    return !mood || a.mood === "any" || !a.mood || moodsOf(t).includes(a.mood);
}

const poolOf = (titles, ctx) => (ctx.onlySaved ? titles.filter((t) => ctx.saved.has(t.id)) : titles);

export function matches(titles, answers, ctx) {
    return poolOf(titles, ctx).filter((t) => fits(t, answers));
}

/* ----- Scoring ------------------------------------------------------------ */

export function tasteFrom(entries, titles) {
    const byId = new Map(titles.map((t) => [t.id, t]));
    const genres = {};
    const directors = {};
    for (const e of entries) {
        const t = byId.get(e.id);
        if (!t || !Number(e.rating)) continue;
        const like = (Number(e.rating) - 3) / 2; // 1 star = -1, 5 stars = +1
        for (const g of t.genres || []) (genres[g] ||= []).push(like);
        for (const d of directorsOf(t)) (directors[d] ||= []).push({ like, title: t.title, id: t.id });
    }
    // Averages are pulled toward zero until there are a few ratings behind them.
    const steady = (list) => list.reduce((s, v) => s + v, 0) / (list.length + 2);
    return {
        genres: Object.fromEntries(Object.entries(genres).map(([g, l]) => [g, steady(l)])),
        directors,
    };
}

const lovedBy = (t, taste) =>
    directorsOf(t).flatMap((name) => (taste?.directors?.[name] || []).map((x) => ({ ...x, name })))
        .filter((x) => x.like >= 0.5 && x.id !== t.id)
        .sort((a, b) => b.like - a.like)[0] || null;

function score(t, a, ctx) {
    const f = flagsOf(t);
    const rating = t.ratings?.imdb ?? 6.5;
    let s = Math.max(-1, Math.min(1, (rating - 7.6) / 1.4));

    // The first mood on a title's list is what it is; the others are what it also is.
    if (a.mood && a.mood !== "any" && moodsOf(t)[0] === a.mood) s += 0.7;

    const gloomyMood = ["cry", "edge", "think", "epic", "crime"].includes(a.mood);
    if (a.company === "friends") s += (f.friends ? 0.9 : -0.3) - (f.heavy ? 0.8 : 0) - (yearOf(t) < 1965 ? 0.5 : 0);
    if (a.company === "date") s += (f.date ? 0.9 : -0.2) - (f.heavy ? (gloomyMood ? 0.4 : 0.9) : 0);
    if (a.mood === "any" && f.heavy) s -= 0.4;

    const liked = (t.genres || []).map((g) => ctx.taste?.genres?.[g] || 0);
    if (liked.length) s += (liked.reduce((x, y) => x + y, 0) / liked.length) * 1.2;
    if (lovedBy(t, ctx.taste)) s += 0.6;
    if (ctx.saved?.has(t.id)) s += 0.6;
    return s;
}

// Higher scores win more often, but not always: a picker that gives the same answer every night is no use.
const luck = (random) => -Math.log(-Math.log(Math.min(Math.max(random(), 1e-9), 1 - 1e-9))) * 0.55;

export function pick(titles, answers, ctx, random = Math.random) {
    const pool = poolOf(titles, ctx);
    const fresh = (list) => list.filter((t) => !ctx.seen.has(t.id));
    const exact = pool.filter((t) => fits(t, answers));
    const tiers = [
        ["exact", fresh(exact)],
        ["rewatch", exact],
        ["loose", fresh(pool.filter((t) => fits(t, answers, { time: false })))],
        ["loose", fresh(pool.filter((t) => fits(t, answers, { mood: false })))],
        ["loose", fresh(pool.filter((t) => fits(t, answers, { mood: false, time: false })))],
    ];
    const [fit, found] = tiers.find(([, list]) => list.length) || [];
    if (!found) return null;

    // Set aside what was offered lately, newest first, as long as enough is left to choose from.
    const lately = new Set(ctx.recent.slice(-Math.min(20, Math.max(0, found.length - 3))));
    const ranked = found
        .filter((t) => !lately.has(t.id) || found.length === 1)
        .map((t) => ({ t, s: score(t, answers, ctx) + luck(random) }))
        .sort((a, b) => b.s - a.s)
        .map((x) => x.t);
    const title = ranked[0];

    // Two backups that feel like a real choice: not the same director or the same series of films.
    const others = [];
    const taken = new Set(directorsOf(title));
    for (const t of ranked.slice(1)) {
        if (others.length === 2) break;
        if (directorsOf(t).some((d) => taken.has(d))) continue;
        directorsOf(t).forEach((d) => taken.add(d));
        others.push(t);
    }
    return { title, others, fit, reasons: reasonsFor(title, answers, ctx) };
}

/* ----- Saying why --------------------------------------------------------- */

const COMPANY_REASON = {
    kids: () => "Fine for the whole family",
    friends: (f) => f.friends && "Goes down well with a group",
    date: (f) => f.date && "A good one for two",
};

export function reasonsFor(t, a, ctx, max = 3) {
    const out = [];
    const loved = lovedBy(t, ctx.taste);
    if (loved) out.push(`${loved.name} also made ${loved.title}, which you rated highly`);
    if (ctx.saved?.has(t.id) && !ctx.onlySaved) out.push("It’s on your list already");
    if (!loved) {
        const top = (t.genres || []).map((g) => [g, ctx.taste?.genres?.[g] || 0]).sort((x, y) => y[1] - x[1])[0];
        if (top && top[1] >= 0.3) out.push(`You tend to like ${top[0].toLowerCase()}`);
    }
    const mood = MOODS.find((m) => m.id === a.mood);
    if (mood?.because && moodsOf(t).includes(mood.id)) out.push(mood.because);
    const company = COMPANY_REASON[a.company]?.(flagsOf(t));
    if (company) out.push(company);
    const oscars = /won (\d+) oscars?/i.exec(t.awards || "");
    if (oscars) out.push(`Won ${oscars[1]} ${oscars[1] === "1" ? "Oscar" : "Oscars"}`);
    if (t.topRank) out.push(`#${t.topRank} in the Movie Night Top 250`);
    return out.slice(0, max);
}

/* ----- "Not quite" nudges -------------------------------------------------- */

export function tuned(answers, tune, t) {
    const a = { ...answers };
    if (tune === "shorter") a.maxMinutes = (minutesOf(t) || 120) - 10;
    if (tune === "lighter") a.light = true;
    if (tune === "newer") { a.minYear = yearOf(t) + 8; delete a.maxYear; }
    if (tune === "older") { a.maxYear = yearOf(t) - 8; delete a.minYear; }
    return a;
}

export function tunesFor(t, titles, answers, ctx) {
    const finds = (tune) =>
        matches(titles, tuned(answers, tune, t), ctx).some((x) => x.id !== t.id && !ctx.seen.has(x.id));
    const useful = {
        shorter: t.type !== "series" && (minutesOf(t) || 0) > 90,
        lighter: flagsOf(t).heavy && !answers.light,
        newer: true,
        older: true,
    };
    return Object.keys(useful).filter((tune) => useful[tune] && finds(tune));
}
