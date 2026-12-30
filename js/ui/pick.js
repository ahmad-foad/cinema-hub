// "Pick for me": three quick questions, then one title worth your evening, with the reasons why.
//
// Interface:
//   mountPick(trigger)   opens the picker when `trigger` is clicked
//   openPick()           opens it from anywhere (the nav button, the ?pick shortcut)
//
// Builds its own <dialog> and loads its own stylesheet, so any page can use it.
// js/picker.js decides; this file asks the questions, shows the answer and remembers the last one.
// Kept in localStorage "cinemaHub.pick": your last answers, recent picks, and titles you said you've seen.

import { getTitle, getTitles, posterAt } from "../omdb.js";
import { diaryTitles } from "../diary-titles.js";
import { shelves, trailerFor } from "../catalog.js";
import { detailsUrl, escape } from "./cards.js";
import { scoresHTML } from "./scores.js";
import { paletteOf } from "../ambient.js";
import { loadTop } from "../top-list.js";
import { showCloudLinks } from "../cloud.js";
import { COMPANY, TIMES, MOODS, matches, pick, reasonsFor, tasteFrom, tuned, tunesFor, minutesOf } from "../picker.js";

const STORE = "cinemaHub.pick";
const LAST_PICK_HOURS = 6;
const FULL_CIRCLE = "M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0-18 0";

const icon = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const icons = {
    close: icon("M6 6l12 12M18 6 6 18"),
    back: icon("M15 5l-7 7 7 7"),
    play: `<svg viewBox="0 0 24 24" aria-hidden="true"><path class="is-solid" d="M8 5.5v13a.8.8 0 0 0 1.2.7l10.3-6.5a.8.8 0 0 0 0-1.4L9.2 4.8A.8.8 0 0 0 8 5.5Z"/></svg>`,
    save: icon("M6 3.5h12v17l-6-4-6 4z"),
    again: icon("M4 12a8 8 0 0 1 13.7-5.7L20 8.5M20 4v4.5h-4.5M20 12a8 8 0 0 1-13.7 5.7L4 15.5M4 20v-4.5h4.5"),
    clock: icon(`${FULL_CIRCLE}M12 7v5l3 2`),
    check: icon("M5 12.5l4.5 4.5L19 7.5"),
};

const TUNES = { shorter: "Shorter", lighter: "Lighter", newer: "Newer", older: "Older" };

/* ----- What we remember --------------------------------------------------- */

function recall() {
    try {
        const m = JSON.parse(localStorage.getItem(STORE)) || {};
        return { recent: [], seen: [], ...m };
    } catch { return { recent: [], seen: [] }; }
}
function remember(changes) {
    try { localStorage.setItem(STORE, JSON.stringify({ ...recall(), ...changes })); } catch { /* storage full */ }
}

/* ----- What there is to pick from ------------------------------------------ */

let titlesPromise;
// The curated shelves (full data) plus the Top 250 (light data: enough to choose with).
function allTitles() {
    return (titlesPromise ||= Promise.all([getTitles([...new Set(shelves.flatMap((s) => s.ids))]), loadTop()]).then(([curated, top]) => {
        const rankOf = Object.fromEntries(top.map((f) => [f.id, f.rank]));
        const all = new Map(curated.map((t) => [t.id, { ...t, topRank: rankOf[t.id] }]));
        for (const f of top) {
            if (!all.has(f.id)) all.set(f.id, { ...f, type: "movie", ratings: { imdb: f.rating }, topRank: f.rank });
        }
        return [...all.values()];
    }));
}

// Titles saved to your list that aren't in the collection still count when you pick only from your list.
async function gather(onlySaved) {
    const savedIds = window.Auth?.getWatchlist?.() || [];
    const diary = window.Auth?.getDiary?.() || [];
    const [base, mine, rated] = await Promise.all([allTitles(), onlySaved ? getTitles(savedIds.slice(0, 60)) : [], diaryTitles(diary)]); // (60: an imported list can be huge)
    const known = new Set(base.map((t) => t.id));
    const { recent, seen } = recall();
    return {
        titles: [...base, ...mine.filter((t) => !known.has(t.id))],
        ctx: {
            saved: new Set(savedIds), onlySaved, recent, taste: tasteFrom(diary, rated),
            seen: new Set([...diary.map((e) => e.id), ...seen]),
        },
    };
}

/* ----- Words --------------------------------------------------------------- */

const clock = (minutesFromNow) =>
    new Date(Date.now() + minutesFromNow * 60000).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const length = (m) => (m < 60 ? `${m}m` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}`);
const labelOf = (list, id) => list.find((x) => x.id === id)?.label;
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/* ----- Markup --------------------------------------------------------------- */

const choicesHTML = (items, name) => items.map((item, i) => `
    <button type="button" class="pick-choice" data-choose="${name}" data-id="${item.id}" style="--i:${i}${item.glow ? `;--tint:${item.glow}` : ""}">
        <span class="pick-choice-label">${item.label}</span>
        <small data-hint>${item.hint || ""}</small>
    </button>`).join("");

const stepHTML = (name, number, question, body) => `
    <section class="pick-step" data-step="${name}" hidden>
        <p class="eyebrow">Pick for me · ${number} of 3</p>
        <h2 class="pick-q" tabindex="-1">${question}</h2>
        ${body}
    </section>`;

function dialogHTML() {
    return `
    <header class="pick-bar">
        <button class="pick-round" type="button" data-back aria-label="Back">${icons.back}</button>
        <div class="pick-progress" aria-hidden="true"><i></i><i></i><i></i></div>
        <button class="pick-round" type="button" data-close aria-label="Close">${icons.close}</button>
    </header>
    ${stepHTML("company", 1, "Who’s watching?", `
        <div class="pick-choices is-pairs">${choicesHTML(COMPANY, "company")}</div>
        <label class="pick-from-list" hidden>
            <input type="checkbox" data-from-list>
            <span class="pick-switch" aria-hidden="true"></span>
            <span>Only from my list <small data-list-count></small></span>
        </label>
        <div class="pick-resume" data-resume hidden></div>`)}
    ${stepHTML("time", 2, "How long have you got?", `<div class="pick-choices">${choicesHTML(TIMES, "time")}</div>`)}
    ${stepHTML("mood", 3, "What are you in the mood for?", `<div class="pick-choices is-moods">${choicesHTML(MOODS, "mood")}</div>`)}
    <section class="pick-step pick-result" data-step="result" hidden></section>`;
}

function factsHTML(t) {
    const m = minutesOf(t);
    const facts = [
        t.year,
        t.type === "series" ? (t.seasons ? plural(Number(t.seasons), "season", "seasons") : "Series") : m && length(m),
        t.rated && !/^(not rated|unrated)$/i.test(t.rated) ? t.rated : null,
        t.genres?.slice(0, 2).join(" / "),
    ].filter(Boolean);
    return facts.map((f) => `<span>${escape(f)}</span>`).join("");
}

function creditsHTML(t) {
    const director = [t.director].flat().filter(Boolean).slice(0, 2).join(" and ");
    const actors = (t.actors || []).slice(0, 3).join(", ");
    const row = (term, value) => (value ? `<div><dt>${term}</dt><dd>${escape(value)}</dd></div>` : "");
    return `<dl class="pick-credits">${row("Directed by", director)}${row("With", actors)}</dl>`;
}

const FIT_LINE = {
    exact: () => "Tonight, watch",
    rewatch: () => "Worth seeing again",
    loose: () => "The closest match",
};
const FIT_NOTE = {
    rewatch: "You’ve seen everything that fits these answers, so here’s one to go back to.",
    loose: "Nothing fits every answer, so this is as near as it gets.",
};

function resultHTML({ t, fit, reasons, others, tunes, saved, hasPrevious }) {
    const m = t.type === "series" ? null : minutesOf(t);
    return `
    <div class="pick-hero">
        <div class="pick-frame">
            <img class="pick-poster" src="${escape(posterAt(t.poster, 600) || "")}" alt="Poster for ${escape(t.title)}">
        </div>
        <div class="pick-head">
            <p class="eyebrow">${FIT_LINE[fit]()}</p>
            <h2 class="pick-title display" tabindex="-1" data-length="${t.title.length > 24 ? "long" : "short"}">${escape(t.title)}</h2>
            <p class="pick-facts">${factsHTML(t)}</p>
            ${m ? `<p class="pick-ends">${icons.clock}<span>Start now, finish by <b>${clock(m)}</b></span></p>` : ""}
        </div>
        <div class="pick-body">
            ${FIT_NOTE[fit] ? `<p class="pick-note">${FIT_NOTE[fit]}</p>` : ""}
            ${reasons.length ? `<ul class="pick-reasons" aria-label="Why this one">${reasons.map((r) => `<li>${icons.check}<span>${escape(r)}</span></li>`).join("")}</ul>` : ""}
            ${t.plot ? `<p class="pick-plot">${escape(t.plot)}</p>` : ""}
            ${creditsHTML(t)}
            <dl class="scores pick-scores">${scoresHTML(t)}</dl>
        </div>
    </div>
    <div class="pick-actions">
        <button type="button" class="btn btn-primary" data-trailer>${icons.play}<span>${trailerFor(t.id) ? "Watch trailer" : "Find the trailer"}</span></button>
        <a class="btn btn-ghost" href="https://www.justwatch.com/us/search?q=${encodeURIComponent(t.title)}" target="_blank" rel="noopener">Where to watch</a>
        <button type="button" class="btn btn-ghost pick-save" data-save aria-pressed="${saved}">${icons.save}<span>${saved ? "Saved" : "Save"}</span></button>
        <a class="btn btn-ghost" href="${detailsUrl(t.id)}" data-details>Full details</a>
    </div>
    <div class="pick-tune" role="group" aria-label="Not quite right?">
        <button type="button" class="pick-chip is-main" data-again>${icons.again}<span>Another one</span></button>
        ${tunes.map((k) => `<button type="button" class="pick-chip" data-tune="${k}">${TUNES[k]}</button>`).join("")}
        <button type="button" class="pick-chip" data-seen>Seen it</button>
        <a class="pick-chip" href="/party.html?films=${[t, ...others].map((o) => o.id).join(",")}" data-needs-cloud hidden>Let friends vote</a>
        ${hasPrevious ? `<button type="button" class="pick-chip" data-previous>Previous pick</button>` : ""}
    </div>
    ${others.length ? `
    <div class="pick-others">
        <p class="pick-others-title">Or one of these</p>
        <div class="pick-others-row">${others.map((o) => `
            <button type="button" class="pick-other" data-other="${o.id}">
                <img src="${escape(posterAt(o.poster, 160) || "")}" alt="" loading="lazy">
                <span><b>${escape(o.title)}</b><small>${escape([o.year, minutesOf(o) && o.type !== "series" ? length(minutesOf(o)) : null].filter(Boolean).join(" · "))}</small></span>
            </button>`).join("")}</div>
    </div>` : ""}`;
}

/* ----- The dialog ----------------------------------------------------------- */

function loadStyles() {
    if (document.querySelector('link[href$="/pick.css"]')) return Promise.resolve();
    return new Promise((resolve) => {
        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = "/css/pick.css";
        link.onload = link.onerror = resolve;
        document.head.append(link);
    });
}

const ORDER = ["company", "time", "mood", "result"];

function build() {
    const dialog = document.createElement("dialog");
    dialog.className = "pick";
    dialog.setAttribute("aria-label", "Pick for me");
    dialog.innerHTML = dialogHTML();
    document.body.append(dialog);

    const $ = (selector) => dialog.querySelector(selector);
    const steps = Object.fromEntries([...dialog.querySelectorAll("[data-step]")].map((el) => [el.dataset.step, el]));
    const result = steps.result;
    const fromList = $("[data-from-list]");
    const progress = [...dialog.querySelectorAll(".pick-progress i")];

    let step = null;
    let answers = {};     // what you told us
    let current = null;   // { t, others, fit, reasons, answers } on screen
    let history = [];     // earlier picks, so "Another one" is never a mistake
    let turn = 0;         // ignores answers that arrive after you've moved on

    const setLight = (colour) => dialog.style.setProperty("--pick-glow", colour || "var(--amber)");

    function show(name, { focus = true } = {}) {
        const direction = step && ORDER.indexOf(name) < ORDER.indexOf(step) ? "back" : "forward";
        step = name;
        dialog.dataset.at = name;
        dialog.dataset.direction = direction;
        for (const [key, el] of Object.entries(steps)) el.hidden = key !== name;
        progress.forEach((bar, i) => bar.classList.toggle("is-done", i <= ORDER.indexOf(name)));
        $("[data-back]").style.visibility = name === "company" ? "hidden" : "";
        dialog.scrollTop = 0;
        if (focus) steps[name].querySelector("h2")?.focus({ preventScroll: true });
    }

    /* Each choice says what it leads to, given the answers so far. */
    async function describeChoices(name) {
        const mine = ++turn;
        const { titles, ctx } = await gather(fromList.checked);
        if (mine !== turn || step !== name) return;
        const count = (a) => {
            const all = matches(titles, a, ctx);
            return { all: all.length, fresh: all.filter((t) => !ctx.seen.has(t.id)).length };
        };
        for (const button of steps[name].querySelectorAll("[data-choose]")) {
            const id = button.dataset.id;
            const hint = button.querySelector("[data-hint]");
            if (name === "time") {
                const option = TIMES.find((x) => x.id === id);
                const { all } = count({ company: answers.company, time: id, mood: "any" });
                button.hidden = !all && !fromList.checked;
                hint.textContent = option.max ? `Done by ${clock(option.max)}` : option.hint;
            } else if (name === "mood") {
                const { all, fresh } = count({ ...answers, mood: id });
                button.disabled = !all;
                hint.textContent = !all ? "None" : fresh ? String(fresh) : "All seen";
                hint.setAttribute("aria-label", all ? (fresh ? plural(fresh, "title", "titles") : "You’ve seen them all") : "Nothing fits");
            }
        }
    }

    function answer(question, id) {
        answers = { ...answers, [question]: id };
        const next = ORDER[ORDER.indexOf(question) + 1];
        if (next === "result") return choose(answers);
        show(next);
        describeChoices(next);
    }

    /* Choosing. */
    async function choose(a) {
        const mine = ++turn;
        const { titles, ctx } = await gather(fromList.checked);
        const found = pick(titles, a, ctx);
        if (mine !== turn) return;
        if (!found) return showNothing();
        await present({ t: found.title, others: found.others, fit: found.fit, answers: a });
        // Only what you chose yourself is worth repeating tomorrow, not the nudges.
        remember({ answers: { company: a.company, time: a.time, mood: a.mood } });
    }

    async function present(next, { keep = true } = {}) {
        const mine = ++turn;
        if (step === "result") result.classList.add("is-leaving");
        // The full story: plot, cast, awards. Saved files, so this is quick; the light data is a fallback.
        const light = next.t;
        const [full, { titles, ctx }] = await Promise.all([getTitle(light.id), gather(fromList.checked)]);
        if (mine !== turn) return;
        if (keep && current && current.t.id !== light.id) history.push(current);
        const t = { ...light, ...(full || {}), topRank: light.topRank };
        current = { ...next, t };
        const { recent } = recall();
        remember({ recent: [...recent.filter((id) => id !== t.id), t.id].slice(-40), last: { id: t.id, title: t.title, at: Date.now() } });

        result.classList.remove("is-leaving", "is-lit");
        result.innerHTML = resultHTML({
            t, fit: next.fit, others: next.others,
            reasons: reasonsFor(t, next.answers, ctx),
            tunes: tunesFor(t, titles, next.answers, ctx),
            saved: Boolean(window.Auth?.isSaved?.(t.id)),
            hasPrevious: history.length > 0,
        });
        show("result");
        showCloudLinks(result);

        // The light comes up once there is a poster to light.
        const poster = result.querySelector(".pick-poster");
        const lit = () => requestAnimationFrame(() => result.classList.add("is-lit"));
        if (poster.complete) lit();
        else ["load", "error"].forEach((type) => poster.addEventListener(type, lit, { once: true }));
        poster.addEventListener("error", () => poster.closest(".pick-frame").classList.add("is-empty"), { once: true });
        paletteOf(posterAt(t.poster, 300)).then((p) => { if (current?.t.id === t.id && step === "result") setLight(p?.glow); }).catch(() => {});
    }

    function showNothing() {
        current = null;
        const list = fromList.checked;
        result.innerHTML = `
            <div class="pick-empty">
                <h2 class="pick-q" tabindex="-1">Nothing fits that</h2>
                <p>${list ? "There’s nothing like that on your list. Try the whole collection instead?" : "Try a different length or mood."}</p>
                <div class="pick-actions">
                    ${list ? `<button type="button" class="btn btn-primary" data-whole>Use the whole collection</button>` : ""}
                    <button type="button" class="btn btn-ghost" data-restart>Change my answers</button>
                </div>
            </div>`;
        result.classList.add("is-lit");
        show("result");
    }

    /* The trailer plays where the poster was. */
    function playTrailer() {
        const { t } = current;
        const video = trailerFor(t.id);
        if (!video) {
            const q = encodeURIComponent(`${t.title} ${String(t.year).slice(0, 4)} official trailer`);
            window.open(`https://www.youtube.com/results?search_query=${q}`, "_blank", "noopener");
            return;
        }
        const hero = result.querySelector(".pick-hero");
        const button = result.querySelector("[data-trailer] span");
        const playing = hero.querySelector(".pick-screen");
        if (playing) { playing.remove(); button.textContent = "Watch trailer"; return; }
        const screen = document.createElement("div");
        screen.className = "pick-screen";
        screen.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(video)}?autoplay=1&rel=0"
            title="${escape(t.title)} trailer" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>`;
        hero.prepend(screen);
        button.textContent = "Close trailer";
        dialog.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }

    function save(button) {
        const saved = window.Auth?.toggleWatchlist?.(current.t.id);
        if (saved === null || saved === undefined) {
            // Not signed in: come back to this same pick afterwards.
            location.href = `/login.html?next=${encodeURIComponent("/?pick=last")}`;
            return;
        }
        button.setAttribute("aria-pressed", String(saved));
        button.querySelector("span").textContent = saved ? "Saved" : "Save";
    }

    async function reopenLast() {
        const { last, answers: before } = recall();
        const t = (await allTitles()).find((x) => x.id === last?.id) || (last && await getTitle(last.id));
        if (!t) return show("company");
        answers = before || { company: "solo", time: t.type === "series" ? "episode" : "long", mood: "any" };
        await present({ t, others: [], fit: "exact", answers });
    }

    /* A quick way back to where you were. */
    function paintResume() {
        const { last, answers: before } = recall();
        const recentPick = last && Date.now() - last.at < LAST_PICK_HOURS * 3600e3;
        const words = before && [labelOf(COMPANY, before.company), labelOf(TIMES, before.time), labelOf(MOODS, before.mood)];
        const rows = [
            recentPick ? `<button type="button" class="pick-chip" data-last>Back to <b>${escape(last.title)}</b></button>` : "",
            words?.every(Boolean) ? `<button type="button" class="pick-chip" data-same title="${escape(words.join(" · "))}">Same answers as last time</button>` : "",
        ].join("");
        $("[data-resume]").innerHTML = rows;
        $("[data-resume]").hidden = !rows;
    }

    function back() {
        if (step === "result") { setLight(); show("mood"); describeChoices("mood"); }
        else if (step === "mood") { show("time"); describeChoices("time"); }
        else if (step === "time") show("company");
    }

    dialog.addEventListener("click", (event) => {
        if (event.target === dialog) return dialog.close();
        const details = event.target.closest("[data-details]");
        // The poster flies into the film page.
        if (details) { result.querySelector(".pick-poster").style.viewTransitionName = "poster"; return; }
        const el = event.target.closest("button");
        if (!el) return;
        const d = el.dataset;
        if (d.choose) answer(d.choose, d.id);
        else if ("close" in d) dialog.close();
        else if ("back" in d) back();
        else if ("last" in d) reopenLast();
        else if ("same" in d) { answers = recall().answers; choose(answers); }
        else if ("restart" in d) { setLight(); show("company"); }
        else if ("whole" in d) { fromList.checked = false; choose(answers); }
        else if ("trailer" in d) playTrailer();
        else if ("save" in d) save(el);
        else if ("again" in d) choose(current.answers);
        else if (d.tune) choose(tuned(current.answers, d.tune, current.t));
        else if ("seen" in d) {
            remember({ seen: [...new Set([...recall().seen, current.t.id])] });
            choose(current.answers);
        }
        else if ("previous" in d) present(history.pop(), { keep: false });
        else if (d.other) {
            const t = current.others.find((o) => o.id === d.other);
            // Swap places: the one you leave becomes a backup.
            present({ ...current, t, others: [current.t, ...current.others.filter((o) => o.id !== t.id)] }, { keep: false });
        }
    });

    // A mood lights the room while you consider it.
    const consider = (event) => {
        const tint = event.target.closest?.(".pick-choice:not(:disabled)")?.style.getPropertyValue("--tint");
        if (step === "mood") setLight(tint);
    };
    steps.mood.addEventListener("pointerover", (event) => event.pointerType === "mouse" && consider(event));
    steps.mood.addEventListener("focusin", consider);

    dialog.addEventListener("close", () => {
        turn++;
        result.querySelector(".pick-screen")?.remove(); // silence
        setLight();
    });

    return {
        async open({ last = false } = {}) {
            if (dialog.open) return;
            allTitles(); // start fetching while you read the first question
            const count = (window.Auth?.getWatchlist?.() || []).length;
            $(".pick-from-list").hidden = count < 2;
            if (count < 2) fromList.checked = false;
            $("[data-list-count]").textContent = `${count} saved`;
            answers = {};
            current = null;
            history = [];
            step = null;
            result.innerHTML = "";
            paintResume();
            show("company", { focus: false });
            dialog.showModal();
            steps.company.querySelector("h2").focus({ preventScroll: true });
            if (last) await reopenLast();
        },
    };
}

let picker;
export async function openPick(options) {
    await loadStyles();
    (picker ||= build()).open(options);
}

export function mountPick(trigger) {
    trigger?.addEventListener("click", (event) => { event.preventDefault(); openPick(); });
}
