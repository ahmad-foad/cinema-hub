// Lists people make and share.
//   /list.html              your lists, and a way to start one
//   /list.html?l=<id>       one list, for anyone with the link; its maker can edit it here
//   /list.html?new          the editor   (?new&films=tt…,tt… fills it in)
//
// Lists live in the cloud (supabase/upgrade-2.sql). Reading needs no account; making one does.

import { mountChrome } from "../ui/chrome.js";
import { cardHTML, skeletonHTML, bindCards, escape } from "../ui/cards.js";
import { filmsFor, seenIds, fanCardHTML, fillCollectionCards } from "../ui/collection-card.js";
import { openFilmFinder } from "../ui/search.js";
import { wireShareButton } from "../ui/share.js";
import { posterAt } from "../omdb.js";
import { listHead, applyHead } from "../page-head.js";
import { paletteOf, setAmbient } from "../ambient.js";
import { cloudReady, rpc, sayWhy } from "../cloud.js";
import { cloudCall, syncState } from "../sync.js";

mountChrome();

const main = document.getElementById("list");
const params = new URLSearchParams(location.search);
const MAX = 100;
const PAGE = 24;
const icon = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
const count = (n) => `${n} ${n === 1 ? "film" : "films"}`;

const headHTML = (eyebrow, title, lede) => `
    <header class="top-head">
        <p class="eyebrow">${eyebrow}</p>
        <h1 class="display coll-title">${title}</h1>
        ${lede ? `<p class="top-lede">${lede}</p>` : ""}
    </header>`;

function showMessage(title, text, link = `<a class="btn btn-primary" href="/list.html">Your lists</a>`) {
    main.innerHTML = `${headHTML("Lists", title, text)}<p>${link}</p>`;
}

/* ----- Your lists ----------------------------------------------------------- */

const backTo = () => encodeURIComponent(`${location.pathname}${location.search}`);

// Making lists needs an account that's connected to the cloud. True when all is well; otherwise says what to do.
async function canMakeLists() {
    if (!window.Auth?.currentUser()) {
        showMessage("Make a list, <em>share it</em>", "The five that made you love films. Everything to watch before you turn thirty. Put them in order, and send one link.",
            `<a class="btn btn-primary" href="/login.html?next=${backTo()}">Sign in to start</a>`);
        return false;
    }
    if (await syncState() !== "on") {
        showMessage("Sign in <em>again</em>", "Lists are kept online so that friends can open them. Sign out and back in on your profile to connect this browser.", `<a class="btn btn-primary" href="/profile.html">Your profile</a>`);
        return false;
    }
    return true;
}

async function showMine() {
    if (!(await canMakeLists())) return;
    const lists = await cloudCall("mn_list_mine");
    main.innerHTML = `
        ${headHTML("Lists", "Your <em>lists</em>", lists.length ? "Anyone with a list’s link can see it. Nobody can find it without one." : "The five that made you love films. Everything to watch before you turn thirty. Put them in order, and send one link.")}
        <p><a class="btn btn-primary" href="/list.html?new">Make a list</a></p>
        <div class="coll-grid list-mine">${lists.map((l) => fanCardHTML({ href: `/list.html?l=${l.id}`, ids: l.films, eyebrow: "Your list", name: l.title, status: count(l.films.length) })).join("")}</div>`;
    fillCollectionCards(main);
}

/* ----- One list --------------------------------------------------------------- */

async function showOne(id) {
    // The maker is recognised only when asked as themself; if that fails, look at it like anyone else.
    const signedIn = Boolean(window.Auth?.currentUser());
    const list = (signedIn && await cloudCall("mn_list_get", { p_id: id }).catch(() => null)) || await rpc("mn_list_get", { p_id: id });
    if (!list) return showMessage("This list has <em>gone</em>", "Whoever made it has deleted it, or the link is missing a piece.");

    applyHead(listHead(list));
    const seen = seenIds();
    const done = list.films.filter((f) => seen.has(f)).length;
    main.innerHTML = `
        <header class="top-head">
            <p class="eyebrow">${list.mine ? "Your list" : `A list by ${escape(list.by || "a friend")}`}</p>
            <h1 class="display coll-title list-title">${escape(list.title)}</h1>
            ${list.note ? `<p class="top-lede list-note">${escape(list.note)}</p>` : ""}
            <p class="coll-facts">${count(list.films.length)}<span id="list-hours"></span>${done ? ` · you’ve seen ${done}` : ""}</p>
            <p class="list-actions">
                <button class="btn btn-primary" type="button" id="list-share">${icon("M12 15V3.5M7.5 8 12 3.5 16.5 8M5 13v5.5A2 2 0 0 0 7 20.5h10a2 2 0 0 0 2-2V13")}<span>Share link</span></button>
                <button class="btn btn-ghost" type="button" id="list-picture">Get the picture</button>
                ${list.mine ? `<button class="btn btn-ghost" type="button" id="list-edit">Edit</button>` : `<a class="btn btn-ghost" href="/list.html">Make your own</a>`}
            </p>
            <p class="account-error" id="list-error" role="status"></p>
        </header>
        <ol class="top-grid coll-films" id="list-films" aria-label="${escape(list.title)}">${skeletonHTML(Math.min(list.films.length, 12))}</ol>`;

    const link = `${location.origin}/list.html?l=${list.id}`;
    wireShareButton(document.getElementById("list-share"), () => ({ title: `${list.title} — Movie Night`, text: list.title, url: link }));
    document.getElementById("list-edit")?.addEventListener("click", () => showEditor(list));

    // The first page only: a long list shared widely would use up the site's daily film-data allowance.
    const films = await filmsFor(list.films.slice(0, PAGE));
    const found = list.films.map((f) => films[f]).filter(Boolean);
    const grid = document.getElementById("list-films");
    if (!grid) return; // already editing
    const itemHTML = (t) => {
        const i = list.films.indexOf(t.id);
        const card = cardHTML({ ...t, ratings: { imdb: t.rating } }, { note: seen.has(t.id) ? `${parseInt(t.year, 10) || ""} · seen` : undefined });
        const badges = `<span class="top-rank" aria-label="Number ${i + 1}">${i + 1}</span>${seen.has(t.id) ? `<span class="top-badge is-seen" title="In your diary" aria-label="Seen">✓</span>` : ""}`;
        return `<li class="top-item">${card.replace('<span class="poster-frame">', `<span class="poster-frame">${badges}`)}</li>`;
    };
    grid.innerHTML = found.map(itemHTML).join("") || `<li class="top-error">Couldn’t load the films. Refresh to try again.</li>`;
    bindCards(grid, { ambient: false });
    if (list.films.length > PAGE) {
        let shown = PAGE;
        const more = Object.assign(document.createElement("button"), { type: "button", className: "btn btn-ghost list-more", textContent: "Show more" });
        more.addEventListener("click", async () => {
            const ids = list.films.slice(shown, shown + PAGE);
            shown += PAGE;
            more.disabled = true;
            const next = await filmsFor(ids);
            grid.insertAdjacentHTML("beforeend", ids.map((f) => next[f]).filter(Boolean).map(itemHTML).join(""));
            more.disabled = false;
            if (shown >= list.films.length) more.remove();
        });
        grid.after(more);
    }
    const hours = Math.round(found.reduce((sum, t) => sum + (t.type === "series" ? 0 : parseInt(t.runtime, 10) || 0), 0) / 60);
    if (hours > 1 && list.films.length <= PAGE) document.getElementById("list-hours").textContent = ` · about ${hours} hours`;
    if (found[0]?.poster) paletteOf(posterAt(found[0].poster, 300)).then((p) => p && setAmbient(p));

    document.getElementById("list-picture").addEventListener("click", async (event) => {
        const button = event.currentTarget;
        button.disabled = true;
        try {
            const { drawListCard } = await import("../ui/list-card.js");
            const blob = await drawListCard({ title: list.title, by: list.by, films: found, total: list.films.length });
            const file = new File([blob], `${list.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "list"}.jpg`, { type: "image/jpeg" });
            if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
                await navigator.share({ files: [file], title: list.title }).catch(() => {});
            } else {
                const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(file), download: file.name });
                a.click();
                setTimeout(() => URL.revokeObjectURL(a.href), 1000);
            }
        } catch {
            document.getElementById("list-error").textContent = "Couldn’t draw the picture. Try again in a moment.";
        }
        button.disabled = false;
    });
}

/* ----- The editor --------------------------------------------------------------- */

async function showEditor({ id = null, title = "", note = "", films = [] } = {}) {
    let ids = [...films];
    const known = await filmsFor(ids);
    const isNew = !id;
    main.innerHTML = `
        ${headHTML(isNew ? "New list" : "Edit list", isNew ? "What’s it <em>about?</em>" : "Make it <em>right</em>")}
        <form class="list-form" id="list-form">
            <label class="account-field"><span>Title</span><input name="title" maxlength="60" value="${escape(title)}" placeholder="Films that made me call my mum" required></label>
            <label class="account-field"><span>A line about it, if you like</span><input name="note" maxlength="200" value="${escape(note)}"></label>
            <ol class="list-edit" id="list-edit-films" aria-label="Films in this list"></ol>
            <p class="account-error" id="list-error" role="alert"></p>
            <div class="list-save">
                <button class="btn btn-primary" type="submit">${isNew ? "Save and get the link" : "Save"}</button>
                <button class="btn btn-ghost" type="button" id="list-cancel">Cancel</button>
                ${isNew ? "" : `<button class="btn btn-ghost list-delete" type="button" id="list-delete">Delete list</button>`}
            </div>
        </form>`;
    scrollTo(0, 0);
    const form = document.getElementById("list-form");
    const error = document.getElementById("list-error");
    const box = document.getElementById("list-edit-films");

    function paint(focus) {
        box.innerHTML = ids.map((film, i) => {
            const t = known[film];
            const name = escape(t?.title || film);
            return `<li class="list-row" data-film="${film}">
                <span class="list-number">${i + 1}</span>
                <span class="hit-thumb">${t?.poster ? `<img src="${escape(posterAt(t.poster, 120))}" alt="">` : ""}</span>
                <span class="list-row-name">${name} <small>${parseInt(t?.year, 10) || ""}</small></span>
                <span class="list-row-tools">
                    <button type="button" data-move="-1" aria-label="Move ${name} up" ${i ? "" : "disabled"}>${icon("m6 14.5 6-6 6 6")}</button>
                    <button type="button" data-move="1" aria-label="Move ${name} down" ${i < ids.length - 1 ? "" : "disabled"}>${icon("m6 9.5 6 6 6-6")}</button>
                    <button type="button" data-remove aria-label="Remove ${name}">${icon("M6 6l12 12M18 6 6 18")}</button>
                </span></li>`;
        }).join("") + (ids.length < MAX ? `<li><button type="button" class="list-add" data-add>${icon("M12 5v14M5 12h14")}Add a film</button></li>` : "");
        if (focus) (box.querySelector(focus) || box.querySelector("[data-add]"))?.focus();
    }
    paint();

    box.addEventListener("click", (event) => {
        const button = event.target.closest("button");
        if (!button) return;
        if ("add" in button.dataset) {
            return openFilmFinder({
                label: "Add a film to the list",
                async onPick(hit) {
                    if (ids.includes(hit.id)) { error.textContent = `${hit.title} is already in the list.`; return; }
                    error.textContent = "";
                    known[hit.id] = hit;
                    ids.push(hit.id);
                    paint("[data-add]");
                },
            });
        }
        const film = button.closest("[data-film]").dataset.film;
        const at = ids.indexOf(film);
        if ("remove" in button.dataset) {
            ids.splice(at, 1);
            return paint("[data-add]");
        }
        const by = Number(button.dataset.move);
        ids.splice(at, 1);
        ids.splice(at + by, 0, film);
        const before = new Map([...box.children].map((li) => [li.dataset.film, li.getBoundingClientRect().top]));
        paint();
        // Rows glide to their new places, so you can see what moved.
        if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
            for (const li of box.children) {
                const gap = before.get(li.dataset.film) - li.getBoundingClientRect().top;
                if (gap) li.animate([{ transform: `translateY(${gap}px)` }, { transform: "none" }], { duration: 220, easing: "cubic-bezier(0.23, 1, 0.32, 1)" });
            }
        }
        const same = box.querySelector(`[data-film="${film}"] [data-move="${by}"]`);
        (same.disabled ? box.querySelector(`[data-film="${film}"] [data-move="${-by}"]`) : same)?.focus();
    });

    document.getElementById("list-cancel").addEventListener("click", () => { location.href = id ? `/list.html?l=${id}` : "/list.html"; });

    // Deleting takes two presses: the first only asks.
    const remove = document.getElementById("list-delete");
    remove?.addEventListener("click", async () => {
        if (!remove.dataset.sure) {
            remove.dataset.sure = "1";
            remove.textContent = "Press again to delete";
            setTimeout(() => { delete remove.dataset.sure; remove.textContent = "Delete list"; }, 4000);
            return;
        }
        try { await cloudCall("mn_list_delete", { p_id: id }); location.href = "/list.html"; } catch (e) { error.textContent = sayWhy(e); }
    });

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (!ids.length) { error.textContent = "Add at least one film."; return; }
        const submit = form.querySelector("[type=submit]");
        const data = Object.fromEntries(new FormData(form));
        submit.disabled = true;
        try {
            const saved = await cloudCall("mn_list_save", { p_id: id, p_title: data.title, p_note: data.note, p_films: ids });
            location.replace(`/list.html?l=${saved}`);
        } catch (e) {
            error.textContent = sayWhy(e);
            submit.disabled = false;
        }
    });
}

/* ----- Which one? --------------------------------------------------------------- */

const id = params.get("l");
try {
    if (!(await cloudReady())) showMessage("Not open <em>yet</em>", "Lists can’t be reached right now. Please try again later.", `<a class="btn btn-primary" href="/">Back to the films</a>`);
    else if (id) await showOne(id);
    else if (params.has("new")) {
        if (await canMakeLists()) await showEditor({ films: (params.get("films") || "").split(",").filter((f) => /^tt\d+$/.test(f)).slice(0, MAX) });
    } else await showMine();
} catch (error) {
    showMessage("Something went <em>wrong</em>", sayWhy(error));
}
