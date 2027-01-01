// Film cursors: over a poster, the pointer becomes something from that film.
// Everywhere else it is a small gold ring drawn by the browser itself, so it never lags.
//
// Interface:
//   startFilmCursors()       -> on, if this device and its settings suit them
//   setFilmCursors(on)       -> remembers the choice
//   filmCursorsSuit()        -> false on touch screens, or with higher contrast asked for
//   filmCursorsOn()          -> the remembered choice; without one, on unless the device asks for less motion

import { peekTitle } from "../omdb.js";
import { draw, motifFor } from "../film-motifs.js";

const KEY = "cinemaHub.filmCursors";
const SIZE = 240; // the drawing's box in px; the pointer is its centre
const POSTERS = ".poster-card[href], .hero-poster[href], [data-film-cursor]"; // the last holds a film id

const suits = ["(hover: hover) and (pointer: fine)", "not (prefers-contrast: more)", "not (forced-colors: active)"].map((q) => matchMedia(q));
export const filmCursorsSuit = () => suits.every((q) => q.matches);
const calm = matchMedia("(prefers-reduced-motion: reduce)");
export const filmCursorsOn = () => (localStorage.getItem(KEY) || (calm.matches ? "off" : "on")) === "on";

let canvas, c, scale, frameId = 0, last = 0, started = false;
let poster = null, address = "", motif = "", leaving = false, show = 0, g = null;
const at = { x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0, down: false };

const usable = () => filmCursorsSuit() && filmCursorsOn();

function filmOf(link) {
    const id = link.dataset.filmCursor || /[?&]id=(tt\d+)/.exec(link.href)?.[1] || "";
    return motifFor(id, peekTitle(id)?.genres || [link.querySelector(".poster-sub")?.textContent.split(" · ")[1]]);
}

function enter(link) {
    poster?.classList.remove("has-film-cursor");
    poster = link;
    address = link.href;
    link.classList.add("has-film-cursor");
    const next = filmOf(link);
    // The same drawing carries on from poster to poster; a different one starts afresh.
    if (next !== motif || leaving || !show) { motif = next; g = { c, bits: [], t: 0, age: 0 }; show = 0; }
    leaving = false;
    if (!frameId) {
        scale = Math.min(devicePixelRatio || 1, 2);
        if (canvas.height !== Math.round(SIZE * scale)) canvas.width = canvas.height = Math.round(SIZE * scale);
        Object.assign(at, { px: at.x, py: at.y, vx: 0, vy: 0 });
        canvas.hidden = false;
        last = performance.now();
        frameId = requestAnimationFrame(frame);
    }
}

function leave() {
    poster?.classList.remove("has-film-cursor");
    poster = null;
    leaving = true;
}

function frame(now) {
    const dt = Math.min(Math.max((now - last) / 1000, 0.001), 0.04);
    last = now;
    if (poster && !poster.isConnected) leave();
    if (poster && poster.href !== address) enter(poster); // the home page's big poster changes film by itself
    show = Math.min(1, Math.max(0, show + (leaving ? -dt / 0.12 : dt / 0.26)));
    if (leaving && !show) { frameId = 0; canvas.hidden = true; return; }

    const dx = at.x - at.px, dy = at.y - at.py, k = 1 - Math.exp(-14 * dt);
    at.px = at.x; at.py = at.y;
    at.vx += (dx / dt - at.vx) * k; at.vy += (dy / dt - at.vy) * k;

    const p = 1 - (1 - show) ** 3, size = (0.6 + 0.4 * p) * (at.down ? 0.92 : 1);
    canvas.style.transform = `translate(${at.x - SIZE / 2}px, ${at.y - SIZE / 2}px)`;
    c.setTransform(scale, 0, 0, scale, 0, 0);
    c.clearRect(0, 0, SIZE, SIZE);
    c.translate(SIZE / 2, SIZE / 2);
    c.scale(size, size);
    canvas.style.opacity = p;
    Object.assign(g, { dt, p, dx, dy, vx: at.vx, vy: at.vy, down: at.down });
    g.t += dt; g.age += dt;
    draw(motif, g);
    frameId = requestAnimationFrame(frame);
}

// Menus and dialogs sit above everything, where the drawing can't follow. There the browser's own cursor stays.
function look(target) {
    const link = usable() && !target?.closest?.(".is-dragging, dialog, [popover]") ? target?.closest?.(POSTERS) : null;
    if (link === poster) return;
    if (link) enter(link); else if (poster) leave();
}

function start() {
    started = true;
    canvas = Object.assign(document.createElement("canvas"), { className: "film-cursor", hidden: true });
    canvas.setAttribute("aria-hidden", "true");
    document.body.append(canvas);
    c = canvas.getContext("2d");
    const move = (event) => {
        if (event.pointerType !== "mouse") return leave();
        at.x = event.clientX; at.y = event.clientY;
        look(event.target);
    };
    addEventListener("pointermove", move, { passive: true });
    addEventListener("pointerdown", (event) => { at.down = true; move(event); }, { passive: true });
    for (const name of ["pointerup", "pointercancel", "dragend"]) addEventListener(name, () => { at.down = false; }, { passive: true });
    document.documentElement.addEventListener("pointerleave", leave);
    addEventListener("blur", leave);
    // Scrolling slides a new poster under a still mouse.
    let queued = 0;
    addEventListener("scroll", () => { queued ||= requestAnimationFrame(() => { queued = 0; if (frameId || poster) look(document.elementFromPoint(at.x, at.y)); }); }, { passive: true, capture: true });
}

function refresh() {
    const on = usable();
    document.documentElement.classList.toggle("film-cursors", on);
    if (on && !started) start();
    if (!on && poster) leave();
}

export function setFilmCursors(on) {
    localStorage.setItem(KEY, on ? "on" : "off");
    refresh();
}

export function startFilmCursors() {
    [...suits, calm].forEach((q) => q.addEventListener("change", refresh));
    refresh();
}
