import { getTitles, peekTitle, posterAt } from "../omdb.js";
import { featured, shelves, doubleBill, relatedIds } from "../catalog.js";
import { paletteOf, setAmbient } from "../ambient.js";
import { skeletonHTML, bindCards, detailsUrl, escape } from "../ui/cards.js";
import { shelfHTML, fillShelf, mountShelf } from "../ui/shelf.js";
import { enhanceRail } from "../ui/rail.js";
import { showCloudLinks } from "../cloud.js";
import { collections } from "../collections.js";
import { collectionCardHTML, fillCollectionCards } from "../ui/collection-card.js";
import { scoresHTML } from "../ui/scores.js";
import { mountChrome } from "../ui/chrome.js";
import { mountPick, openPick } from "../ui/pick.js";
import { spring, reducedMotion } from "../motion.js";

mountChrome();
mountPick(document.getElementById("pick-for-me"));

// "/?pick" opens the picker (the installed app's shortcut); "/?pick=last" returns to your last pick after signing in.
const wantsPick = new URLSearchParams(location.search).get("pick");
if (wantsPick !== null) {
    history.replaceState(null, "", "/");
    openPick({ last: wantsPick === "last" });
}

const $ = (id) => document.getElementById(id);

/* ----- Hero ------------------------------------------------------------- */

const hero = {
    index: 0,
    titles: [],
    poster: $("hero-poster"),
    reel: $("hero-reel"),
};

function heroFacts(t) {
    const kind = t.type === "series" ? (t.seasons ? `${t.seasons} seasons` : "Series") : t.runtime;
    return [t.year, kind, t.genres.slice(0, 2).join(" / "), t.rated].filter(Boolean).join("  ·  ");
}

function paintHero(t) {
    const title = $("hero-title");
    title.textContent = t.title;
    title.dataset.length = t.title.length > 26 ? "long" : t.title.length > 14 ? "medium" : "short";
    $("hero-eyebrow").textContent = t.type === "series" ? "Tonight’s series" : "Tonight’s feature";
    $("hero-facts").textContent = heroFacts(t);
    $("hero-plot").textContent = t.plot || "";
    $("hero-scores").innerHTML = scoresHTML(t);
    $("hero-cta").href = detailsUrl(t.id);
    hero.poster.href = detailsUrl(t.id);
    hero.poster.setAttribute("aria-label", `Open ${t.title}`);
    const heroImg = hero.poster.querySelector("img");
    heroImg.sizes = "(max-width: 900px) min(52vw, 260px), 400px";
    heroImg.srcset = `${posterAt(t.poster, 420)} 420w, ${posterAt(t.poster, 600)} 600w, ${posterAt(t.poster, 900)} 900w`;
    heroImg.src = posterAt(t.poster, 900);
    $("hero-backdrop").src = posterAt(t.poster, 300);
    [...hero.reel.children].forEach((b, i) => b.setAttribute("aria-pressed", String(i === hero.index)));
    paletteOf(posterAt(t.poster, 300)).then((p) => p && setAmbient(p));
}

function showFeature(index) {
    if (index === hero.index && hero.painted) return;
    hero.index = index;
    hero.painted = true;
    const t = hero.titles[index];
    // Preload so the swap never shows a half-loaded poster.
    const img = new Image();
    img.src = posterAt(t.poster, 900);
    const swap = () => paintHero(t);
    img.decode().catch(() => {}).then(() => {
        if (document.startViewTransition && !reducedMotion()) document.startViewTransition(swap);
        else swap();
    });
}

function buildReel() {
    hero.reel.innerHTML = hero.titles.map((t, i) => `
        <button class="reel-item" type="button" aria-pressed="${i === 0}" aria-label="${escape(t.title)}">
            <img src="${escape(posterAt(t.poster, 160))}" alt="" draggable="false">
        </button>`).join("");
    hero.reel.addEventListener("click", (event) => {
        const button = event.target.closest(".reel-item");
        if (button) showFeature([...hero.reel.children].indexOf(button));
    });
}

// The big poster leans gently toward the pointer.
function tiltHeroPoster() {
    const stage = document.querySelector(".hero-stage");
    if (!matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const state = { x: 0, y: 0 };
    const apply = () => {
        hero.poster.style.transform = `perspective(1600px) rotateY(${-12 + state.y}deg) rotateX(${3 + state.x}deg)`;
    };
    const x = spring({ from: 0, to: 0, response: 0.7, damping: 1, onUpdate: (v) => { state.x = v; apply(); } });
    const y = spring({ from: 0, to: 0, response: 0.7, damping: 1, onUpdate: (v) => { state.y = v; apply(); } });
    stage.addEventListener("pointermove", (event) => {
        const r = stage.getBoundingClientRect();
        y.retarget(((event.clientX - r.left) / r.width - 0.5) * 14);
        x.retarget(-((event.clientY - r.top) / r.height - 0.5) * 8);
    });
    stage.addEventListener("pointerleave", () => { x.retarget(0); y.retarget(0); });
}

// Clicking into a title from the hero: let the hero poster morph into the details poster.
function handOffHeroPoster(event) {
    if (event.defaultPrevented) return;
    hero.poster.style.viewTransitionName = "poster";
}

async function startHero() {
    // Paint instantly from cache if we've been here before.
    const cachedFirst = peekTitle(featured[0]);
    if (cachedFirst) {
        hero.titles = [cachedFirst];
        hero.index = 0;
        paintHero(cachedFirst);
    }
    hero.titles = await getTitles(featured);
    if (!hero.titles.length) {
        $("hero-title").textContent = "The projector is warming up";
        $("hero-plot").textContent = "We couldn’t reach the film database. Check your connection and refresh.";
        return;
    }
    buildReel();
    paintHero(hero.titles[0]);
    hero.painted = true;
    tiltHeroPoster();
    hero.poster.addEventListener("click", handOffHeroPoster);
    $("hero-cta").addEventListener("click", handOffHeroPoster);
}

/* ----- Shelves ---------------------------------------------------------- */

const browse = $("browse");

function doubleBillHTML() {
    return `
    <section class="double-bill" aria-labelledby="double-bill-title">
        <div class="double-bill-copy">
            <p class="eyebrow">${escape(doubleBill.eyebrow)}</p>
            <h2 class="display double-bill-title" id="double-bill-title">${escape(doubleBill.title)}</h2>
            <p class="double-bill-note">${escape(doubleBill.note)}</p>
        </div>
        <div class="double-bill-pair" data-cards>${skeletonHTML(2)}</div>
    </section>`;
}

// An invitation to the Top 250 (the nav link is hidden on phones, so this is the way in there).
function topPromoHTML() {
    return `
    <a class="top-promo" href="/top250.html">
        <span class="top-promo-num" aria-hidden="true">250</span>
        <span class="top-promo-copy">
            <span class="eyebrow">The all-time list</span>
            <span class="display top-promo-title">The Top 250</span>
            <span class="top-promo-note">The best-loved films ever made. How many have you seen?</span>
        </span>
        <span class="top-promo-go" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m9.5 6 6 6-6 6"/></svg></span>
    </a>`;
}

// Collections, in a row of their own. Posters load only once the row is close.
function collectionsHTML() {
    return `
    <section class="shelf" id="collections" aria-labelledby="collections-title">
        <header class="shelf-head">
            <div>
                <h2 class="display shelf-title" id="collections-title">Collections</h2>
                <p class="shelf-note">Watch them in order, first film to last</p>
            </div>
            <div class="shelf-tools"><a class="btn btn-ghost" href="/collections.html">See all ${collections.length}</a></div>
        </header>
        <div class="rail"><div class="rail-track">${collections.slice(0, 7).map((c) => collectionCardHTML(c)).join("")}</div></div>
    </section>`;
}

function startCollections() {
    const row = $("collections");
    enhanceRail(row);
    const near = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) return;
        near.disconnect();
        fillCollectionCards(row);
    }, { rootMargin: "600px" });
    near.observe(row);
}

function partyPromoHTML() {
    return `
    <a class="top-promo party-promo" href="/party.html" data-needs-cloud hidden>
        <span class="party-promo-votes" aria-hidden="true"><i></i><i></i><i></i></span>
        <span class="top-promo-copy">
            <span class="eyebrow">Watch party</span>
            <span class="display top-promo-title">Can’t agree? Vote.</span>
            <span class="top-promo-note">Choose a few films, send one link, and reveal the winner together.</span>
        </span>
        <span class="top-promo-go" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m9.5 6 6 6-6 6"/></svg></span>
    </a>`;
}

async function startShelves() {
    const [first, second, ...rest] = shelves;
    const fresh = await newFilms();
    const saved = window.Auth?.getWatchlist() || [];
    const yourList = saved.length ? { id: "your-list", title: "Your list", note: "Saved for later", ids: saved.slice(0, 40) } : null;
    const personal = [yourList, fresh, becauseYouSaved(saved), recentlyViewed()].filter(Boolean);
    browse.innerHTML = [...personal.map(shelfHTML), shelfHTML(first), shelfHTML(second), doubleBillHTML(), topPromoHTML(), collectionsHTML(), partyPromoHTML(), ...rest.map(shelfHTML)]
        .join("");
    bindCards(browse, { ambient: true });
    for (const shelf of personal) mountShelf($(shelf.id), shelf.ids);

    for (const shelf of shelves) {
        mountShelf($(shelf.id), shelf.ids);
    }
    startCollections();
    showCloudLinks(browse);
    fillShelf(document.querySelector(".double-bill"), doubleBill.ids);
}

// "Because you saved X": titles in the same spirit as your latest save, minus what you've already saved.
// Uses your latest save that sits on one of our shelves (others have nothing to match against).
function becauseYouSaved(saved) {
    const latest = saved.find((id) => relatedIds(id).length);
    if (!latest) return null;
    const ids = relatedIds(latest, 14).filter((id) => !saved.includes(id)).slice(0, 10);
    if (ids.length < 3) return null;
    const name = peekTitle(latest)?.title;
    return { id: "because-saved", title: name ? `Because you saved ${name}` : "More like your list", note: "Picked from the same shelves", ids };
}

// New and worth seeing: chosen every night by scripts/build-new.mjs. A stale or thin row is worse than none.
async function newFilms() {
    const data = await fetch("/data/new.json").then((r) => r.json()).catch(() => null);
    if (!data || data.ids.length < 4 || Date.now() - Date.parse(data.savedAt) > 14 * 864e5) return null;
    return { id: "new-films", title: "New and worth seeing", note: "Out lately, and people like them", ids: data.ids };
}

// Recently viewed: the titles you opened last, newest first.
function recentlyViewed() {
    const seen = [];
    for (const entry of [...(window.Auth?.getHistory() || [])].reverse()) {
        if (/^tt\d+$/.test(entry.id) && !seen.includes(entry.id)) seen.push(entry.id);
        if (seen.length === 10) break;
    }
    return seen.length >= 2 ? { id: "recent", title: "Recently viewed", note: "Pick up where you left off", ids: seen } : null;
}

// The hero loads first; shelves follow so the first paint isn't competing for the network.
startHero().finally(startShelves);
