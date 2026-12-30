// Collections. Without ?c= it shows them all; with one, that collection's films in order,
// with your diary woven in: ticks on what you've seen, a progress bar, and the next one to watch.

import { mountChrome } from "../ui/chrome.js";
import { cardHTML, skeletonHTML, bindCards, escape, detailsUrl } from "../ui/cards.js";
import { filmsFor, seenIds, collectionCardHTML, fillCollectionCards } from "../ui/collection-card.js";
import { collections, collectionById, collectionProgress } from "../collections.js";
import { collectionHead, applyHead } from "../page-head.js";
import { setAmbient } from "../ambient.js";
import { showCloudLinks } from "../cloud.js";

mountChrome();

const main = document.getElementById("collections");
const user = window.Auth?.currentUser();
const chosen = collectionById(new URLSearchParams(location.search).get("c"));
const seen = seenIds();

const chevron = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;

function showAll() {
    main.innerHTML = `
        <header class="top-head">
            <p class="eyebrow">Watch them in order</p>
            <h1 class="display top-title">Coll<em>ections</em></h1>
            <p class="top-lede">Whole filmographies, trilogies and a few themes, first film to last. Pick one and let it run for a few weeks${user ? "; every film you mark as seen moves the bar along" : ""}.</p>
            <p class="coll-own" data-needs-cloud hidden><a class="btn btn-ghost" href="/list.html">Or make your own list</a></p>
        </header>
        <div class="coll-grid">${collections.map((c) => collectionCardHTML(c, seen)).join("")}</div>`;
    fillCollectionCards(main);
    showCloudLinks(main);
}

function progressHTML(c) {
    if (!user) {
        return `<p class="top-signin"><a href="/login.html?next=${encodeURIComponent(`/collections.html?c=${c.id}`)}">Sign in</a> to tick off what you’ve seen.</p>`;
    }
    const p = collectionProgress(c, seen);
    return `
        <div class="top-progress">
            <div class="top-progress-text"><strong>${p.seen}</strong> of ${p.total} seen</div>
            <div class="top-progress-bar" role="progressbar" aria-label="Films seen" aria-valuemin="0" aria-valuemax="${p.total}" aria-valuenow="${p.seen}"><span style="--done:${(p.seen / p.total) * 100}%"></span></div>
            <p class="top-progress-hint">${p.next ? "Rate a film with <em>Seen it</em> and it’s ticked off here." : "Every one of them. That’s a proper marathon."}</p>
        </div>`;
}

function filmHTML(film, entry, number, stars) {
    const note = stars ? `${"★".repeat(stars)}${"☆".repeat(5 - stars)} · seen` : entry.year;
    const card = cardHTML(
        { id: film.id, title: film.title, year: entry.year, genres: film.genres, poster: film.poster, ratings: { imdb: film.rating } }, { note });
    const badges = `<span class="top-rank" aria-label="Number ${number}">${number}</span>${stars ? `<span class="top-badge is-seen" title="In your diary" aria-label="Seen">✓</span>` : ""}`;
    return `<li class="top-item${stars ? " is-seen" : ""}">${card.replace('<span class="poster-frame">', `<span class="poster-frame">${badges}`)}</li>`;
}

async function showOne(c) {
    applyHead(collectionHead(c));
    setAmbient({ glow: c.tint, deep: `color-mix(in oklab, ${c.tint} 30%, #000)` });
    const others = [...collections, ...collections].slice(collections.indexOf(c) + 1, collections.indexOf(c) + 5);
    main.innerHTML = `
        <header class="top-head">
            <a class="coll-back" href="/collections.html">${chevron("m14.5 6-6 6 6 6")}All collections</a>
            <p class="eyebrow">${escape(c.eyebrow)}</p>
            <h1 class="display coll-title">${escape(c.title)}</h1>
            <p class="top-lede">${escape(c.mood)}</p>
            <p class="coll-facts">${c.films.length} films · ${c.films[0].year}–${c.films.at(-1).year}<span id="coll-hours"></span></p>
            ${progressHTML(c)}
            <div id="coll-next"></div>
        </header>
        <ol class="top-grid coll-films" id="coll-films" aria-label="${escape(c.title)}, in order">${skeletonHTML(c.films.length)}</ol>
        <section aria-labelledby="coll-more">
            <h2 class="display coll-more" id="coll-more">More collections</h2>
            <div class="coll-grid coll-more-grid">${others.map((o) => collectionCardHTML(o, seen)).join("")}</div>
        </section>`;
    fillCollectionCards(main);

    const films = await filmsFor(c.films.map((f) => f.id));
    const list = document.getElementById("coll-films");
    if (!Object.keys(films).length) {
        list.innerHTML = `<li class="top-error">Couldn’t load the films. Refresh to try again.</li>`;
        return;
    }
    const stars = Object.fromEntries((user ? Auth.getDiary() : []).map((e) => [e.id, e.rating]));
    list.innerHTML = c.films.map((f, i) => (films[f.id] ? filmHTML(films[f.id], f, i + 1, stars[f.id]) : "")).join("");
    bindCards(list, { ambient: false });

    const minutes = c.films.reduce((sum, f) => sum + (parseInt(films[f.id]?.runtime, 10) || 0), 0);
    document.getElementById("coll-hours").textContent = ` · about ${Math.round(minutes / 60)} hours`;
    const { next, seen: count } = collectionProgress(c, seen);
    if (next && films[next.id]) {
        document.getElementById("coll-next").innerHTML = `
            <a class="btn btn-primary coll-next" href="${detailsUrl(next.id)}">${count ? "Next up" : "Start with"}: ${escape(films[next.id].title)}${chevron("m9.5 6 6 6-6 6")}</a>`;
    }
}

if (chosen) showOne(chosen);
else showAll();
