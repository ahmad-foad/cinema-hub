import { getTitle, posterAt } from "../omdb.js";
import { resolveId, trailerFor, relatedIds } from "../catalog.js";
import { loadTop, sameDirector, alike } from "../top-list.js";
import { paletteOf, setAmbient } from "../ambient.js";
import { bindCards, escape } from "../ui/cards.js";
import { shelfHTML, mountShelf } from "../ui/shelf.js";
import { scoresHTML } from "../ui/scores.js";
import { mountChrome } from "../ui/chrome.js";
import { spring } from "../motion.js";
import { mountCast } from "../ui/cast.js";
import { imdbOf } from "../people.js";
import { collectionsWith } from "../collections.js";
import { applyHead, filmHead } from "../page-head.js";

mountChrome();

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
let id = resolveId(params.get("id"), params.get("type"));

// Old links (movie.html?id=17&type=movie) quietly become the new form.
if (id && id !== params.get("id")) history.replaceState(null, "", `movie.html?id=${id}`);

// Going back keeps the scroll position of the page you came from.
if (document.referrer && new URL(document.referrer).origin === location.origin) {
    $("back-link").addEventListener("click", (event) => {
        if (history.length > 1) {
            event.preventDefault();
            history.back();
        }
    });
}

function eyebrow(t) {
    const kind = t.type === "series" ? "Series" : "Film";
    const length = t.type === "series" ? (t.seasons && `${t.seasons} seasons`) : t.runtime;
    return [kind, t.year, length, t.rated].filter(Boolean).join("  ·  ");
}

function creditsHTML(t) {
    const rows = [
        [t.type === "series" ? "Created by" : "Directed by", t.director.length ? t.director : t.writers.slice(0, 2)],
        ["Written by", t.type === "series" ? [] : t.writers.slice(0, 3)],
        ["Starring", t.actors],
    ].filter(([, names]) => names.length);
    // Every name opens their own page (found through this film's credits, so namesakes don't mix).
    const link = (name) => `<a class="credit-link" href="person.html?name=${encodeURIComponent(name)}&film=${encodeURIComponent(t.id)}">${escape(name)}</a>`;
    return rows.map(([label, names]) => `
        <div><dt>${label}</dt><dd>${names.map(link).join("<br>")}</dd></div>`).join("");
}

function ticketHTML(t) {
    const rows = [
        ["Released", t.released],
        ["Runtime", t.runtime],
        ["Rated", t.rated],
        ["Language", t.language],
        ["Country", t.country],
        [t.type === "series" ? "Seasons" : "Box office", t.type === "series" ? t.seasons : t.boxOffice],
    ].filter(([, value]) => value);
    return rows.map(([label, value]) => `<div><dt>${label}</dt><dd>${escape(value)}</dd></div>`).join("");
}

function paint(t) {
    applyHead(filmHead(t));
    $("film-eyebrow").textContent = eyebrow(t);
    const title = $("film-title");
    title.textContent = t.title;
    title.dataset.length = t.title.length > 30 ? "long" : t.title.length > 16 ? "medium" : "short";
    $("film-genres").innerHTML = t.genres.map((g) => `<span>${escape(g)}</span>`).join("");
    showCollections(t.id);
    showTopRank(t.id);
    $("film-plot").textContent = t.plot || "No synopsis yet.";
    $("film-scores").innerHTML = scoresHTML(t);
    $("film-credits").innerHTML = creditsHTML(t);

    if (t.awards) {
        $("film-awards").hidden = false;
        $("film-awards").innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15a5 5 0 0 0 5-5V4H7v6a5 5 0 0 0 5 5Zm0 0v5m-4 0h8M7 6H4v2a3 3 0 0 0 3 3m10-5h3v2a3 3 0 0 1-3 3"/></svg>${escape(t.awards)}`;
    }

    wireSave(t.id);
    wireSeen(t);
    wireShare(t);

    const imdb = $("imdb-link");
    imdb.href = `https://www.imdb.com/title/${t.id}/`;
    imdb.hidden = false;

    // Where to watch: JustWatch lists every streaming service that has it.
    const where = $("where-link");
    where.href = `https://www.justwatch.com/us/search?q=${encodeURIComponent(t.title)}`;
    where.setAttribute("aria-label", `Where to watch ${t.title} (opens JustWatch)`);
    where.hidden = false;

    // Poster: keep the small cached one on screen, swap to a sharp one once it has decoded.
    const posterImg = $("film-poster-img");
    if (t.poster) {
        if (!posterImg.src) posterImg.src = posterAt(t.poster, 400);
        const sharp = new Image();
        sharp.src = posterAt(t.poster, 1000);
        sharp.decode().then(() => { posterImg.src = sharp.src; }).catch(() => {});
        $("film-backdrop").src = posterAt(t.poster, 300);
        paletteOf(posterAt(t.poster, 300)).then((p) => p && setAmbient(p));
    } else {
        $("film-poster").classList.add("is-empty");
        $("film-poster").innerHTML = `<span>${escape(t.title)}</span>`;
    }

    const ticket = $("ticket");
    $("ticket-type").textContent = t.type === "series" ? "Series" : "Feature";
    $("ticket-rows").innerHTML = ticketHTML(t);
    $("ticket-id").textContent = t.id.toUpperCase();
    $("ticket-code").style.setProperty("--seed", String(parseInt(t.id.slice(2), 10) % 97));
    ticket.hidden = false;

    setupTrailer(t);
    document.body.classList.add("is-ready");
}

/* ----- The screening: lights go down, the trailer plays ------------------- */

function setupTrailer(t) {
    const button = $("play-trailer");
    const video = trailerFor(t.id);
    button.hidden = false;

    if (!video) {
        button.querySelector("span").textContent = "Find the trailer";
        button.addEventListener("click", () => {
            const q = encodeURIComponent(`${t.title} ${t.year?.slice(0, 4) || ""} official trailer`);
            window.open(`https://www.youtube.com/results?search_query=${q}`, "_blank", "noopener");
        });
        return;
    }

    const dialog = $("screening");
    const frame = $("screening-frame");

    button.addEventListener("click", () => {
        frame.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(video)}?autoplay=1&rel=0&modestbranding=1"
            title="${escape(t.title)} trailer" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>`;
        document.documentElement.classList.add("lights-down");
        dialog.showModal();
    });

    const close = () => dialog.close();
    $("screening-close").addEventListener("click", close);
    dialog.addEventListener("click", (event) => { if (event.target === dialog) close(); });
    dialog.addEventListener("close", () => {
        document.documentElement.classList.remove("lights-down");
        // Stop playback once the exit animation has finished.
        setTimeout(() => { if (!dialog.open) frame.innerHTML = ""; }, 260);
    });
}

/* ----- Poster tilt -------------------------------------------------------- */

function tiltPoster() {
    const poster = $("film-poster");
    if (!matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const s = { x: 0, y: 0 };
    const apply = () => { poster.style.transform = `perspective(1400px) rotateX(${s.x}deg) rotateY(${s.y}deg)`; };
    const x = spring({ from: 0, to: 0, response: 0.6, damping: 0.85, onUpdate: (v) => { s.x = v; apply(); } });
    const y = spring({ from: 0, to: 0, response: 0.6, damping: 0.85, onUpdate: (v) => { s.y = v; apply(); } });
    poster.addEventListener("pointermove", (event) => {
        const r = poster.getBoundingClientRect();
        y.retarget(((event.clientX - r.left) / r.width - 0.5) * 10);
        x.retarget(-((event.clientY - r.top) / r.height - 0.5) * 10);
    });
    poster.addEventListener("pointerleave", () => { x.retarget(0); y.retarget(0); });
}

/* ----- Start --------------------------------------------------------------- */

function notFound() {
    $("film-title").textContent = "Lost in the projection booth";
    $("film-plot").textContent = "We couldn’t find this title. It may have been removed from the film database, or the link is broken.";
    $("film-eyebrow").textContent = "Not found";
    $("film-poster").classList.add("is-empty");
    document.body.classList.add("is-ready");
}

async function start() {
    // Links from a person page can name a title by its Wikidata id; swap it for the IMDb one.
    if (!id && /^Q\d+$/.test(params.get("wd") || "")) {
        id = await imdbOf(params.get("wd"));
        if (id) history.replaceState(null, "", `movie.html?id=${id}`);
    }
    if (!id) return notFound();
    const t = await getTitle(id);
    if (!t) return notFound();

    paint(t);
    tiltPoster();
    window.Auth?.addHistory(t.type, t.id);
    mountCast($("cast-slot"), t);

    const related = relatedIds(t.id);
    if (related.length) {
        const container = $("related");
        container.innerHTML = shelfHTML({ id: "more", title: "If you liked this", note: "More in the same spirit", ids: related });
        bindCards(container, { ambient: false });
        mountShelf($("more"), related);
    }
    showTopShelves(t, related);
}

// Rows from the Top 250: the same director's other films, and (when there's no curated row) films like this one.
// Their details are saved on the site, so these rows cost no OMDb requests.
async function showTopShelves(t, related) {
    const films = await loadTop();
    if (!films.length) return;
    const shown = new Set([t.id, ...related]);
    const rows = [];
    const byDirector = sameDirector(t, films).filter((f) => !shown.has(f.id)).slice(0, 12);
    if (byDirector.length) {
        const name = (Array.isArray(t.director) ? t.director : [t.director]).find((d) =>
            byDirector.some((f) => String(f.director).includes(d)));
        rows.push({ id: "same-director", title: `More from ${name}`, note: "Also in the Movie Night Top 250", films: byDirector });
        byDirector.forEach((f) => shown.add(f.id));
    }
    if (!related.length) {
        const like = alike(t, films).filter((f) => !shown.has(f.id)).slice(0, 12);
        if (like.length >= 3) rows.push({ id: "alike", title: "Also in the Top 250", note: "Close in genre and era", films: like });
    }
    if (!rows.length) return;
    const container = $("related");
    container.insertAdjacentHTML("beforeend", rows.map((r) => shelfHTML({ ...r, ids: r.films.map((f) => f.id) })).join(""));
    if (!related.length) bindCards(container, { ambient: false }); // the curated row already bound it
    rows.forEach((r) => mountShelf($(r.id), r.films.map((f) => f.id)));
}

start();

// Save for later. Signed-out visitors are sent to sign in, then brought back here.
function wireSave(id) {
    const button = $("save-btn");
    if (!button || button.dataset.wired) return;
    button.dataset.wired = "1";
    const label = button.querySelector("span");
    const render = () => {
        const saved = Auth.isSaved(id);
        button.setAttribute("aria-pressed", String(saved));
        label.textContent = saved ? "Saved" : "Save";
    };
    render();
    button.hidden = false;
    button.addEventListener("click", () => {
        if (Auth.toggleWatchlist(id) === null) {
            location.href = `/login.html?next=${encodeURIComponent(location.pathname + location.search)}`;
            return;
        }
        render();
    });
}

// Share: the phone's own share sheet where there is one, otherwise copy the link.
function wireShare(t) {
    const button = $("share-btn");
    if (!button || button.dataset.wired) return;
    button.dataset.wired = "1";
    const label = button.querySelector("span");
    let timer;
    button.hidden = false;
    button.addEventListener("click", async () => {
        const url = `${location.origin}/movie.html?id=${t.id}`;
        const data = { title: `${t.title} — Movie Night`, text: `Watch ${t.title} tonight?`, url };
        if (navigator.share && navigator.canShare?.(data) !== false && matchMedia("(pointer: coarse)").matches) {
            try { await navigator.share(data); } catch { /* closed the sheet */ }
            return;
        }
        label.textContent = (await copyText(url)) ? "Link copied" : "Copy failed";
        clearTimeout(timer);
        timer = setTimeout(() => { label.textContent = "Share"; }, 2000);
    });
}

async function copyText(text) {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch {
        // Older browsers, or the clipboard API refused: copy through a hidden field.
        const field = Object.assign(document.createElement("textarea"), { value: text, readOnly: true });
        field.style.cssText = "position:fixed;opacity:0;pointer-events:none";
        document.body.append(field);
        field.select();
        const ok = document.execCommand("copy");
        field.remove();
        return ok;
    }
}

// Seen it: rate 1-5 stars and keep a short note, Letterboxd-style. Lives in the profile diary.
function wireSeen(t) {
    const button = $("seen-btn");
    const dialog = $("rate-card");
    if (!button || !dialog || button.dataset.wired) return;
    button.dataset.wired = "1";
    const label = button.querySelector("span");
    const form = $("rate-form");
    const note = $("rate-note");
    const save = $("rate-save");
    const remove = $("rate-remove");
    const stars = [...form.querySelectorAll('input[name="rating"]')];

    const render = () => {
        const entry = Auth.getEntry(t.id);
        button.setAttribute("aria-pressed", String(Boolean(entry)));
        label.textContent = entry ? `Rated ${"★".repeat(entry.rating)}` : "Seen it";
        button.setAttribute("aria-label", entry ? `You rated this ${entry.rating} out of 5. Change rating` : "Seen it: rate this");
    };
    render();
    button.hidden = false;

    form.addEventListener("change", () => { save.disabled = !stars.some((s) => s.checked); });

    button.addEventListener("click", () => {
        if (!Auth.currentUser()) {
            location.href = `/login.html?next=${encodeURIComponent(location.pathname + location.search)}`;
            return;
        }
        const entry = Auth.getEntry(t.id);
        $("rate-title").textContent = `How was ${t.title}?`;
        stars.forEach((s) => { s.checked = entry ? Number(s.value) === entry.rating : false; });
        note.value = entry?.note || "";
        save.disabled = !entry;
        remove.hidden = !entry;
        dialog.showModal();
    });

    dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });
    // Save on submit (not on "close"), so the choice is stored the moment a button is pressed.
    form.addEventListener("submit", (event) => {
        const action = event.submitter?.value;
        if (action === "save") {
            const picked = stars.find((s) => s.checked);
            if (picked) Auth.setEntry(t.id, { rating: picked.value, note: note.value });
        } else if (action === "remove") {
            Auth.removeEntry(t.id);
        }
        render();
    });
}

// "#5 in the Top 250": a chip next to the genres when this film is on the list.
// "Nolan, in order": the way into every collection this film belongs to.
function showCollections(id) {
    $("film-genres").insertAdjacentHTML("afterbegin", collectionsWith(id)
        .map((c) => `<a class="top-chip is-quiet" href="/collections.html?c=${c.id}" aria-label="Part of the collection ${escape(c.title)}">${escape(c.short)}</a>`).join(""));
}

async function showTopRank(id) {
    try {
        const film = (await loadTop()).find((f) => f.id === id);
        const genres = $("film-genres");
        if (!film || genres.querySelector(".top-chip:not(.is-quiet)")) return;
        genres.insertAdjacentHTML("afterbegin",
            `<a class="top-chip" href="/top250.html#rank-${film.rank}" aria-label="Number ${film.rank} in the Movie Night Top 250">★ #${film.rank} in the Top 250</a>`);
    } catch { /* the list is a bonus; the page works without it */ }
}
