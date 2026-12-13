// Top 250: Movie Night's own ranking (built by scripts/build-top250.mjs into data/top250.json),
// with your diary and watchlist woven in: ticks on what you've seen, a progress bar, and "Hide what I've seen".

import { cardHTML, bindCards, escape } from "../ui/cards.js";
import { mountChrome } from "../ui/chrome.js";
import { enhanceSelect } from "../ui/select.js";

mountChrome();

const $ = (id) => document.getElementById(id);
const grid = $("top-grid");
const form = $("top-filters");
const user = window.Auth?.currentUser();
// Read before the filters rewrite the address: "#rank-5" means "show me number 5".
const arrivedAt = /^#rank-\d+$/.test(location.hash) ? location.hash : "";

// Older than this all count as "Classics".
const CLASSIC_BEFORE = 1960;
const decadeOf = (film) => {
    const year = parseInt(film.year, 10);
    return year < CLASSIC_BEFORE ? "classic" : String(Math.floor(year / 10) * 10);
};

const sorters = {
    rank: (a, b) => a.rank - b.rank,
    new: (a, b) => parseInt(b.year, 10) - parseInt(a.year, 10) || a.rank - b.rank,
    old: (a, b) => parseInt(a.year, 10) - parseInt(b.year, 10) || a.rank - b.rank,
    rating: (a, b) => b.rating - a.rating || a.rank - b.rank,
};

function diaryById() {
    return Object.fromEntries((user ? Auth.getDiary() : []).map((e) => [e.id, e]));
}

function cardFor(film, diary, saved) {
    // cardHTML expects the shape the rest of the site uses.
    const entry = diary[film.id];
    const note = entry
        ? `${"★".repeat(entry.rating)}${"☆".repeat(5 - entry.rating)} · seen`
        : [parseInt(film.year, 10), film.genres.find((g) => g !== "Drama") || film.genres[0]].filter(Boolean).join(" · ");
    const html = cardHTML(
        { id: film.id, title: film.title, year: film.year, genres: film.genres, poster: film.poster, ratings: { imdb: film.rating } },
        { note },
    );
    const badges = [
        `<span class="top-rank" aria-label="Rank ${film.rank}">${film.rank}</span>`,
        entry ? `<span class="top-badge is-seen" title="In your diary" aria-label="Seen">✓</span>` : "",
        !entry && saved.has(film.id) ? `<span class="top-badge is-saved" title="On your list" aria-label="Saved">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3.5h12v17l-6-4-6 4z"/></svg></span>` : "",
    ].join("");
    return `<li class="top-item${entry ? " is-seen" : ""}" id="rank-${film.rank}">${html.replace('<span class="poster-frame">', `<span class="poster-frame">${badges}`)}</li>`;
}

function readFilters() {
    const data = new FormData(form);
    return {
        decade: data.get("decade") || "",
        genre: data.get("genre") || "",
        sort: data.get("sort") || "rank",
        hideSeen: data.get("hideSeen") === "on",
    };
}

// Filters live in the address too, so a filtered list can be shared.
function writeUrl(filters) {
    const params = new URLSearchParams();
    if (filters.decade) params.set("decade", filters.decade);
    if (filters.genre) params.set("genre", filters.genre);
    if (filters.sort !== "rank") params.set("sort", filters.sort);
    const query = params.toString();
    history.replaceState(null, "", query ? `?${query}` : location.pathname);
}

function render(films) {
    const filters = readFilters();
    const diary = diaryById();
    const saved = new Set(user ? Auth.getWatchlist() : []);

    const shown = films
        .filter((f) => !filters.decade || decadeOf(f) === filters.decade)
        .filter((f) => !filters.genre || f.genres.includes(filters.genre))
        .filter((f) => !filters.hideSeen || !diary[f.id])
        .sort(sorters[filters.sort] || sorters.rank);

    grid.innerHTML = shown.map((f) => cardFor(f, diary, saved)).join("");
    $("top-empty").hidden = shown.length > 0 || !filters.hideSeen;
    const narrowed = filters.decade || filters.genre || filters.hideSeen;
    $("top-count").textContent = narrowed ? `${shown.length} ${shown.length === 1 ? "film" : "films"}` : "";
    writeUrl(filters);
    updateCounts(films, filters, diary);

    // Progress: how much of the whole list is in your diary.
    if (user) {
        const seen = films.filter((f) => diary[f.id]).length;
        $("seen-count").textContent = String(seen);
        $("seen-total").textContent = String(films.length);
        const bar = $("seen-bar");
        bar.setAttribute("aria-valuenow", String(seen));
        bar.setAttribute("aria-valuemax", String(films.length));
        bar.style.setProperty("--done", `${(seen / films.length) * 100}%`);
        $("top-share-btn").hidden = seen === 0;
    }
}

function fillOptions(films) {
    const decades = [...new Set(films.map(decadeOf))].sort((a, b) => (a === "classic" ? 1 : b === "classic" ? -1 : b - a));
    $("f-decade").insertAdjacentHTML("beforeend", decades
        .map((d) => `<option value="${d}">${d === "classic" ? `Before ${CLASSIC_BEFORE}` : `${d}s`}</option>`).join(""));
    const counts = {};
    films.flatMap((f) => f.genres).forEach((g) => { counts[g] = (counts[g] || 0) + 1; });
    const genres = Object.keys(counts).filter((g) => counts[g] >= 3).sort();
    $("f-genre").insertAdjacentHTML("beforeend", genres.map((g) => `<option value="${escape(g)}">${escape(g)}</option>`).join(""));

    // Start from the address (a shared link), if it names valid choices.
    const params = new URLSearchParams(location.search);
    for (const [name, select] of [["decade", $("f-decade")], ["genre", $("f-genre")], ["sort", $("f-sort")]]) {
        const value = params.get(name);
        if (value && [...select.options].some((o) => o.value === value)) select.value = value;
    }
}

// Each choice shows how many films it would give, given the other filters ("Horror 6" within the 1980s).
const menus = [];
function updateCounts(films, filters, diary) {
    const pool = films.filter((f) => !filters.hideSeen || !diary[f.id]);
    const inDecade = (f, d) => !d || decadeOf(f) === d;
    const inGenre = (f, g) => !g || f.genres.includes(g);
    for (const o of $("f-decade").options) o.dataset.count = pool.filter((f) => inDecade(f, o.value) && inGenre(f, filters.genre)).length;
    for (const o of $("f-genre").options) o.dataset.count = pool.filter((f) => inGenre(f, o.value) && inDecade(f, filters.decade)).length;
    menus.forEach((m) => m.refresh());
}

async function start() {
    let films = [];
    try {
        films = (await fetch("/data/top250.json").then((r) => r.json())).films || [];
    } catch { /* shown below */ }
    if (!films.length) {
        grid.innerHTML = `<li class="top-error">Couldn’t load the list. Refresh to try again.</li>`;
        return;
    }

    if (user) {
        $("top-progress").hidden = false;
        $("hide-seen-wrap").hidden = false;
    } else {
        $("top-signin").hidden = false;
    }

    fillOptions(films);
    menus.push(
        enhanceSelect($("f-decade")),
        enhanceSelect($("f-genre"), { columns: 2 }),
        enhanceSelect($("f-sort")),
    );
    $("f-sort").dataset.neutral = "all"; // any sort is fine; it doesn't narrow the list
    render(films);
    bindCards(grid, { ambient: true });
    form.addEventListener("change", () => render(films));
    wireSurprise(films);
    if (user) wireShareCard(films);
    // Arriving from a film page's "#5 in the Top 250" chip: bring that film into view.
    if (arrivedAt) {
        const target = document.querySelector(arrivedAt);
        target?.scrollIntoView({ block: "center" });
        target?.classList.add("is-target");
    }
    form.addEventListener("submit", (event) => event.preventDefault());
    // Back from a film page where you rated it: refresh the ticks.
    addEventListener("pageshow", (event) => { if (event.persisted) render(films); });
}

start();

// Surprise me: a random film from what the filters show, skipping anything already in your diary.
function wireSurprise(films) {
    $("surprise-btn").addEventListener("click", () => {
        const filters = readFilters();
        const diary = diaryById();
        const pool = films
            .filter((f) => !filters.decade || decadeOf(f) === filters.decade)
            .filter((f) => !filters.genre || f.genres.includes(filters.genre))
            .filter((f) => !diary[f.id]);
        if (!pool.length) {
            $("top-count").textContent = "You’ve seen every film here. Impressive.";
            return;
        }
        const film = pool[Math.floor(Math.random() * pool.length)];
        location.href = `/movie.html?id=${film.id}`;
    });
}

// Share my progress: draws the card (only when asked, and again if the diary changed since).
function wireShareCard(films) {
    const dialog = $("top-dialog");
    const preview = $("top-preview");
    const share = $("top-card-share");
    const download = $("top-card-download");
    let file = null;
    let drawnFor = "";

    $("top-share-btn").addEventListener("click", async () => {
        dialog.showModal();
        const seen = new Set(Object.keys(diaryById()));
        const key = [...seen].sort().join();
        if (file && drawnFor === key) return;
        preview.innerHTML = `<p class="year-loading">Developing your card…</p>`;
        const { drawTopCard } = await import("../ui/top-card.js");
        const blob = await drawTopCard({ name: user.firstName || user.username, films, seen });
        if (!blob) {
            preview.innerHTML = `<p class="year-loading">Couldn’t draw the card. Try again in a moment.</p>`;
            return;
        }
        if (download.href) URL.revokeObjectURL(download.href);
        const url = URL.createObjectURL(blob);
        file = new File([blob], "my-top-250.jpg", { type: "image/jpeg" });
        drawnFor = key;
        preview.innerHTML = `<img src="${url}" alt="Your Top 250 progress card">`;
        download.href = url;
        download.removeAttribute("aria-disabled");
        share.disabled = false;
        if (!navigator.canShare?.({ files: [file] })) share.hidden = true;
    });

    share.addEventListener("click", async () => {
        try {
            await navigator.share({ files: [file], title: "My Top 250", text: "How much of the Movie Night Top 250 I’ve seen" });
        } catch { /* closed the sheet */ }
    });
    $("top-card-close").addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });
}
