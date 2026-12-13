// "Pick for me": two quick questions, then one title from the curated shelves and the Top 250.
//
// Interface:
//   mountPick(trigger)   opens the picker when `trigger` is clicked. Builds its own <dialog>.
//
// Behind it: the question flow, matching answers to shelves, genres and runtimes, skipping what's
// already in your diary, a fallback when nothing matches exactly,
// no repeats among the last few picks, a line on why it was picked, and the reveal.

import { getTitles, posterAt } from "../omdb.js";
import { shelves } from "../catalog.js";
import { detailsUrl, escape } from "./cards.js";
import { paletteOf } from "../ambient.js";

const TIMES = [
    { id: "short", label: "Under 2 hours", fits: (t) => t.type === "movie" && minutes(t) <= 120 },
    { id: "long", label: "A long one is fine", fits: (t) => t.type === "movie" },
    { id: "episode", label: "Just an episode", fits: (t) => t.type === "series" },
];

// Each mood matches a curated shelf (if any) and a set of genres (for the Top 250 and series).
const MOODS = [
    { id: "dread", label: "On edge", hint: "Horror & thrillers", shelf: "dread", genres: ["Horror", "Thriller"] },
    { id: "worlds", label: "Somewhere else", hint: "Sci-fi & fantasy", shelf: "worlds", genres: ["Sci-Fi", "Fantasy"] },
    { id: "crime", label: "Something dark", hint: "Crime", shelf: "crime", genres: ["Crime"] },
    { id: "laugh", label: "Make me laugh", hint: "Comedy", genres: ["Comedy"] },
    { id: "warm", label: "Something warm", hint: "Animation, family & romance", genres: ["Animation", "Family", "Romance"] },
    { id: "epic", label: "Something epic", hint: "War, history & adventure", genres: ["War", "History", "Adventure"] },
    { id: "western", label: "A slow showdown", hint: "Westerns", shelf: "western", genres: ["Western"] },
    { id: "any", label: "Surprise me", hint: "Anything good" },
];

const minutes = (t) => parseInt(t.runtime, 10) || 999;
const shelfIds = (id) => shelves.find((s) => s.id === id)?.ids || [];

// Pure: given every candidate title and the answers, return the pool to pick from.
// `seen` is a Set of ids already in your diary. Tiers run from the best match down; the first tier
// with something you haven't seen wins. Only if you've seen everything are seen titles offered.
export function candidates(titles, timeId, moodId, seen = new Set()) {
    const time = TIMES.find((t) => t.id === timeId);
    const mood = MOODS.find((m) => m.id === moodId) || MOODS[MOODS.length - 1];
    const shelf = new Set(mood.shelf ? shelfIds(mood.shelf) : []);
    const inMood = mood.id === "any"
        ? titles
        : titles.filter((t) => shelf.has(t.id) || t.genres?.some((g) => mood.genres?.includes(g)));
    const isKind = (t) => (timeId === "episode" ? t.type === "series" : t.type === "movie");
    const series = new Set(shelfIds("series"));

    const tiers = [
        { pool: inMood.filter(time.fits), exact: true },
        // Few series carry a mood's genres, so any series from the series shelf will do.
        { pool: timeId === "episode" ? titles.filter((t) => series.has(t.id) && time.fits(t)) : [], exact: true },
        // Closest match: the right mood and kind, just longer than asked; then the right kind in any mood.
        { pool: inMood.filter(isKind), exact: false },
        { pool: titles.filter(time.fits), exact: false },
        { pool: titles.filter(isKind), exact: false },
        { pool: inMood, exact: false },
    ];
    for (const tier of tiers) {
        const fresh = tier.pool.filter((t) => !seen.has(t.id));
        if (fresh.length) return { pool: fresh, exact: tier.exact };
    }
    return tiers.find((tier) => tier.pool.length) || { pool: [], exact: false };
}

// One short line on why this title came up.
function reasonFor(t) {
    if (t.topRank) return `#${t.topRank} in the Movie Night Top 250`;
    const shelf = shelves.find((s) => s.ids.includes(t.id));
    return shelf ? `From our “${shelf.title}” shelf` : "";
}

const choiceHTML = (items, name) =>
    items.map((item) => `
        <button type="button" class="pick-choice" data-${name}="${item.id}">
            <span>${item.label}</span>${item.hint ? `<small>${item.hint}</small>` : ""}
        </button>`).join("");

function dialogHTML() {
    return `
    <button class="pick-close" type="button" aria-label="Close" data-close>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
    </button>
    <section class="pick-step" data-step="time">
        <p class="eyebrow">Pick for me · 1 of 2</p>
        <h2 class="pick-q">How much time do you have?</h2>
        <div class="pick-choices">${choiceHTML(TIMES, "time")}</div>
        <label class="pick-from-list" hidden>
            <input type="checkbox" data-from-list>
            <span class="pick-switch" aria-hidden="true"></span>
            <span>Only from my list <small data-list-count></small></span>
        </label>
    </section>
    <section class="pick-step" data-step="mood" hidden>
        <p class="eyebrow">Pick for me · 2 of 2</p>
        <h2 class="pick-q">What are you in the mood for?</h2>
        <div class="pick-choices pick-choices-grid">${choiceHTML(MOODS, "mood")}</div>
        <button type="button" class="pick-back" data-back>Back</button>
    </section>
    <section class="pick-step pick-result" data-step="result" hidden aria-live="polite"></section>`;
}

function resultHTML(t, exact, skipped = 0, fromList = false) {
    const reason = fromList ? "From your list" : reasonFor(t);
    const skippedNote = skipped
        ? `<p class="pick-skipped">Skipped ${skipped} ${skipped === 1 ? "title" : "titles"} already in your diary.</p>`
        : "";
    const facts = [t.year, t.type === "series" ? (t.seasons ? `${t.seasons} seasons` : "Series") : t.runtime, t.genres.slice(0, 2).join(" / ")]
        .filter(Boolean).join(" · ");
    return `
        <p class="eyebrow">${exact ? "Tonight, watch" : "Closest match tonight"}</p>
        <img class="pick-poster" src="${escape(posterAt(t.poster, 600) || "")}" alt="">
        <h2 class="pick-title display">${escape(t.title)}</h2>
        <p class="pick-facts">${escape(facts)}${t.ratings?.imdb ? ` · <span class="nowrap">★ ${t.ratings.imdb}</span>` : ""}</p>
        ${reason ? `<p class="pick-reason">${escape(reason)}</p>` : ""}
        <div class="pick-actions">
            <a class="btn btn-primary" href="${detailsUrl(t.id)}">Trailer &amp; details</a>
            <button type="button" class="btn btn-ghost pick-save" data-save aria-pressed="${Boolean(window.Auth?.isSaved(t.id))}">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3.5h12v17l-6-4-6 4z"/></svg>
                <span>${window.Auth?.isSaved(t.id) ? "Saved" : "Save"}</span>
            </button>
            <button type="button" class="btn btn-ghost" data-again>Not tonight</button>
        </div>
        ${skippedNote}
        <button type="button" class="pick-back" data-restart>Change answers</button>`;
}

export function mountPick(trigger) {
    if (!trigger) return;
    const dialog = document.createElement("dialog");
    dialog.className = "pick";
    dialog.setAttribute("aria-label", "Pick for me");
    dialog.innerHTML = dialogHTML();
    document.body.append(dialog);

    const steps = Object.fromEntries([...dialog.querySelectorAll("[data-step]")].map((el) => [el.dataset.step, el]));
    const answers = { time: null, mood: null };
    let lastId = null;
    const recent = [];
    let titlesPromise;
    // The curated shelves (full data), plus the Top 250 (light data, enough to pick and show a poster).
    const allTitles = () =>
        (titlesPromise ||= Promise.all([
            getTitles([...new Set(shelves.flatMap((s) => s.ids))]),
            fetch("/data/top250.json").then((r) => r.json()).then((d) => d.films || []).catch(() => []),
        ]).then(([curated, top]) => {
            const rankOf = Object.fromEntries(top.map((f) => [f.id, f.rank]));
            const byId = new Map(curated.map((t) => [t.id, { ...t, topRank: rankOf[t.id] }]));
            for (const f of top) {
                if (byId.has(f.id)) continue;
                byId.set(f.id, {
                    id: f.id, title: f.title, year: f.year, type: "movie", runtime: f.runtime,
                    genres: f.genres, poster: f.poster, ratings: { imdb: f.rating }, topRank: f.rank,
                });
            }
            return [...byId.values()];
        }));

    function show(name) {
        for (const [key, el] of Object.entries(steps)) el.hidden = key !== name;
        steps[name].querySelector("button, a")?.focus({ preventScroll: true });
    }

    const fromList = dialog.querySelector("[data-from-list]");
    const savedIds = () => window.Auth?.getWatchlist?.() || [];

    // Your saved titles, with their Top 250 rank when they have one.
    async function listTitles() {
        const [list, everything] = await Promise.all([getTitles(savedIds()), allTitles()]);
        const rankOf = Object.fromEntries(everything.filter((t) => t.topRank).map((t) => [t.id, t.topRank]));
        return list.map((t) => ({ ...t, topRank: rankOf[t.id] }));
    }

    async function reveal() {
        const onlyList = fromList.checked;
        const titles = onlyList ? await listTitles() : await allTitles();
        const seen = new Set((window.Auth?.getDiary() || []).map((e) => e.id));
        let { pool, exact } = candidates(titles, answers.time, answers.mood, seen);
        // A short list may have nothing close to the answers: then anything on it will do.
        if (onlyList && (!pool.length || pool.every((t) => seen.has(t.id)))) {
            const unseen = titles.filter((t) => !seen.has(t.id));
            if (unseen.length || !pool.length) ({ pool, exact } = { pool: unseen.length ? unseen : titles, exact: false });
        }
        // Don't repeat any of the last few picks (as many as the pool allows).
        const avoid = new Set(recent.slice(-Math.min(5, pool.length - 1)));
        const choices = pool.length > 1 ? pool.filter((t) => !avoid.has(t.id)) : pool;
        const pick = choices[Math.floor(Math.random() * choices.length)];
        if (!pick) return;
        lastId = pick.id;
        recent.push(pick.id);
        // How many in-mood titles we passed over because you've seen them.
        const all = candidates(titles, answers.time, answers.mood).pool;
        const skipped = pool.every((t) => !seen.has(t.id)) ? all.filter((t) => seen.has(t.id)).length : 0;
        steps.result.innerHTML = resultHTML(pick, exact, skipped, onlyList);
        steps.result.classList.remove("is-lit");
        show("result");
        const poster = steps.result.querySelector(".pick-poster");
        const light = () => requestAnimationFrame(() => steps.result.classList.add("is-lit"));
        poster.complete ? light() : poster.addEventListener("load", light, { once: true });
        poster.addEventListener("error", light, { once: true });
        // Tint the glow with the poster's own colour once we know it.
        paletteOf(posterAt(pick.poster, 300)).then((p) => {
            if (p?.glow && lastId === pick.id) steps.result.style.setProperty("--pick-glow", p.glow);
        });
    }

    dialog.addEventListener("click", (event) => {
        const el = event.target.closest("button");
        if (event.target === dialog || el?.matches("[data-close]")) return dialog.close();
        if (!el) return;
        if (el.dataset.time) { answers.time = el.dataset.time; show("mood"); }
        else if (el.dataset.mood) { answers.mood = el.dataset.mood; reveal(); }
        else if (el.matches("[data-back]")) show("time");
        else if (el.matches("[data-again]")) reveal();
        else if (el.matches("[data-save]")) {
            const saved = window.Auth?.toggleWatchlist(lastId);
            if (saved === null || saved === undefined) {
                location.href = `/login.html?next=${encodeURIComponent(location.pathname)}`;
                return;
            }
            el.setAttribute("aria-pressed", String(saved));
            el.querySelector("span").textContent = saved ? "Saved" : "Save";
        }
        else if (el.matches("[data-restart]")) show("time");
    });

    trigger.addEventListener("click", (event) => {
        event.preventDefault();
        allTitles();
        // "Only from my list" is offered once there are at least two titles to choose between.
        const count = savedIds().length;
        dialog.querySelector(".pick-from-list").hidden = count < 2;
        if (count < 2) fromList.checked = false;
        dialog.querySelector("[data-list-count]").textContent = `${count} saved`;
        show("time");
        dialog.showModal();
    });
}
