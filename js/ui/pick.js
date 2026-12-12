// "Pick for me": two quick questions, then one title from the curated shelves.
//
// Interface:
//   mountPick(trigger)   opens the picker when `trigger` is clicked. Builds its own <dialog>.
//
// Behind it: the question flow, matching answers to shelves and runtimes, a fallback when
// nothing matches exactly, never picking the same title twice in a row, and the reveal.

import { getTitles, posterAt } from "../omdb.js";
import { shelves } from "../catalog.js";
import { detailsUrl, escape } from "./cards.js";
import { paletteOf } from "../ambient.js";

const TIMES = [
    { id: "short", label: "Under 2 hours", fits: (t) => t.type === "movie" && minutes(t) <= 120 },
    { id: "long", label: "A long one is fine", fits: (t) => t.type === "movie" },
    { id: "episode", label: "Just an episode", fits: (t) => t.type === "series" },
];

const MOODS = [
    { id: "dread", label: "On edge", hint: "Horror" },
    { id: "worlds", label: "Somewhere else", hint: "Sci-fi & fantasy" },
    { id: "crime", label: "Something dark", hint: "Crime" },
    { id: "western", label: "A slow showdown", hint: "Westerns" },
];

const minutes = (t) => parseInt(t.runtime, 10) || 999;
const shelfIds = (id) => shelves.find((s) => s.id === id)?.ids || [];

// Pure: given every candidate title and the answers, return the pool to pick from.
export function candidates(titles, timeId, moodId) {
    const time = TIMES.find((t) => t.id === timeId);
    const moodPool = new Set(shelfIds(moodId));
    const inMood = titles.filter((t) => moodPool.has(t.id));
    const exact = inMood.filter(time.fits);
    if (exact.length) return { pool: exact, exact: true };
    // Most series aren't on a mood shelf, so any series from the series shelf will do.
    if (timeId === "episode") {
        const series = new Set(shelfIds("series"));
        const pool = titles.filter((t) => series.has(t.id) && time.fits(t));
        if (pool.length) return { pool, exact: true };
    }
    const sameKind = titles.filter(time.fits);
    return { pool: sameKind.length ? sameKind : inMood, exact: false };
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
    </section>
    <section class="pick-step" data-step="mood" hidden>
        <p class="eyebrow">Pick for me · 2 of 2</p>
        <h2 class="pick-q">What are you in the mood for?</h2>
        <div class="pick-choices pick-choices-grid">${choiceHTML(MOODS, "mood")}</div>
        <button type="button" class="pick-back" data-back>Back</button>
    </section>
    <section class="pick-step pick-result" data-step="result" hidden aria-live="polite"></section>`;
}

function resultHTML(t, exact) {
    const facts = [t.year, t.type === "series" ? (t.seasons ? `${t.seasons} seasons` : "Series") : t.runtime, t.genres.slice(0, 2).join(" / ")]
        .filter(Boolean).join(" · ");
    return `
        <p class="eyebrow">${exact ? "Tonight, watch" : "Closest match tonight"}</p>
        <img class="pick-poster" src="${escape(posterAt(t.poster, 600) || "")}" alt="">
        <h2 class="pick-title display">${escape(t.title)}</h2>
        <p class="pick-facts">${escape(facts)}${t.ratings.imdb ? ` · <span class="nowrap">★ ${t.ratings.imdb}</span>` : ""}</p>
        <div class="pick-actions">
            <a class="btn btn-primary" href="${detailsUrl(t.id)}">Trailer &amp; details</a>
            <button type="button" class="btn btn-ghost" data-again>Pick again</button>
        </div>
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
    let titlesPromise;
    const allTitles = () =>
        (titlesPromise ||= getTitles([...new Set(shelves.flatMap((s) => s.ids))]));

    function show(name) {
        for (const [key, el] of Object.entries(steps)) el.hidden = key !== name;
        steps[name].querySelector("button, a")?.focus({ preventScroll: true });
    }

    async function reveal() {
        const { pool, exact } = candidates(await allTitles(), answers.time, answers.mood);
        const choices = pool.length > 1 ? pool.filter((t) => t.id !== lastId) : pool;
        const pick = choices[Math.floor(Math.random() * choices.length)];
        if (!pick) return;
        lastId = pick.id;
        steps.result.innerHTML = resultHTML(pick, exact);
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
        else if (el.matches("[data-restart]")) show("time");
    });

    trigger.addEventListener("click", (event) => {
        event.preventDefault();
        allTitles();
        show("time");
        dialog.showModal();
    });
}
