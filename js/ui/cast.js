// The cast row on a film page: photo, name and character for everyone billed, each opening their own page.
//
// Interface:
//   mountCast(container, title) -> Promise<boolean>   true when a row was shown
//
// Wikidata usually has the full billed cast. When it doesn't know the film, the row falls back to
// OMDb's three or four lead actors, as name cards that still open a person page.
//
// Motion, so people can tell these open something:
//   - hover (mouse): the photo lifts and tilts toward the pointer on springs, a sheen follows it,
//     and "See their story" slides up over the photo. Keyboard focus shows the same cue.
//   - touch: a small arrow badge on every photo, a press-in on tap, and one light sweep across the
//     row the first time it scrolls into view.
//   - click: the photo morphs into the portrait on the person page (a cross-page View Transition).

import { castOf, photoAt } from "../people.js";
import { enhanceRail } from "./rail.js";
import { escape } from "./cards.js";
import { spring } from "../motion.js";

const arrow = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const initials = (name) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
export const HANDOFF_KEY = "cinemaHub.portrait";

function cardHTML(person, filmId, i) {
    const href = person.id
        ? `person.html?id=${encodeURIComponent(person.id)}`
        : `person.html?name=${encodeURIComponent(person.name)}&film=${encodeURIComponent(filmId)}`;
    const label = `${person.name}${person.character ? `, as ${person.character}` : ""}. Open their page`;
    return `
        <a class="cast-card" href="${href}" data-person="${escape(person.id || "")}" style="--i:${Math.min(i, 10)}" aria-label="${escape(label)}">
            <span class="cast-photo">
                <span class="cast-initials" aria-hidden="true">${escape(initials(person.name))}</span>
                ${person.photo ? `<img src="${escape(photoAt(person.photo, 250))}" alt="" loading="lazy" decoding="async" draggable="false">` : ""}
                <span class="cast-sheen" aria-hidden="true"></span>
                <span class="cast-cue" aria-hidden="true"><span>See their story</span>${arrow("M5 12h13m-5-5 5 5-5 5")}</span>
                <span class="cast-badge" aria-hidden="true">${arrow("M8 16 16 8m-6.5 0H16v6.5")}</span>
            </span>
            <span class="cast-name">${escape(person.name)}</span>
            ${person.character ? `<span class="cast-role">${escape(person.character)}</span>` : ""}
        </a>`;
}

const skeleton = (n) => Array.from({ length: n }, () => `
    <span class="cast-card is-skeleton" aria-hidden="true">
        <span class="cast-photo"></span><span class="cast-name">&nbsp;</span><span class="cast-role">&nbsp;</span>
    </span>`).join("");

/* ----- Hover: lift, tilt and sheen on springs (mouse only) ---------------------- */

const tilts = new WeakMap();

function tiltOf(card) {
    if (tilts.has(card)) return tilts.get(card);
    const photo = card.querySelector(".cast-photo");
    const s = { x: 0, y: 0, lift: 0 };
    const apply = () => {
        photo.style.transform =
            `perspective(700px) rotateX(${s.x}deg) rotateY(${s.y}deg) translateY(${-6 * s.lift}px)`;
    };
    // Decorative motion: a little bounce on the tilt, none on the lift.
    const t = {
        x: spring({ from: 0, to: 0, response: 0.45, damping: 0.78, onUpdate: (v) => { s.x = v; apply(); } }),
        y: spring({ from: 0, to: 0, response: 0.45, damping: 0.78, onUpdate: (v) => { s.y = v; apply(); } }),
        lift: spring({ from: 0, to: 0, response: 0.32, damping: 1, onUpdate: (v) => { s.lift = v; apply(); } }),
        flat() { photo.style.transform = ""; },
    };
    tilts.set(card, t);
    return t;
}

function bindHover(track) {
    const fine = matchMedia("(hover: hover) and (pointer: fine)");
    let current = null;
    const release = (card) => {
        const t = tiltOf(card);
        t.x.retarget(0);
        t.y.retarget(0);
        t.lift.retarget(0);
    };
    track.addEventListener("pointermove", (event) => {
        if (!fine.matches || event.pointerType !== "mouse" || reduceMotion.matches) return;
        if (track.closest(".is-dragging")) return;
        const card = event.target.closest(".cast-card:not(.is-skeleton)");
        if (card !== current) {
            if (current) release(current);
            current = card;
            if (card) tiltOf(card).lift.retarget(1);
        }
        if (!card) return;
        const r = card.querySelector(".cast-photo").getBoundingClientRect();
        const px = (event.clientX - r.left) / r.width;
        const py = (event.clientY - r.top) / r.height;
        const t = tiltOf(card);
        t.y.retarget((px - 0.5) * 14);
        t.x.retarget(-(py - 0.5) * 14);
        // The sheen sits where the light would catch: under the pointer.
        card.style.setProperty("--mx", `${(px * 100).toFixed(1)}%`);
        card.style.setProperty("--my", `${(py * 100).toFixed(1)}%`);
    });
    track.addEventListener("pointerleave", () => {
        if (current) release(current);
        current = null;
    });
}

/* ----- Click: hand the photo over to the person page ----------------------------- */

function bindHandoff(track) {
    track.addEventListener("click", (event) => {
        const card = event.target.closest(".cast-card[href]");
        if (!card || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey) return;
        document.querySelectorAll(".cast-photo[style*='view-transition-name']").forEach((el) => { el.style.viewTransitionName = ""; });
        const photo = card.querySelector(".cast-photo");
        const img = photo.querySelector("img");
        tiltOf(card).flat();
        photo.style.viewTransitionName = "portrait";
        try {
            sessionStorage.setItem(HANDOFF_KEY, JSON.stringify({
                id: card.dataset.person,
                src: img?.complete && img.naturalWidth ? img.currentSrc : null,
            }));
        } catch { /* private mode: the page still opens, just without the morph */ }
    });
}

/* ----- Entrance and the one-time "these open" sweep ------------------------------ */

function revealWhenSeen(section, ready) {
    let seen = false;
    let loaded = false;
    const go = () => {
        if (!seen || !loaded) return;
        section.classList.add("is-shown");
        if (reduceMotion.matches) return;
        // After the cards have landed, one sweep of light runs across them, left to right.
        setTimeout(() => section.classList.add("is-hinting"), 520);
        setTimeout(() => section.classList.remove("is-hinting"), 520 + 1700);
    };
    const io = new IntersectionObserver((entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        seen = true;
        io.disconnect();
        go();
    }, { threshold: 0.35 });
    io.observe(section);
    ready.then(() => { loaded = true; go(); });
}

export async function mountCast(container, title) {
    container.innerHTML = `
    <section class="shelf cast" id="cast" aria-labelledby="cast-title">
        <header class="shelf-head">
            <div>
                <h2 class="display shelf-title" id="cast-title">Cast</h2>
                <p class="shelf-note">Tap anyone for their story and every film</p>
            </div>
            <div class="shelf-tools">
                <span class="shelf-count" id="cast-count"></span>
                <button class="round-btn" type="button" data-rail-prev aria-label="Scroll the cast back">${arrow("m14.5 6-6 6 6 6")}</button>
                <button class="round-btn" type="button" data-rail-next aria-label="Scroll the cast forward">${arrow("m9.5 6 6 6-6 6")}</button>
            </div>
        </header>
        <div class="rail"><div class="rail-track">${skeleton(7)}</div></div>
    </section>`;
    const section = container.querySelector("#cast");
    const track = section.querySelector(".rail-track");
    enhanceRail(section);

    let resolveReady;
    revealWhenSeen(section, new Promise((r) => { resolveReady = r; }));

    let people = await castOf(title.id);
    if (!people.length) people = (title.actors || []).map((name) => ({ id: null, name, character: null, photo: null }));
    if (!people.length) {
        container.innerHTML = "";
        return false;
    }
    section.querySelector("#cast-count").textContent = `${String(people.length).padStart(2, "0")} people`;
    track.innerHTML = people.map((p, i) => cardHTML(p, title.id, i)).join("");
    track.querySelectorAll("img").forEach((img) => img.addEventListener("error", () => img.remove(), { once: true }));
    bindHover(track);
    bindHandoff(track);
    resolveReady();
    return true;
}
