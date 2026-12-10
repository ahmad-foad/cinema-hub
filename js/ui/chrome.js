// Page chrome shared by every page: the glass nav bar, the footer, and the theme switch.
//
// Interface:
//   mountChrome()   renders into <header id="site-nav"> and <footer id="site-footer"> if present.

import { mountSearch } from "./search.js";

const icons = {
    search: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>`,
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
        <a class="brand" href="/" aria-label="Cinema Hub home"><span class="brand-dot" aria-hidden="true"></span>Cinema<em>Hub</em></a>
        <nav class="nav-links" aria-label="Main">
            ${link("/", "Tonight")}
            ${link("/about-us.html", "About")}
        </nav>
        <div class="nav-actions">
            <button class="nav-search" type="button" data-open-search aria-label="Search titles">
                ${icons.search}<span>Search</span><kbd>/</kbd>
            </button>
            <button class="nav-icon" type="button" data-theme-toggle></button>
            ${account}
        </div>
    </div>`;
}

function footerHTML() {
    return `
    <div class="footer-inner">
        <div>
            <a class="brand" href="/"><span class="brand-dot" aria-hidden="true"></span>Cinema<em>Hub</em></a>
            <p class="footer-note">Made by Ahmed Fouad, Shkar Salar and Ahmed Sherzad. Film data from OMDb.</p>
        </div>
        <nav class="footer-links" aria-label="Contact">
            <a href="https://discord.com/invite/@fcahmad" target="_blank" rel="noopener">Discord</a>
            <a href="https://t.me/ahmed_foad" target="_blank" rel="noopener">Telegram</a>
            <a href="mailto:youremail@example.com">Email</a>
        </nav>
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

export function mountChrome() {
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
    }
    const footer = document.getElementById("site-footer");
    if (footer) {
        footer.classList.add("site-footer");
        footer.innerHTML = footerHTML();
    }
}
