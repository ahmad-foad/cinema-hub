// A complete shelf: heading, throwable rail, skeletons while OMDb loads, then cards.
//
// Interface:
//   shelfHTML({ id, title, note, ids })    -> string (so pages can lay shelves out in one pass)
//   fillShelf(section, ids)                -> Promise<void> (loads titles, swaps skeletons for cards)
//   mountShelf(section, ids)               -> enhances the rail and fills it

import { getTitles } from "../omdb.js";
import { cardHTML, skeletonHTML, escape } from "./cards.js";
import { enhanceRail } from "./rail.js";

const arrow = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;

export function shelfHTML({ id, title, note, ids }) {
    return `
    <section class="shelf" id="${escape(id)}" aria-labelledby="${escape(id)}-title">
        <header class="shelf-head">
            <div>
                <h2 class="display shelf-title" id="${escape(id)}-title">${escape(title)}</h2>
                ${note ? `<p class="shelf-note">${escape(note)}</p>` : ""}
            </div>
            <div class="shelf-tools">
                <span class="shelf-count">${String(ids.length).padStart(2, "0")} titles</span>
                <button class="round-btn" type="button" data-rail-prev aria-label="Scroll ${escape(title)} back">${arrow("m14.5 6-6 6 6 6")}</button>
                <button class="round-btn" type="button" data-rail-next aria-label="Scroll ${escape(title)} forward">${arrow("m9.5 6 6 6-6 6")}</button>
            </div>
        </header>
        <div class="rail"><div class="rail-track">${skeletonHTML(Math.min(ids.length, 7))}</div></div>
    </section>`;
}

export async function fillShelf(section, ids) {
    const track = section.querySelector(".rail-track, [data-cards]");
    const titles = await getTitles(ids);
    if (!titles.length) {
        track.innerHTML = `<p class="shelf-empty">Couldn’t load these titles. Refresh to try again.</p>`;
        return;
    }
    track.innerHTML = titles.map((t) => cardHTML(t)).join("");
    [...track.children].forEach((card, i) => {
        card.classList.add("is-new");
        card.style.setProperty("--i", Math.min(i, 8));
    });
}

export function mountShelf(section, ids) {
    enhanceRail(section);
    return fillShelf(section, ids);
}
