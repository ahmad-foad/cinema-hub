import { getTitles } from "../omdb.js";
import { cardHTML, skeletonHTML, bindCards } from "../ui/cards.js";
import { mountChrome } from "../ui/chrome.js";
import { cloudCall, cloudLogout, syncState } from "../sync.js";
import { cloudReady } from "../cloud.js";
import { fanCardHTML, fillCollectionCards } from "../ui/collection-card.js";
import { mountAccount } from "../ui/account.js";
import { diaryTitles } from "../diary-titles.js";
import { tasteOf, tasteHTML } from "../ui/taste.js";

mountChrome();

const $ = (id) => document.getElementById(id);
const user = Auth.currentUser();

$("profile-avatar").textContent = user.firstName[0] || "?";
$("profile-name").textContent = `${user.firstName} ${user.lastName}`;
$("profile-handle").textContent = `@${user.username}`;

$("sign-out").addEventListener("click", async () => {
    await cloudLogout();
    Auth.logout();
    location.href = "/login.html";
});

mountAccount($("account"));

// Sync status under your name.
syncState().then((state) => {
    const note = $("sync-note");
    if (state === "on") note.textContent = "Synced across your devices";
    else if (state === "signed-out-of-cloud") note.textContent = "Sign out and back in to sync your lists across devices";
    else return;
    note.dataset.state = state;
    note.hidden = false;
});

const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
function whenWatched(iso) {
    const minutes = Math.round((new Date(iso) - Date.now()) / 60000);
    if (minutes > -1) return "Just now";
    if (minutes > -60) return relative.format(minutes, "minute");
    if (minutes > -60 * 24) return relative.format(Math.round(minutes / 60), "hour");
    return relative.format(Math.round(minutes / 1440), "day");
}

// Big (imported) lists come a page at a time, so the browser and the film database can keep up.
const PAGE = 24;
function fillGrid(grid, ids, toCards) {
    let shown = 0;
    const more = Object.assign(document.createElement("button"), { type: "button", className: "btn btn-ghost grid-more", textContent: "Show more" });
    async function next() {
        const page = ids.slice(shown, shown + PAGE);
        const first = !shown;
        shown += page.length;
        more.remove();
        const holder = document.createElement("div");
        holder.innerHTML = skeletonHTML(Math.min(page.length, 6));
        const waiting = [...holder.children];
        grid.append(...waiting);
        const titles = await getTitles(page);
        holder.innerHTML = titles.map(toCards).join("");
        const cards = [...holder.children];
        waiting.forEach((card) => card.remove());
        grid.append(...cards);
        if (!first) cards[0]?.focus({ preventScroll: true });
        if (shown < ids.length) grid.after(more);
    }
    bindCards(grid, { ambient: true });
    more.addEventListener("click", next);
    return next();
}

async function renderSaved() {
    const ids = Auth.getWatchlist();
    if (!ids.length) return;
    $("saved-section").hidden = false;
    fillGrid($("saved-grid"), ids, (t) => cardHTML(t));
}
renderSaved();

async function renderLists() {
    if (!(await cloudReady()) || await syncState() !== "on") return;
    const lists = await cloudCall("mn_list_mine").catch(() => []);
    if (!lists.length) return;
    $("lists-grid").innerHTML = lists.map((l) => fanCardHTML({ href: `/list.html?l=${l.id}`, ids: l.films, eyebrow: "Your list", name: l.title, status: `${l.films.length} ${l.films.length === 1 ? "film" : "films"}` })).join("");
    $("lists-section").hidden = false;
    fillCollectionCards($("lists-grid"));
}
renderLists();

// Your diary: what you've seen, your stars, and the line you wrote.
async function renderDiary() {
    const entries = Auth.getDiary();
    if (!entries.length) return;
    $("diary-section").hidden = false;
    const average = entries.reduce((sum, e) => sum + e.rating, 0) / entries.length;
    $("diary-avg").textContent = `${entries.length} rated · average ${average.toFixed(1)}★`;
    const byId = Object.fromEntries(entries.map((e) => [e.id, e]));
    fillGrid($("diary-grid"), entries.map((e) => e.id), (t) => {
        const e = byId[t.id];
        const stars = "★".repeat(e.rating) + "☆".repeat(5 - e.rating);
        return cardHTML(t, { note: e.note ? `${stars}  “${e.note}”` : stars });
    });
    const titles = await diaryTitles(entries);
    wireRecap(entries, titles);
    const taste = tasteOf(entries, titles);
    if (taste) {
        $("taste").innerHTML = tasteHTML(taste);
        $("taste").hidden = false;
    }
}

// Your year in film: the full-screen recap, which ends on the card to share.
function wireRecap(entries, titles) {
    $("year-btn").addEventListener("click", async () => {
        const { openRecap } = await import("../ui/year-recap.js");
        openRecap({ name: user.firstName || user.username, entries, titles });
    });
}
renderDiary();

async function renderHistory() {
    const grid = $("history-grid");
    // Latest viewing of each title, newest first. Entries from the old site used numeric ids; skip those.
    const latest = new Map();
    for (const entry of Auth.getHistory()) {
        if (/^tt\d+$/.test(entry.id)) latest.set(entry.id, entry.watchedAt);
    }
    const entries = [...latest].sort((a, b) => new Date(b[1]) - new Date(a[1]));

    if (!entries.length) {
        grid.innerHTML = `
            <div class="history-empty">
                <p class="display">The reel is empty.</p>
                <p>Open any film or series and it will appear here.</p>
                <a class="btn btn-primary" href="/">Find something to watch</a>
            </div>`;
        return;
    }

    const first = entries[entries.length - 1][1];
    $("profile-since").textContent = new Date(first).toLocaleDateString("en", { month: "long", year: "numeric" });

    grid.innerHTML = skeletonHTML(Math.min(entries.length, 6));
    const titles = await getTitles(entries.map(([id]) => id));
    const watchedAt = Object.fromEntries(entries);
    grid.innerHTML = titles.map((t) => cardHTML(t, { note: whenWatched(watchedAt[t.id]) })).join("");
    [...grid.children].forEach((card, i) => { card.classList.add("is-new"); card.style.setProperty("--i", Math.min(i, 8)); });
    bindCards(grid, { ambient: true });

    // A few numbers about your viewing.
    $("stat-count").textContent = String(titles.length);
    // Series runtimes are per episode, so only films count toward hours.
    const minutes = titles.filter((t) => t.type === "movie").reduce((sum, t) => sum + (parseInt(t.runtime, 10) || 0), 0);
    $("stat-hours").textContent = (minutes / 60).toFixed(minutes < 600 ? 1 : 0);
    const genres = {};
    titles.flatMap((t) => t.genres).forEach((g) => { genres[g] = (genres[g] || 0) + 1; });
    const top = Object.entries(genres).sort((a, b) => b[1] - a[1])[0];
    if (top) $("stat-genre").textContent = top[0];
}

renderHistory();
