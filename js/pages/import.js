// Bring your films with you: read an export, show what it found, and only then add it.

import { mountChrome } from "../ui/chrome.js";
import { escape } from "../ui/cards.js";
import { openFilmFinder } from "../ui/search.js";
import { readExport, identify } from "../import.js";

mountChrome();

const $ = (id) => document.getElementById(id);
const drop = $("import-drop");
const status = $("import-status");
const review = $("import-review");
const SHOW = 60;
let busy = false;

const films = (n) => `${n.toLocaleString("en")} ${n === 1 ? "film" : "films"}`;
const say = (text) => { status.textContent = text; };

$("import-file").addEventListener("change", (event) => { read([...event.target.files]); event.target.value = ""; });
["dragenter", "dragover"].forEach((type) => drop.addEventListener(type, (event) => { event.preventDefault(); drop.classList.add("is-over"); }));
["dragleave", "drop"].forEach((type) => drop.addEventListener(type, () => drop.classList.remove("is-over")));
drop.addEventListener("drop", (event) => { event.preventDefault(); read([...event.dataTransfer.files]); });
// Missing the box shouldn't make the browser open the file instead.
["dragover", "drop"].forEach((type) => addEventListener(type, (event) => event.preventDefault()));

async function read(files) {
    if (busy || !files.length) return;
    busy = true;
    drop.classList.add("is-busy");
    review.hidden = true;
    say("Reading your file…");
    try {
        const data = await readExport(files);
        const items = [...data.rated, ...data.saved];
        if (!items.length) {
            say(data.unrated ? `That file has ${films(data.unrated)} without stars. The diary needs a rating, so there’s nothing to add.` : "That file has no films in it.");
            return;
        }
        if (items.some((i) => !i.id)) say(`Finding ${films(items.length)}…`);
        const { found, missing } = await identify(items, { onProgress: (p) => say(`Finding your films… ${Math.round(p * 100)}%`) });
        say("");
        showReview({ ...data, found, missing });
    } catch (error) {
        say(error.message === "unknown_file" || error instanceof RangeError
            ? "That doesn’t look like an export from Letterboxd, IMDb or Movie Night. Choose the file exactly as you downloaded it."
            : "Couldn’t finish looking up your films. Check your connection and try again. Nothing was added.");
    } finally {
        busy = false;
        drop.classList.remove("is-busy");
    }
}

const starsHTML = (n) => `<span class="import-stars" role="img" aria-label="${n} out of 5">${"★".repeat(n)}<i>${"★".repeat(5 - n)}</i></span>`;

function showReview({ from, found, missing, unrated, other }) {
    const inDiary = new Set(Auth.getDiary().map((e) => e.id));
    const inList = new Set(Auth.getWatchlist());
    const once = (list) => [...new Map(list.map((i) => [i.id, i])).values()];

    function paint() {
        const rated = once(found.filter((i) => i.rating));
        const fresh = rated.filter((i) => !inDiary.has(i.id)).sort((a, b) => new Date(b.at) - new Date(a.at));
        const have = rated.length - fresh.length;
        const ratedIds = new Set([...rated.map((i) => i.id), ...inDiary]);
        const toSave = once(found.filter((i) => !i.rating)).filter((i) => !inList.has(i.id) && !ratedIds.has(i.id));
        const nothing = !fresh.length && !toSave.length;
        const notes = [
            have && `${films(have)} already in your diary: left as they are.`,
            unrated && `${films(unrated)} watched without stars: left out, because the diary needs a rating.`,
            other && `${other} TV ${other === 1 ? "episode or game" : "episodes or games"}: left out.`,
            fresh.length && from !== "Movie Night" && `${from === "IMDb" ? "Scores out of ten become stars out of five" : "Half stars become whole stars"}, rounded up.`,
        ].filter(Boolean);

        review.innerHTML = `
            <h2 class="display import-title" tabindex="-1">${nothing ? "You have all of these already" : `${[fresh.length && `${films(fresh.length)} for your diary`, toSave.length && `${films(toSave.length)} to save`].filter(Boolean).join(", ")}`}</h2>
            ${notes.length ? `<ul class="import-notes">${notes.map((n) => `<li>${n}</li>`).join("")}</ul>` : ""}
            ${nothing ? "" : `<p class="import-actions"><button class="btn btn-primary" type="button" data-add>Add them</button><button class="btn btn-ghost" type="button" data-cancel>Not now</button></p>`}
            ${missing.length ? `
                <section class="import-missing"><h3>${films(missing.length)} we couldn’t place</h3><p>Search for any you want to keep. The rest are skipped.</p>
                <ul>${missing.slice(0, SHOW).map((i, n) => `<li><span>${escape(i.title)} <small>${escape(i.year)}</small></span><button class="btn btn-ghost" type="button" data-find="${n}" aria-label="Find ${escape(i.title)}">Find it</button></li>`).join("")}</ul>
                ${missing.length > SHOW ? `<p>…and ${missing.length - SHOW} more.</p>` : ""}</section>` : ""}
            ${fresh.length ? `<ul class="import-list">${fresh.slice(0, SHOW).map((i) => `<li><span>${escape(i.title)} <small>${escape(i.year)}</small></span>${starsHTML(i.rating)}</li>`).join("")}</ul>
                ${fresh.length > SHOW ? `<p class="import-more">…and ${(fresh.length - SHOW).toLocaleString("en")} more.</p>` : ""}` : ""}`;
        review.hidden = false;

        review.querySelector("[data-cancel]")?.addEventListener("click", () => { review.hidden = true; });
        review.querySelector("[data-add]")?.addEventListener("click", () => {
            const saved = Auth.importEntries({
                diary: Object.fromEntries(fresh.map(({ id, rating, note, at, film }) => [id, { rating, note, at, ...(film ? { film } : {}) }])),
                watchlist: toSave.map((i) => i.id),
            });
            if (!saved) return say("There isn’t enough room in this browser’s storage for that many films. Nothing was added.");
            review.innerHTML = `
                <h2 class="display import-title" tabindex="-1">Welcome <em>home</em></h2>
                <p class="import-done">${[fresh.length && `${films(fresh.length)} ${fresh.length === 1 ? "is" : "are"} in your diary`, toSave.length && `${films(toSave.length)} saved for later`].filter(Boolean).join(", and ")}. “Pick for me” now knows your taste too.</p>
                <p class="import-actions"><a class="btn btn-primary" href="/profile.html">See your diary</a></p>`;
            review.querySelector("h2").focus();
        });
        review.querySelectorAll("[data-find]").forEach((button) => button.addEventListener("click", () => {
            const item = missing[Number(button.dataset.find)];
            openFilmFinder({
                label: `Find “${item.title}”`,
                onPick: (hit) => {
                    missing.splice(missing.indexOf(item), 1);
                    found.push({ ...item, id: hit.id, title: hit.title, year: hit.year });
                    paint();
                },
            });
        }));
    }
    paint();
    review.querySelector("h2").focus({ preventScroll: true });
    review.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
}
