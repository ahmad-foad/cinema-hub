// A collection as a card: three fanned posters, its title and mood, and how far you've got.
//
// Interface:
//   filmsFor(ids)               -> Promise<{ [id]: film }>  (saved lists first, so it costs one or two requests)
//   seenIds()                   -> Set of film ids in your diary (empty when signed out)
//   collectionCardHTML(c)       -> string
//   fanCardHTML({ href, ids, eyebrow, name, status, tint }) -> string   the same card for any set of films (your lists)
//   fillCollectionCards(root)   -> puts the posters in every card inside root

import { getTitles, posterAt } from "../omdb.js";
import { loadTop } from "../top-list.js";
import { collectionProgress } from "../collections.js";
import { escape } from "./cards.js";

export async function filmsFor(ids) {
    const top = Object.fromEntries((await loadTop().catch(() => [])).map((f) => [f.id, f]));
    const rest = await getTitles(ids.filter((id) => !top[id]));
    const found = Object.fromEntries(rest.map((t) => [t.id, { ...t, rating: t.ratings?.imdb }]));
    return Object.fromEntries(ids.map((id) => [id, top[id] || found[id]]).filter(([, film]) => film));
}

export function seenIds() {
    return new Set(window.Auth?.currentUser() ? Auth.getDiary().map((e) => e.id) : []);
}

// The fan shows the first, middle and last film.
const fanOf = (ids) => [...new Set([ids[0], ids[Math.floor(ids.length / 2)], ids.at(-1)])];

export function fanCardHTML({ href, ids, eyebrow, name, status, tint = "var(--amber)", bar = 0 }) {
    return `
    <a class="coll-card" href="${escape(href)}" data-fan="${escape(fanOf(ids).join(","))}" style="--tint:${tint}">
        <span class="coll-fan" aria-hidden="true"><span></span><span></span><span></span></span>
        <span class="coll-copy">
            <span class="eyebrow">${escape(eyebrow)}</span>
            <span class="display coll-name">${escape(name)}</span>
            <span class="coll-status">${status}</span>
        </span>
        ${bar ? `<span class="coll-bar" aria-hidden="true"><span style="width:${bar * 100}%"></span></span>` : ""}
    </a>`;
}

export function collectionCardHTML(c, seen = seenIds()) {
    const progress = collectionProgress(c, seen);
    const done = progress.seen === progress.total;
    const status = !progress.seen ? `${progress.total} films` : done ? "All seen ✓" : `${progress.seen} of ${progress.total} seen`;
    return fanCardHTML({
        href: `/collections.html?c=${c.id}`, ids: c.films.map((f) => f.id), eyebrow: c.eyebrow, name: c.short, status,
        tint: c.tint, bar: progress.seen / progress.total,
    });
}

export async function fillCollectionCards(root) {
    const cards = [...root.querySelectorAll("[data-fan]")];
    const fans = cards.map((card) => card.dataset.fan.split(","));
    const films = await filmsFor([...new Set(fans.flat())]);
    cards.forEach((card, i) => {
        card.querySelectorAll(".coll-fan span").forEach((slot, n) => {
            const poster = posterAt(films[fans[i][n]]?.poster, 220);
            if (!poster) return;
            const img = new Image();
            img.alt = "";
            img.decoding = "async";
            img.onload = () => slot.append(img);
            img.src = poster;
        });
    });
}
