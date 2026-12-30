// Search palette. Opens from the nav button, "/" or Ctrl/Cmd+K.
// Titles already in the catalog match instantly; OMDb results stream in underneath.
//
// Interface:
//   mountSearch(triggerButton)            the site's search: choosing a title opens its page
//   openFilmFinder({ label, onPick })     the same palette, but choosing calls onPick({ id, title, year, type, poster })

import { search, peekTitle, posterAt } from "../omdb.js";
import { allIds } from "../catalog.js";
import { escape, detailsUrl } from "./cards.js";

function rowHTML(hit, index) {
    const poster = posterAt(hit.poster, 120);
    return `
    <li role="option" id="hit-${index}" aria-selected="false">
        <span class="hit-thumb">${poster ? `<img src="${escape(poster)}" alt="" loading="lazy">` : ""}</span>
        <span class="hit-text">
            <span class="hit-title">${escape(hit.title)}</span>
            <span class="hit-sub">${escape([hit.year, hit.type === "series" ? "Series" : "Film"].filter(Boolean).join(" · "))}</span>
        </span>
    </li>`;
}

let uses = 0;
function createPalette({ label, placeholder, onPick }) {
    const listId = `palette-results-${++uses}`;
    const dialog = document.createElement("dialog");
    dialog.className = "palette";
    dialog.setAttribute("aria-label", label);
    dialog.innerHTML = `
        <div class="palette-field">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>
            <input type="search" placeholder="${placeholder}" autocomplete="off" spellcheck="false"
                   role="combobox" aria-expanded="true" aria-controls="${listId}" aria-autocomplete="list">
            <kbd>esc</kbd>
        </div>
        <ul class="palette-results" id="${listId}" role="listbox"></ul>
        <p class="palette-status" aria-live="polite"></p>`;
    document.body.append(dialog);

    const input = dialog.querySelector("input");
    const results = dialog.querySelector(".palette-results");
    const status = dialog.querySelector(".palette-status");
    let hits = [];
    let selected = -1;
    let controller = null;
    let timer = 0;

    function render() {
        results.innerHTML = hits.map(rowHTML).join("");
        select(hits.length ? 0 : -1);
    }

    function select(index) {
        selected = index;
        [...results.children].forEach((li, i) => li.setAttribute("aria-selected", String(i === index)));
        const active = results.children[index];
        input.setAttribute("aria-activedescendant", active ? active.id : "");
        active?.scrollIntoView({ block: "nearest" });
    }

    function localMatches(query) {
        const q = query.toLowerCase();
        return allIds()
            .map(peekTitle)
            .filter((t) => t && t.title.toLowerCase().includes(q))
            .slice(0, 5);
    }

    function update() {
        const query = input.value.trim();
        controller?.abort();
        clearTimeout(timer);
        if (query.length < 2) {
            hits = [];
            render();
            status.textContent = query ? "Keep typing…" : "Try “Dune”, “Fargo” or “Nolan”.";
            return;
        }
        hits = localMatches(query);
        render();
        status.textContent = "Searching…";
        // Short pause so we don't call OMDb on every keystroke.
        timer = setTimeout(async () => {
            controller = new AbortController();
            try {
                const remote = await search(query, { signal: controller.signal });
                const seen = new Set(hits.map((h) => h.id));
                hits = hits.concat(remote.filter((h) => !seen.has(h.id))).slice(0, 10);
                render();
                status.textContent = hits.length ? "" : `Nothing found for “${query}”.`;
            } catch (error) {
                if (error.name !== "AbortError") status.textContent = "Search is unavailable right now.";
            }
        }, 220);
    }

    function open({ instant = false } = {}) {
        if (dialog.open) return;
        // Opened from the keyboard: no animation, it's a tool you use often.
        dialog.toggleAttribute("data-instant", instant);
        dialog.showModal();
        input.select();
        update();
    }

    function go(index) {
        if (hits[index]) onPick(hits[index], dialog);
    }

    input.addEventListener("input", update);
    input.addEventListener("keydown", (event) => {
        if (event.key === "ArrowDown") { event.preventDefault(); select(Math.min(selected + 1, hits.length - 1)); }
        if (event.key === "ArrowUp") { event.preventDefault(); select(Math.max(selected - 1, 0)); }
        if (event.key === "Enter") { event.preventDefault(); go(selected); }
    });
    results.addEventListener("click", (event) => {
        const li = event.target.closest("li");
        if (li) go([...results.children].indexOf(li));
    });
    results.addEventListener("pointermove", (event) => {
        const li = event.target.closest("li");
        if (li) select([...results.children].indexOf(li));
    });
    // Click on the backdrop closes it.
    dialog.addEventListener("click", (event) => {
        if (event.target === dialog) dialog.close();
    });

    return { dialog, open };
}

export function mountSearch(trigger) {
    const { open } = createPalette({
        label: "Search titles", placeholder: "Search films and series",
        onPick: (hit) => { location.href = detailsUrl(hit.id); },
    });

    trigger?.addEventListener("click", () => open());
    addEventListener("keydown", (event) => {
        const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable;
        if ((event.key === "k" && (event.metaKey || event.ctrlKey)) || (event.key === "/" && !typing)) {
            event.preventDefault();
            open({ instant: true });
        }
    });
}

export function openFilmFinder({ label, onPick }) {
    const { dialog, open } = createPalette({
        label, placeholder: label,
        onPick: (hit) => { dialog.close(); onPick(hit); },
    });
    dialog.addEventListener("close", () => setTimeout(() => dialog.remove(), 200));
    open();
}
