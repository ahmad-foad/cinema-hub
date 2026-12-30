// "Your account" at the foot of the profile: recovery code, password, a copy of your data, and the way out.
//
// Interface:
//   mountAccount(section)   fills the section with what this account can do right now, and wires it

import { escape } from "./cards.js";
import { showCode } from "./recovery-code.js";
import { diaryTitles } from "../diary-titles.js";
import { getTitles } from "../omdb.js";
import { cloudReady, sayWhy } from "../cloud.js";
import { syncState, cloudCall, changePassword, deleteAccount } from "../sync.js";

const rowHTML = ({ id, title, text, action, kind = "ghost" }) => `
    <li class="account-row">
        <div><h3>${title}</h3><p id="account-${id}-text">${text}</p></div>
        <button class="btn btn-${kind}" type="button" data-account="${id}">${action}</button>
    </li>`;

const fieldHTML = ({ name, label, autocomplete }) => `
    <label class="account-field"><span>${label}</span><input type="password" name="${name}" autocomplete="${autocomplete}" required></label>`;

const CURRENT = { name: "current", label: "Your password", autocomplete: "current-password" };

// One small form in a dialog. onSubmit gets the fields; if it throws, the reason is shown and the form stays.
function ask({ title, text, fields, action, danger, onSubmit }) {
    const dialog = document.createElement("dialog");
    dialog.className = "account-dialog";
    dialog.setAttribute("aria-label", title);
    dialog.innerHTML = `
        <form>
            <h2>${title}</h2>
            ${text ? `<p>${text}</p>` : ""}
            <input type="text" name="username" autocomplete="username" value="${escape(Auth.currentUser().username)}" hidden>
            ${fields.map(fieldHTML).join("")}
            <p class="account-error" role="alert"></p>
            <div class="account-buttons">
                <button class="btn btn-ghost" type="button" data-cancel>Cancel</button>
                <button class="btn ${danger ? "btn-danger" : "btn-primary"}" type="submit">${action}</button>
            </div>
        </form>`;
    document.body.append(dialog);
    const form = dialog.querySelector("form");
    const error = dialog.querySelector(".account-error");
    const submit = dialog.querySelector("[type=submit]");
    dialog.querySelector("[data-cancel]").addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });
    dialog.addEventListener("close", () => setTimeout(() => dialog.remove(), 250));
    form.addEventListener("input", () => { error.textContent = ""; });
    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        submit.disabled = true;
        try {
            await onSubmit(Object.fromEntries(new FormData(form)), dialog);
        } catch (e) {
            error.textContent = sayWhy(e);
            submit.disabled = false;
            form.querySelector("[type=password]").focus();
        }
    });
    dialog.showModal();
    form.querySelector("[type=password]").focus();
}

async function downloadData(state) {
    const user = Auth.currentUser();
    const data = Auth.exportData();
    // Ids alone would mean nothing to a person, so add names. (A cap on the saved list: an imported one can be huge.)
    const names = Object.fromEntries([...await diaryTitles(Auth.getDiary()), ...await getTitles(data.watchlist.slice(0, 60))].map((t) => [t.id, t]));
    const named = (id) => { const t = names[id]; return { id, ...(t ? { title: t.title, year: t.year } : {}) }; };
    const lists = state === "on" && await cloudReady() ? await cloudCall("mn_list_mine").catch(() => []) : [];
    const file = {
        app: "Movie Night",
        madeOn: new Date().toISOString(),
        account: { username: user.username, firstName: user.firstName, lastName: user.lastName },
        diary: Object.entries(data.diary).map(([id, entry]) => ({ ...named(id), rating: entry.rating, note: entry.note, at: entry.at })),
        watchlist: data.watchlist.map(named),
        history: data.history,
        lists: lists || [],
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2)], { type: "application/json" }));
    Object.assign(document.createElement("a"), { href: url, download: `movie-night-${user.key.replace(/[^a-z0-9_-]/g, "-")}.json` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function mountAccount(section) {
    const state = await syncState();
    const ready = state === "on" && await cloudReady();
    // null means "couldn't find out": say nothing alarming.
    const hasCode = ready ? await cloudCall("mn_recovery_exists").catch(() => null) : null;
    const canManage = state !== "signed-out-of-cloud";

    section.innerHTML = `
        <h2 class="display history-title" id="account-title">Your account</h2>
        <ul class="account-rows">
            ${ready ? rowHTML({
                id: "code", title: "Recovery code", kind: hasCode === false ? "primary" : "ghost",
                text: hasCode === false ? "You don’t have one yet. If you forget your password, it’s the only way back in." : "The way back in if you forget your password. Making a new one replaces the old one.",
                action: hasCode === false ? "Get your code" : "Make a new one",
            }) : ""}
            ${canManage ? rowHTML({ id: "password", title: "Password", text: state === "on" ? "Changing it signs you out on your other devices." : "For this browser.", action: "Change password" }) : ""}
            <li class="account-row">
                <div><h3>Films from somewhere else</h3><p>Bring your ratings and watchlist from Letterboxd or IMDb.</p></div>
                <a class="btn btn-ghost" href="/import.html">Import</a>
            </li>
            ${rowHTML({ id: "download", title: "Your data", text: "Your diary, saved films, screenings and lists, in one file.", action: "Download" })}
            ${canManage && (state === "off" || ready) ? rowHTML({ id: "delete", title: "Delete account", text: "Removes your account and everything in it, for good.", action: "Delete account" }) : ""}
        </ul>
        <p class="account-done" role="status"></p>`;
    section.hidden = false;
    const done = (text) => { section.querySelector(".account-done").textContent = text; };

    const actions = {
        code: () => ask({
            title: "Recovery code", text: "Enter your password to see a new code.", fields: [CURRENT], action: "Show the code",
            async onSubmit({ current }, dialog) {
                const code = await cloudCall("mn_recovery_new", { p_password: current });
                showCode(dialog.querySelector("form"), { code, username: Auth.currentUser().username, onDone: () => dialog.close() });
                dialog.addEventListener("close", () => mountAccount(section), { once: true });
            },
        }),
        password: () => ask({
            title: "Change password", fields: [CURRENT, { name: "next", label: "New password, 8 characters or more", autocomplete: "new-password" }], action: "Change it",
            async onSubmit({ current, next }, dialog) {
                await changePassword(current, next);
                dialog.close();
                done("Your password is changed.");
            },
        }),
        download: () => downloadData(state),
        delete: () => ask({
            title: "Delete your account?", danger: true, fields: [CURRENT], action: "Delete for good",
            text: `Your diary, ratings, saved films, screenings and lists will be gone, and nobody can bring them back. Download your data first if you might want it.${state === "on" ? " Other browsers where you signed in keep their own copy until you clear them." : ""}`,
            async onSubmit({ current }) {
                await deleteAccount(current);
                location.href = "/";
            },
        }),
    };
    section.querySelectorAll("[data-account]").forEach((button) => button.addEventListener("click", () => actions[button.dataset.account]()));
}
