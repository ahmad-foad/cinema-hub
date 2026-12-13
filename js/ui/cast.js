// The cast row on a film page: photo, name and character for everyone billed, each opening their own page.
//
// Interface:
//   mountCast(container, title) -> Promise<boolean>   true when a row was shown
//
// Wikidata usually has the full billed cast. When it doesn't know the film, the row falls back to
// OMDb's three or four lead actors, as name cards that still open a person page.

import { castOf, photoAt } from "../people.js";
import { enhanceRail } from "./rail.js";
import { escape } from "./cards.js";

const arrow = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const initials = (name) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

function cardHTML(person, filmId, i) {
    const href = person.id
        ? `person.html?id=${encodeURIComponent(person.id)}`
        : `person.html?name=${encodeURIComponent(person.name)}&film=${encodeURIComponent(filmId)}`;
    return `
        <a class="cast-card is-new" href="${href}" style="--i:${Math.min(i, 8)}">
            <span class="cast-photo">
                <span class="cast-initials" aria-hidden="true">${escape(initials(person.name))}</span>
                ${person.photo ? `<img src="${escape(photoAt(person.photo, 250))}" alt="" loading="lazy" decoding="async" draggable="false" onerror="this.remove()">` : ""}
            </span>
            <span class="cast-name">${escape(person.name)}</span>
            ${person.character ? `<span class="cast-role">${escape(person.character)}</span>` : ""}
        </a>`;
}

const skeleton = (n) => Array.from({ length: n }, () => `
    <span class="cast-card is-skeleton" aria-hidden="true">
        <span class="cast-photo"></span><span class="cast-name">&nbsp;</span><span class="cast-role">&nbsp;</span>
    </span>`).join("");

export async function mountCast(container, title) {
    container.innerHTML = `
    <section class="shelf cast" id="cast" aria-labelledby="cast-title">
        <header class="shelf-head">
            <div>
                <h2 class="display shelf-title" id="cast-title">Cast</h2>
                <p class="shelf-note">Tap a name for their story and every film</p>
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
    enhanceRail(section);

    let people = await castOf(title.id);
    if (!people.length) people = (title.actors || []).map((name) => ({ id: null, name, character: null, photo: null }));
    if (!people.length) {
        container.innerHTML = "";
        return false;
    }
    section.querySelector("#cast-count").textContent = `${String(people.length).padStart(2, "0")} people`;
    section.querySelector(".rail-track").innerHTML = people.map((p, i) => cardHTML(p, title.id, i)).join("");
    return true;
}
