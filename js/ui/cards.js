// Poster cards: markup, the spring tilt on hover, ambient tint, and the hand-off
// to the details page (the poster morphs across pages with a View Transition).
//
// Interface:
//   cardHTML(title)            -> string
//   skeletonHTML(count)        -> string
//   bindCards(root, {ambient}) -> wires every card inside root, now and later

import { posterAt } from "../omdb.js";
import { paletteOf, setAmbient } from "../ambient.js";
import { spring } from "../motion.js";

const escape = (text = "") =>
    String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export { escape };

export function detailsUrl(id) {
    return `movie.html?id=${encodeURIComponent(id)}`;
}

export function cardHTML(title, { note } = {}) {
    const poster = posterAt(title.poster, 400);
    // "Drama" says little; prefer the more telling genre when there is one.
    const genre = title.genres?.find((g) => g !== "Drama") || title.genres?.[0];
    const sub = note ?? [title.year, genre].filter(Boolean).join(" · ");
    const score = title.ratings?.imdb;
    return `
    <a class="poster-card" href="${detailsUrl(title.id)}" data-id="${escape(title.id)}" data-poster="${escape(poster || "")}">
        <span class="poster-frame">
            ${poster
                ? `<img src="${escape(poster)}" srcset="${escape(posterAt(title.poster, 220))} 220w, ${escape(posterAt(title.poster, 320))} 320w, ${escape(poster)} 400w" sizes="(max-width: 1020px) 148px, 210px" alt="" loading="lazy" decoding="async" draggable="false">`
                : `<span class="poster-fallback">${escape(title.title)}</span>`}
            <span class="poster-glare" aria-hidden="true"></span>
            ${score ? `<span class="poster-score" aria-label="IMDb ${score}">${score.toFixed(1)}</span>` : ""}
        </span>
        <span class="poster-meta">
            <span class="poster-title">${escape(title.title)}</span>
            <span class="poster-sub">${escape(sub)}</span>
        </span>
    </a>`;
}

export function skeletonHTML(count = 6) {
    return Array.from({ length: count }, () => `
    <span class="poster-card is-skeleton" aria-hidden="true">
        <span class="poster-frame"></span>
        <span class="poster-meta"><span class="poster-title">&nbsp;</span><span class="poster-sub">&nbsp;</span></span>
    </span>`).join("");
}

// Name the clicked poster so the browser can morph it into the details page poster.
function markForTransition(card) {
    document.querySelectorAll("[style*='view-transition-name']").forEach((el) => {
        el.style.viewTransitionName = "";
    });
    const frame = card.querySelector(".poster-frame");
    if (frame) frame.style.viewTransitionName = "poster";
}

const tilts = new WeakMap();

function tiltOf(card) {
    if (tilts.has(card)) return tilts.get(card);
    const frame = card.querySelector(".poster-frame");
    const glare = card.querySelector(".poster-glare");
    const state = { x: 0, y: 0, lift: 0 };
    const apply = () => {
        frame.style.transform =
            `perspective(900px) rotateX(${state.x}deg) rotateY(${state.y}deg) translateY(${-6 * state.lift}px) scale(${1 + 0.03 * state.lift})`;
        if (glare) {
            glare.style.opacity = String(state.lift * 0.9);
            glare.style.transform = `translate(${state.y * 4}%, ${-state.x * 4}%)`;
        }
    };
    // Decorative motion: a touch of bounce is fine here.
    const options = { response: 0.45, damping: 0.75, onUpdate: apply };
    const tilt = {
        x: spring({ from: 0, to: 0, ...options, onUpdate: (v) => { state.x = v; apply(); } }),
        y: spring({ from: 0, to: 0, ...options, onUpdate: (v) => { state.y = v; apply(); } }),
        lift: spring({ from: 0, to: 0, response: 0.35, damping: 1, onUpdate: (v) => { state.lift = v; apply(); } }),
    };
    tilts.set(card, tilt);
    return tilt;
}

export function bindCards(root, { ambient = false } = {}) {
    root.addEventListener("click", (event) => {
        const card = event.target.closest(".poster-card[href]");
        if (card && !event.defaultPrevented) markForTransition(card);
    });

    const finePointer = matchMedia("(hover: hover) and (pointer: fine)");
    let current = null;
    let intent = 0;

    function engage(card) {
        const tilt = tiltOf(card);
        tilt.lift.retarget(1);
        if (ambient && card.dataset.poster) {
            // Only recolour the room once the pointer has settled on a poster.
            clearTimeout(intent);
            intent = setTimeout(() => paletteOf(card.dataset.poster).then((p) => p && setAmbient(p)), 280);
        }
    }

    function release(card) {
        clearTimeout(intent);
        const tilt = tiltOf(card);
        tilt.x.retarget(0);
        tilt.y.retarget(0);
        tilt.lift.retarget(0);
    }

    root.addEventListener("pointermove", (event) => {
        if (!finePointer.matches || event.pointerType !== "mouse") return;
        if (root.closest(".is-dragging") || event.target.closest(".is-dragging")) return;
        const card = event.target.closest(".poster-card[href]");
        if (card !== current) {
            if (current) release(current);
            current = card;
            if (card) engage(card);
        }
        if (!card) return;
        const rect = card.querySelector(".poster-frame").getBoundingClientRect();
        const px = (event.clientX - rect.left) / rect.width - 0.5;
        const py = (event.clientY - rect.top) / rect.height - 0.5;
        const tilt = tiltOf(card);
        tilt.y.retarget(px * 12);
        tilt.x.retarget(-py * 12);
    });

    root.addEventListener("pointerleave", () => {
        if (current) release(current);
        current = null;
    });
}
