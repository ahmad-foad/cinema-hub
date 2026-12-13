import { getTitles } from "../omdb.js";
import { cardHTML, skeletonHTML, bindCards } from "../ui/cards.js";
import { mountChrome } from "../ui/chrome.js";
import { yearSummary, drawYearCard } from "../ui/year-card.js";
import { cloudLogout, syncState } from "../sync.js";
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

async function renderSaved() {
    const ids = Auth.getWatchlist();
    if (!ids.length) return;
    $("saved-section").hidden = false;
    const grid = $("saved-grid");
    grid.innerHTML = skeletonHTML(Math.min(ids.length, 6));
    const titles = await getTitles(ids);
    grid.innerHTML = titles.map((t) => cardHTML(t)).join("");
    bindCards(grid, { ambient: true });
}
renderSaved();

// Your diary: what you've seen, your stars, and the line you wrote.
async function renderDiary() {
    const entries = Auth.getDiary();
    if (!entries.length) return;
    $("diary-section").hidden = false;
    const average = entries.reduce((sum, e) => sum + e.rating, 0) / entries.length;
    $("diary-avg").textContent = `${entries.length} rated · average ${average.toFixed(1)}★`;
    const grid = $("diary-grid");
    grid.innerHTML = skeletonHTML(Math.min(entries.length, 6));
    const titles = await getTitles(entries.map((e) => e.id));
    const byId = Object.fromEntries(entries.map((e) => [e.id, e]));
    grid.innerHTML = titles.map((t) => {
        const e = byId[t.id];
        const stars = "★".repeat(e.rating) + "☆".repeat(5 - e.rating);
        return cardHTML(t, { note: e.note ? `${stars}  “${e.note}”` : stars });
    }).join("");
    grid.querySelectorAll(".poster-sub").forEach((sub) => sub.classList.add("diary-note"));
    bindCards(grid, { ambient: true });
    wireYearCard(entries, titles);
    const taste = tasteOf(entries, titles);
    if (taste) {
        $("taste").innerHTML = tasteHTML(taste);
        $("taste").hidden = false;
    }
}

// Your year in film: a share card built from the diary.
function wireYearCard(entries, titles) {
    const dialog = $("year-dialog");
    const preview = $("year-preview");
    const share = $("year-share");
    const download = $("year-download");
    let file = null;
    let url = "";

    $("year-btn").addEventListener("click", async () => {
        dialog.showModal();
        if (file) return;
        const blob = await drawYearCard({ name: user.firstName || user.username, summary: yearSummary(entries, titles) });
        if (!blob) {
            preview.innerHTML = `<p class="year-loading">Couldn’t draw the card. Try again in a moment.</p>`;
            return;
        }
        file = new File([blob], "my-year-in-film.jpg", { type: "image/jpeg" });
        url = URL.createObjectURL(blob);
        preview.innerHTML = `<img src="${url}" alt="Your year in film card">`;
        download.href = url;
        download.removeAttribute("aria-disabled");
        share.disabled = false;
        // No share sheet with files (most computers): Download is the way.
        if (!navigator.canShare?.({ files: [file] })) share.hidden = true;
    });

    share.addEventListener("click", async () => {
        try {
            await navigator.share({ files: [file], title: "My year in film", text: "My year in film, on Movie Night" });
        } catch { /* closed the sheet */ }
    });
    $("year-close").addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });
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
