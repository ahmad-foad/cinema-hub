// Your year in film, one screen at a time, ending on the share card.
//
// Interface:
//   openRecap({ name, entries, titles })   entries: Auth.getDiary(), titles: the matching normalised titles
//
// Tap the right side to go on, the left to go back; hold to pause. Arrow keys and Space do the same.
// Screens with nothing to say (no favourite director, too few films for a busy month) are left out.
// With reduced motion nothing moves on by itself.

import { getTitles, posterAt } from "../omdb.js";
import { diaryYears, recapYear, yearSummary } from "../year.js";
import { drawYearCard } from "./year-card.js";
import { escape, detailsUrl } from "./cards.js";

const HOLD = 260; // ms before a press counts as "hold to pause" rather than a tap
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const plural = (n, one, many = `${one}s`) => (n === 1 ? one : many);
const stars = (n) => `<span class="recap-stars" role="img" aria-label="${n} out of 5 stars">${"★".repeat(n)}<i>${"★".repeat(5 - n)}</i></span>`;
const poster = (title, width = 400) => title.poster
    ? `<img src="${escape(posterAt(title.poster, width))}" alt="" draggable="false">`
    : `<b>${escape(title.title)}</b>`;

function hoursLine(hours) {
    if (hours < 24) return `${hours} ${plural(hours, "hour")} in the dark.`;
    const days = hours / 24;
    const text = days < 10 ? days.toFixed(1).replace(".0", "") : Math.round(days);
    return `${hours} hours in the dark. That’s ${text} ${text === "1" ? "day" : "days"}, back to back.`;
}

function averageLine(average) {
    if (average >= 4.5) return "You loved nearly everything.";
    if (average >= 3.7) return "You chose well.";
    if (average >= 2.8) return "A fair critic.";
    return "Not easily impressed.";
}

function screensFor(s, name, years) {
    const screens = [];
    screens.push(`
        <div class="recap-wall" aria-hidden="true">${s.top.map(({ title }) => `<span>${poster(title)}</span>`).join("")}</div>
        <p class="recap-kicker">${escape(name)}’s</p>
        <h2 class="recap-huge">${s.year} <em>in film</em></h2>
        ${years.length > 1 ? `<div class="recap-years" role="group" aria-label="Choose a year">${years
            .map((y) => `<button type="button" data-year="${y}" aria-pressed="${y === s.year}">${y}</button>`).join("")}</div>` : ""}`);
    screens.push(`
        <p class="recap-kicker">You rated</p>
        <h2 class="recap-number"><span data-count="${s.count}">${s.count}</span></h2>
        <p class="recap-lead">${plural(s.count, "title")} in ${s.year}.</p>
        ${s.hours ? `<p class="recap-note">${hoursLine(s.hours)}</p>` : ""}`);
    if (s.genres.length) {
        const most = s.genres[0].count;
        screens.push(`
            <p class="recap-kicker">You kept coming back to</p>
            <h2 class="recap-huge"><em>${escape(s.genres[0].name)}</em></h2>
            <ul class="recap-bars">${s.genres.map((g, i) => `
                <li style="--i:${i};--size:${g.count / most}"><span>${escape(g.name)}</span><b></b><span>${g.count}</span></li>`).join("")}</ul>`);
    }
    if (s.director) {
        const n = s.director.titles.length;
        screens.push(`
            <p class="recap-kicker">Your director</p>
            <h2 class="recap-huge">${escape(s.director.name)}</h2>
            <p class="recap-lead">${n} films in ${s.year}.</p>
            <div class="recap-fan">${s.director.titles.slice(0, 4).map((t, i) => `<span style="--i:${i}">${poster(t)}</span>`).join("")}</div>`);
    }
    if (s.count >= 4 && s.months.filter(Boolean).length >= 2) {
        const most = s.months[s.busiest];
        screens.push(`
            <p class="recap-kicker">Your busiest month</p>
            <h2 class="recap-huge"><em>${MONTHS[s.busiest]}</em></h2>
            <p class="recap-lead">${most} ${plural(most, "title")}.</p>
            <div class="recap-months" aria-hidden="true">${s.months.map((n, i) => `
                <span class="${i === s.busiest ? "is-most" : ""}" style="--i:${i};--size:${n / most}"><b></b>${MONTHS[i][0]}</span>`).join("")}</div>`);
    }
    screens.push(`
        <p class="recap-kicker">The best thing you saw</p>
        <a class="recap-best" href="${detailsUrl(s.best.title.id)}">${poster(s.best.title, 600)}</a>
        <h2 class="recap-title">${escape(s.best.title.title)}</h2>
        ${stars(s.best.rating)}
        ${s.best.note ? `<p class="recap-note">“${escape(s.best.note)}”</p>` : ""}
        <p class="recap-note recap-quiet">You gave ${s.average.toFixed(1)} on average. ${averageLine(s.average)}</p>`);
    screens.push(`
        <h2 class="sr-only">Your card to share</h2>
        <div class="recap-card" data-card><p>Developing your card…</p></div>
        <div class="recap-actions">
            <button class="btn btn-primary" type="button" data-share hidden>Share</button>
            <a class="btn btn-ghost" data-download aria-disabled="true">Download</a>
            <button class="btn btn-ghost" type="button" data-again>Watch again</button>
        </div>`);
    return screens;
}

function loadStyles() {
    if (document.querySelector('link[href$="/recap.css"]')) return Promise.resolve();
    return new Promise((resolve) => {
        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = "/css/recap.css";
        link.onload = link.onerror = resolve;
        document.head.append(link);
    });
}

const icon = (path) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;

export async function openRecap({ name, entries, titles }) {
    await loadStyles();
    const years = diaryYears(entries).filter((y) => yearSummary(entries, titles, y).count);
    if (!years.length) return;
    const first = recapYear(entries);
    let summary = yearSummary(entries, titles, years.includes(first) ? first : years[0]);
    let screens = [];
    let at = 0;
    let cardUrl = "";
    let counting = 0;

    const dialog = document.createElement("dialog");
    dialog.className = "recap";
    dialog.setAttribute("aria-label", "Your year in film");
    dialog.innerHTML = `
        <div class="recap-frame">
            <div class="recap-top">
                <div class="recap-progress" aria-hidden="true"></div>
                <button type="button" class="recap-icon" data-pause aria-label="Pause">
                    <span class="is-pause">${icon('<path d="M9 5v14M15 5v14"/>')}</span>
                    <span class="is-play">${icon('<path d="M8 5l11 7-11 7z"/>')}</span>
                </button>
                <button type="button" class="recap-icon" data-close aria-label="Close">${icon('<path d="M6 6l12 12M18 6L6 18"/>')}</button>
            </div>
            <div class="recap-stage" aria-live="polite"></div>
            <button type="button" class="recap-icon recap-step" data-back aria-label="Previous">${icon('<path d="M15 5l-7 7 7 7"/>')}</button>
            <button type="button" class="recap-icon recap-step" data-next aria-label="Next">${icon('<path d="M9 5l7 7-7 7"/>')}</button>
        </div>`;
    document.body.append(dialog);
    const $ = (selector) => dialog.querySelector(selector);
    const stage = $(".recap-stage");
    const progress = $(".recap-progress");
    const pauseButton = $("[data-pause]");

    function setPaused(paused) {
        dialog.classList.toggle("is-paused", paused);
        pauseButton.setAttribute("aria-label", paused ? "Play" : "Pause");
    }

    function countUp(element) {
        const target = Number(element.dataset.count);
        if (calm() || target < 5) return;
        const start = performance.now();
        const step = (now) => {
            const p = Math.min(1, (now - start) / 900);
            element.textContent = Math.round(target * (1 - (1 - p) ** 4));
            if (p < 1) counting = requestAnimationFrame(step);
        };
        element.textContent = 0;
        counting = requestAnimationFrame(step);
    }

    function show(index) {
        cancelAnimationFrame(counting);
        const back = index < at;
        at = Math.max(0, Math.min(screens.length - 1, index));
        stage.innerHTML = `<section class="recap-screen${back ? " is-back" : ""}">${screens[at]}</section>`;
        [...progress.children].forEach((bar, i) => { bar.className = i < at ? "is-done" : i === at ? "is-now" : ""; });
        $("[data-back]").disabled = at === 0;
        $("[data-next]").disabled = at === screens.length - 1;
        pauseButton.hidden = calm() || at === screens.length - 1;
        const number = stage.querySelector("[data-count]");
        if (number) countUp(number);
        if (stage.querySelector("[data-card]")) showCard();
    }

    // Imported films may have no poster yet: fetch the few this year's screens will show, then redraw.
    async function fillIn(year) {
        const shown = [...summary.top.map((x) => x.title), summary.best?.title, ...(summary.director?.titles || []).slice(0, 6)];
        const ids = [...new Set(shown.filter((t) => t?.partial).map((t) => t.id))];
        if (!ids.length) return;
        const full = new Map((await getTitles(ids)).map((t) => [t.id, t]));
        titles = titles.map((t) => full.get(t.id) || t);
        if (full.size && summary.year === year && dialog.isConnected) load(year, at);
    }

    function load(year, from = 0) {
        summary = yearSummary(entries, titles, year);
        screens = screensFor(summary, name, years);
        URL.revokeObjectURL(cardUrl);
        cardUrl = "";
        progress.innerHTML = screens.map(() => "<i><b></b></i>").join("");
        at = from;
        show(from);
        fillIn(year);
    }

    // The card is drawn once per year, then kept while the recap is open.
    let file = null;
    async function showCard() {
        const { year } = summary;
        if (!cardUrl) {
            const blob = await drawYearCard({ name, summary }).catch(() => null);
            if (summary.year !== year || !dialog.isConnected) return;
            if (!blob) {
                const box = stage.querySelector("[data-card]");
                if (box) box.innerHTML = "<p>Couldn’t draw the card. Try again in a moment.</p>";
                return;
            }
            file = new File([blob], `my-${year}-in-film.jpg`, { type: "image/jpeg" });
            URL.revokeObjectURL(cardUrl);
            cardUrl = URL.createObjectURL(blob);
        }
        const box = stage.querySelector("[data-card]");
        if (!box) return;
        box.innerHTML = `<img src="${cardUrl}" alt="Your ${year} in film: ${summary.count} rated, ${summary.hours} hours of film, mostly ${escape(summary.genre)}">`;
        const download = stage.querySelector("[data-download]");
        download.href = cardUrl;
        download.download = file.name;
        download.removeAttribute("aria-disabled");
        // Most computers have no share sheet for pictures: Download is the way there.
        stage.querySelector("[data-share]").hidden = !navigator.canShare?.({ files: [file] });
    }

    // Moves on when the current progress bar fills up. Pausing just freezes that bar.
    progress.addEventListener("animationend", () => show(at + 1));

    dialog.addEventListener("click", async (event) => {
        const target = event.target.closest("button, a");
        if (!target) return;
        const d = target.dataset;
        if ("close" in d) dialog.close();
        else if ("next" in d) show(at + 1);
        else if ("back" in d) show(at - 1);
        else if ("again" in d) { setPaused(false); show(0); }
        else if ("pause" in d) setPaused(!dialog.classList.contains("is-paused"));
        else if (d.year) { load(Number(d.year)); stage.querySelector(`[data-year="${d.year}"]`)?.focus(); }
        else if ("share" in d) {
            try {
                await navigator.share({ files: [file], title: `My ${summary.year} in film`, text: `My ${summary.year} in film, on Movie Night` });
            } catch { /* closed the sheet */ }
        }
    });

    // Tap to move, hold to pause.
    let pressed = 0;
    let wasPaused = false;
    stage.addEventListener("pointerdown", (event) => {
        if (event.button || event.target.closest("button, a")) return;
        pressed = performance.now();
        wasPaused = dialog.classList.contains("is-paused");
        setPaused(true);
    });
    addEventListener("pointercancel", release);
    addEventListener("pointerup", release);
    function release(event) {
        if (!pressed) return;
        const tap = event.type === "pointerup" && performance.now() - pressed < HOLD;
        pressed = 0;
        setPaused(wasPaused);
        if (!tap || at === screens.length - 1) return;
        const box = stage.getBoundingClientRect();
        show(event.clientX < box.left + box.width / 3 ? at - 1 : at + 1);
    }

    dialog.addEventListener("keydown", (event) => {
        if (event.key === "ArrowRight") show(at + 1);
        else if (event.key === "ArrowLeft") show(at - 1);
        else if (event.key === " " && !event.target.closest("button, a") && !pauseButton.hidden) {
            event.preventDefault();
            setPaused(!dialog.classList.contains("is-paused"));
        }
    });
    dialog.addEventListener("close", () => {
        cancelAnimationFrame(counting);
        removeEventListener("pointerup", release);
        removeEventListener("pointercancel", release);
        URL.revokeObjectURL(cardUrl);
        setTimeout(() => dialog.remove(), 300);
    });

    dialog.tabIndex = -1;
    dialog.showModal();
    dialog.focus();
    load(summary.year);
}
