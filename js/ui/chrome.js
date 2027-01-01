// Page chrome shared by every page: the glass nav bar, the footer, and the theme switch.
//
// Interface:
//   mountChrome()   renders into <header id="site-nav"> and <footer id="site-footer"> if present.

import { mountSearch } from "./search.js";
import { showCloudLinks } from "../cloud.js";

const icons = {
    search: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>`,
    pick: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" stroke="none" d="M11 3l2.1 6.1L19 11l-5.900 1.900L11 19l-2.100-6.100L3 11l5.900-1.900z"/><path fill="currentColor" stroke="none" d="M18.500 15.500l.8 2.200 2.200.8-2.200.8-.8 2.200-.8-2.200-2.200-.8 2.200-.8z"/></svg>`,
    moon: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/></svg>`,
    sun: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/></svg>`,
};

const escape = (text = "") => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function navHTML() {
    const user = window.Auth?.currentUser();
    const here = location.pathname.replace(/\/index\.html$/, "/");
    const link = (href, label) =>
        `<a href="${href}" ${here === href ? 'aria-current="page"' : ""}>${label}</a>`;
    const account = user
        ? `<a class="nav-avatar" href="/profile.html" aria-label="Your profile" title="${escape(user.firstName)}">${escape(user.firstName[0] || "?")}</a>`
        : `<a class="nav-signin" href="/login.html">Sign in</a>`;
    return `
    <div class="nav-inner">
        <a class="brand" href="/"><span class="brand-dot" aria-hidden="true"></span><span>Movie</span> <em>Night</em></a>
        <nav class="nav-links" aria-label="Main">
            ${link("/", "Tonight")}
            ${link("/top250.html", "Top 250")}
            ${link("/collections.html", "Collections")}
            ${link("/about-us.html", "About")}
        </nav>
        <div class="nav-actions">
            <button class="nav-search" type="button" data-open-search aria-label="Search titles">
                ${icons.search}<span>Search</span><kbd>/</kbd>
            </button>
            <button class="nav-pick" type="button" data-pick aria-label="Pick a film for me" title="Pick for me">${icons.pick}<span>Pick for me</span></button>
            <button class="nav-icon" type="button" data-theme-toggle></button>
            ${account}
        </div>
    </div>`;
}

function footerHTML() {
    return `
    <div class="footer-inner">
        <div>
            <a class="brand" href="/"><span class="brand-dot" aria-hidden="true"></span><span>Movie</span> <em>Night</em></a>
            <p class="footer-note">Made by Ahmed Fouad. Film data from OMDb, life stories from Wikipedia.</p>
        </div>
        <nav class="footer-links" aria-label="Explore">
            <a href="/top250.html">Top 250</a>
            <a href="/collections.html">Collections</a>
            <a href="/list.html" data-needs-cloud hidden>Lists</a>
            <a href="/party.html" data-needs-cloud hidden>Watch party</a>
            <a href="/about-us.html">About</a>
        </nav>
        <nav class="footer-links" aria-label="Contact">
            <a href="https://discord.com/users/737957260638158878" target="_blank" rel="noopener">Discord</a>
            <button type="button" data-private-contact>Telegram</button>
            <button type="button" data-private-contact>Email</button>
            <button type="button" data-film-cursors hidden></button>
        </nav>
        <p class="footer-private" role="status" aria-live="polite"></p>
    </div>`;
}

function renderThemeButton(button) {
    const light = document.documentElement.classList.contains("light");
    button.innerHTML = light ? icons.moon : icons.sun;
    button.setAttribute("aria-label", light ? "Switch to dark theme" : "Switch to light theme");
}

function wireTheme(root) {
    const button = root.querySelector("[data-theme-toggle]");
    if (!button) return;
    renderThemeButton(button);
    button.addEventListener("click", () => {
        const html = document.documentElement;
        // Ease the brightness change instead of flashing.
        html.classList.add("theme-shifting");
        html.classList.toggle("light");
        localStorage.setItem("theme", html.classList.contains("light") ? "light" : "dark");
        renderThemeButton(button);
        setTimeout(() => html.classList.remove("theme-shifting"), 450);
    });
}

// Telegram and email stay private: clicking them keeps you on the page and points to Discord.
function wirePrivateContacts(root) {
    const note = root.querySelector(".footer-private");
    let timer;
    root.querySelectorAll("[data-private-contact]").forEach((button) => {
        button.addEventListener("click", () => {
            note.textContent = `${button.textContent} is private for now. Say hi on Discord instead.`;
            note.classList.add("is-shown");
            clearTimeout(timer);
            timer = setTimeout(() => note.classList.remove("is-shown"), 3200);
        });
    });
}

// Over a poster the mouse becomes something from that film. Only loaded where there is a mouse.
async function wireFilmCursors(footer) {
    if (!matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const { startFilmCursors, setFilmCursors, filmCursorsOn, filmCursorsSuit } = await import("./film-cursor.js");
    startFilmCursors();
    const button = footer?.querySelector("[data-film-cursors]");
    if (!button || !filmCursorsSuit()) return;
    const label = () => { button.textContent = `Film cursors: ${filmCursorsOn() ? "on" : "off"}`; };
    button.addEventListener("click", () => { setFilmCursors(!filmCursorsOn()); label(); });
    label();
    button.hidden = false;
}

export function mountChrome() {
    // Cloud sync (off until js/sync-config.js is filled in). Loaded separately so it can never stop the page.
    if (window.Auth?.currentUser()) import("../sync.js").then((m) => m.startSync()).catch(() => {});
    // Installable app + offline page. Skipped on browsers without service workers.
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    const nav = document.getElementById("site-nav");
    if (nav) {
        nav.classList.add("site-nav");
        nav.innerHTML = navHTML();
        wireTheme(nav);
        // Material appears only once content actually scrolls underneath it.
        const onScroll = () => nav.toggleAttribute("data-scrolled", scrollY > 8);
        addEventListener("scroll", onScroll, { passive: true });
        onScroll();
        mountSearch(nav.querySelector("[data-open-search]"));
        // Loaded on demand: most visits to a page don't need it.
        nav.querySelector("[data-pick]").addEventListener("click", () => import("./pick.js").then((m) => m.openPick()));
    }
    const footer = document.getElementById("site-footer");
    if (footer) {
        footer.classList.add("site-footer");
        footer.innerHTML = footerHTML();
        wirePrivateContacts(footer);
        showCloudLinks(footer);
    }
    wireFilmCursors(footer).catch(() => {});
}
