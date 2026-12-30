// "Add to a list" on a film's page: a small dialog with your lists, tick to add, untick to take out.
//
// Interface:
//   mountAddToList(button, title)   shows the button only when lists work for this visitor, and wires it
// Needs css/account.css.

import { escape } from "./cards.js";
import { cloudReady, sayWhy } from "../cloud.js";
import { cloudCall, syncState } from "../sync.js";

export async function mountAddToList(button, title) {
    if (!button || button.dataset.wired || !window.Auth?.currentUser()) return;
    button.dataset.wired = "1";
    if (!(await cloudReady()) || await syncState() !== "on") return;
    button.hidden = false;
    button.addEventListener("click", async () => {
        const dialog = document.createElement("dialog");
        dialog.className = "account-dialog";
        dialog.setAttribute("aria-label", "Add to a list");
        dialog.innerHTML = `<h2>Add to a list</h2><div class="pick-lists" aria-live="polite"><p>Fetching your lists…</p></div>
            <p class="account-error" role="alert"></p>
            <div class="account-buttons"><a class="btn btn-ghost" href="/list.html?new&films=${title.id}">New list</a><button class="btn btn-primary" type="button">Done</button></div>`;
        document.body.append(dialog);
        const box = dialog.querySelector(".pick-lists");
        const error = dialog.querySelector(".account-error");
        dialog.querySelector("button.btn-primary").addEventListener("click", () => dialog.close());
        dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });
        dialog.addEventListener("close", () => setTimeout(() => dialog.remove(), 250));
        dialog.showModal();
        let lists;
        try { lists = await cloudCall("mn_list_mine"); } catch (e) { box.innerHTML = ""; error.textContent = sayWhy(e); return; }
        box.innerHTML = lists.map((l, i) => `<label class="pick-list"><input type="checkbox" value="${i}" ${l.films.includes(title.id) ? "checked" : ""}><span>${escape(l.title)}</span></label>`).join("") || "<p>You don’t have a list yet. Start one with this film.</p>";
        box.addEventListener("change", async ({ target }) => {
            const list = lists[Number(target.value)];
            const films = target.checked ? [...list.films, title.id] : list.films.filter((id) => id !== title.id);
            error.textContent = "";
            const undo = (why) => { target.checked = !target.checked; error.textContent = why; };
            if (!films.length) return undo("A list needs at least one film. Delete it from its own page instead.");
            if (films.length > 100) return undo("That list is full: 100 films is the most.");
            target.disabled = true;
            try {
                await cloudCall("mn_list_save", { p_id: list.id, p_title: list.title, p_note: list.note, p_films: films });
                list.films = films;
            } catch (e) { undo(sayWhy(e)); }
            target.disabled = false;
        });
    });
}
