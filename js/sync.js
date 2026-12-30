// Cloud sync: keeps your watchlist, diary and history the same on every device, through Supabase.
//
// Interface:
//   syncEnabled                          -> true once js/sync-config.js is filled in
//   cloudRegister(form)                  -> Promise<void>, throws Error(message) like Auth.register
//   cloudLogin(username, password, remember) -> Promise<boolean>, like Auth.login
//   cloudLogout()                        -> Promise<void>
//   startSync()                          -> pulls the latest lists, then pushes every change (call once per page)
//   syncState()                          -> Promise<"off" | "on" | "signed-out-of-cloud">
//   cloudCall(name, args)                -> Promise<result>, a database function run as the signed-in user; throws CloudError
//   changePassword(current, next)        -> Promise<void>, also signs out your other devices; throws CloudError
//   resetPassword(username, code, next)  -> Promise<boolean>, false when the username and recovery code don't match
//   deleteAccount(password)              -> Promise<void>, the account and all its data, here and in the cloud
//
// cloudRegister resolves to the new account's recovery code, or null where there isn't one.
//
// When sync is off, each of these just calls the old browser-only Auth, so nothing changes.
// The browser copy stays the working copy: pages read it instantly, and this module keeps it in step with the cloud.

import { SUPABASE_URL, SUPABASE_KEY } from "./sync-config.js";
import { cloudReady, rpc, CloudError } from "./cloud.js";

const TABLE = "movie_night_data";
// Accounts use usernames, Supabase wants an email: each username gets a stand-in address that never receives mail.
const EMAIL_DOMAIN = "users.movie-night.example.com";
const DIRTY_KEY = "cinemaHub.syncDirty";
const SDK = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

// Refuse a secret key: it would give every visitor full access to the database.
function isSecretKey(key) {
    if (key.startsWith("sb_secret_")) return true;
    try {
        return JSON.parse(atob(key.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).role === "service_role";
    } catch {
        return false;
    }
}

const secret = Boolean(SUPABASE_KEY) && isSecretKey(SUPABASE_KEY);
if (secret) console.error("Movie Night: js/sync-config.js has a secret key. Use the anon / publishable key. Sync stays off.");
export const syncEnabled = Boolean(SUPABASE_URL && SUPABASE_KEY) && !secret;

let clientPromise;
function client() {
    clientPromise ||= import(SDK).then(({ createClient }) =>
        createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { storageKey: "cinemaHub.cloud", persistSession: true, autoRefreshToken: true } }));
    return clientPromise;
}

function emailFor(username) {
    const name = String(username).trim().toLowerCase();
    const safe = [...name].map((c) => (/[a-z0-9._-]/.test(c) ? c : `x${c.codePointAt(0).toString(16)}`)).join("");
    return `${safe}@${EMAIL_DOMAIN}`;
}

function sameUser(session) {
    const local = Auth.currentUser();
    const cloud = session?.user?.user_metadata?.username;
    return Boolean(local && cloud && cloud.trim().toLowerCase() === local.key);
}

/* ----- Dirty flag: changes made here that the cloud hasn't got yet ----- */

function readDirty() {
    try { return JSON.parse(localStorage.getItem(DIRTY_KEY)) || {}; } catch { return {}; }
}
function setDirty(value) {
    const user = Auth.currentUser();
    if (!user) return;
    const all = readDirty();
    if (value) all[user.key] = true;
    else delete all[user.key];
    localStorage.setItem(DIRTY_KEY, JSON.stringify(all));
}
function isDirty() {
    const user = Auth.currentUser();
    return Boolean(user && readDirty()[user.key]);
}

/* ----- Pull and push ----- */

// Auth.importData writes quietly, so the download itself never counts as a local change.
function apply(data) {
    Auth.importData(data);
}

// Both sides changed (say, saved offline): keep everything from both.
function merge(local, remote) {
    const diary = { ...(remote.diary || {}) };
    for (const [id, entry] of Object.entries(local.diary || {})) {
        if (!diary[id] || new Date(entry.at) > new Date(diary[id].at)) diary[id] = entry;
    }
    const seen = new Set();
    const history = [...(remote.history || []), ...(local.history || [])]
        .filter((e) => { const k = `${e.id}|${e.watchedAt}`; return seen.has(k) ? false : seen.add(k); })
        .sort((a, b) => new Date(a.watchedAt) - new Date(b.watchedAt))
        .slice(-500);
    return {
        watchlist: [...new Set([...(local.watchlist || []), ...(remote.watchlist || [])])],
        diary,
        history,
    };
}

async function push(sb, userId) {
    const data = Auth.exportData();
    if (!data) return false;
    const { error } = await sb.from(TABLE).upsert({ user_id: userId, data, updated_at: new Date().toISOString() });
    if (!error) setDirty(false);
    return !error;
}

async function pull(sb, userId) {
    const { data: row, error } = await sb.from(TABLE).select("data").eq("user_id", userId).maybeSingle();
    if (error) return;
    if (!row) return push(sb, userId); // First time: the cloud starts from this device.
    if (isDirty()) {
        apply(merge(Auth.exportData(), row.data || {}));
        await push(sb, userId);
    } else {
        apply(row.data || {});
    }
}

/* ----- Accounts ----- */

export async function cloudRegister(form) {
    if (!syncEnabled) { await Auth.register(form); return null; }
    if (Auth.hasLocalUser(form.username)) throw new Error("Username already exists. Please choose a different username.");
    let sb;
    try { sb = await client(); } catch { throw new Error("Couldn’t reach the server. Check your connection and try again."); }
    const { data, error } = await sb.auth.signUp({
        email: emailFor(form.username),
        password: form.password,
        options: { data: { username: form.username.trim(), firstName: form.firstName.trim(), lastName: form.lastName.trim() } },
    });
    if (error) {
        if (/already|registered|exists/i.test(error.message)) throw new Error("Username already exists. Please choose a different username.");
        if (/password/i.test(error.message)) throw new Error(error.message);
        throw new Error("Couldn’t create the account right now. Please try again.");
    }
    // The account exists now, so a hiccup here must not look like a failed sign-up. The profile offers a code later.
    let code = null;
    if (data.session && await cloudReady()) {
        code = (await sb.rpc("mn_recovery_new", { p_password: form.password }).then((r) => r.data, () => null)) || null;
    }
    await sb.auth.signOut({ scope: "local" });
    await Auth.register(form);
    Auth.markCloudUser(form.username);
    return code;
}

export async function cloudLogin(username, password, remember) {
    if (!syncEnabled) return Auth.login(username, password, remember);
    let sb;
    try { sb = await client(); } catch { return Auth.login(username, password, remember); } // Offline: this device only.

    const email = emailFor(username);
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (!error && data.user) {
        const meta = data.user.user_metadata || {};
        await Auth.adoptUser({ username: meta.username || username, firstName: meta.firstName, lastName: meta.lastName, cloud: true }, password, remember);
        await pull(sb, data.user.id);
        return true;
    }
    if (error && !/invalid|credentials|not confirmed/i.test(error.message)) {
        return Auth.login(username, password, remember); // Server trouble: still let them in here.
    }

    // The cloud knows this account and says no: the password was changed, or the account was deleted, elsewhere.
    if (Auth.isCloudUser(username)) return false;

    // Not in the cloud yet: an account made on this device before sync existed. Move it up.
    if (!(await Auth.login(username, password, remember))) return false;
    const user = Auth.currentUser();
    const up = await sb.auth.signUp({
        email,
        password,
        options: { data: { username: user.username, firstName: user.firstName, lastName: user.lastName } },
    });
    if (!up.error && up.data.session) {
        Auth.markCloudUser(username);
        await push(sb, up.data.user.id);
    }
    return true;
}

export async function cloudLogout() {
    if (!syncEnabled) return;
    try { await (await client()).auth.signOut({ scope: "local" }); } catch { /* already signed out */ }
}

export async function syncState() {
    if (!syncEnabled) return "off";
    if (!Auth.currentUser()) return "off";
    try {
        const { data } = await (await client()).auth.getSession();
        return sameUser(data.session) ? "on" : "signed-out-of-cloud";
    } catch {
        return "signed-out-of-cloud";
    }
}

/* ----- Looking after your account ----- */

export async function cloudCall(name, args = {}) {
    let sb;
    try { sb = await client(); } catch { throw new CloudError("offline"); }
    const { data: { session } } = await sb.auth.getSession();
    if (!sameUser(session)) throw new CloudError("sign_in");
    const { data, error } = await sb.rpc(name, args);
    if (error) throw new CloudError(/fetch/i.test(error.message) ? "offline" : error.message);
    return data;
}

const profileOf = ({ username, firstName, lastName }) => ({ username, firstName, lastName });

export async function changePassword(current, next) {
    if (next.length < 8) throw new CloudError("weak_password");
    const user = Auth.currentUser();
    if (!user) throw new CloudError("sign_in");
    const state = await syncState();
    if (state === "signed-out-of-cloud") throw new CloudError("sign_in");
    if (state === "on") {
        const sb = await client();
        const check = await sb.auth.signInWithPassword({ email: emailFor(user.username), password: current });
        if (check.error) throw new CloudError(/invalid|credentials/i.test(check.error.message) ? "wrong_password" : "failed");
        const { error } = await sb.auth.updateUser({ password: next });
        if (error) throw new CloudError(/different|same/i.test(error.message) ? "same_password" : /password/i.test(error.message) ? "weak_password" : "failed");
        await sb.auth.signOut({ scope: "others" }).catch(() => {});
    } else if (!(await Auth.checkPassword(current))) {
        throw new CloudError("wrong_password");
    }
    await Auth.adoptUser(profileOf(user), next, Auth.isRemembered());
}

export async function resetPassword(username, code, next) {
    if (next.length < 8) throw new CloudError("weak_password");
    return rpc("mn_recovery_reset", { p_email: emailFor(username), p_code: code, p_password: next });
}

export async function deleteAccount(password) {
    const state = await syncState();
    if (state === "signed-out-of-cloud") throw new CloudError("sign_in");
    if (state === "on") {
        await cloudCall("mn_account_delete", { p_password: password });
        await cloudLogout();
    } else if (!(await Auth.checkPassword(password))) {
        throw new CloudError("wrong_password");
    }
    Auth.removeUser();
}

/* ----- Keep in step while you browse ----- */

let started = false;

export async function startSync() {
    if (!syncEnabled || started || !Auth.currentUser()) return;
    started = true;

    // Listen first, so a click made while we're still connecting is sent once we're connected.
    let sb = null;
    let userId = null;
    let timer;
    // (auth.js has already marked the change as unsent; this just sends it soon.)
    window.addEventListener("movienight:datachange", () => {
        clearTimeout(timer);
        timer = setTimeout(() => { if (userId) push(sb, userId); }, 1200);
    });

    try { sb = await client(); } catch { return; }
    const { data } = await sb.auth.getSession();
    if (!sameUser(data.session)) return;
    userId = data.session.user.id;
    Auth.markCloudUser(Auth.currentUser().username);

    await pull(sb, userId);

    // Coming back to the tab: pick up what you did on your other devices.
    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible" && !isDirty()) pull(sb, userId);
    });
    // Leaving with an unsent change: send it now.
    window.addEventListener("pagehide", () => { if (isDirty()) push(sb, userId); });
}
