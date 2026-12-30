// The shared, no-account-needed side of the database (supabase/upgrade-2.sql): votes and public lists.
//
// Interface:
//   cloudReady()        -> Promise<boolean>  true once upgrade-2.sql has been run; asks at most once per visit
//   showCloudLinks(root) -> unhides every [data-needs-cloud] in root once the database is ready for it
//   rpc(name, args)     -> Promise<result>   throws CloudError with .code, e.g. "party_closed" or "offline"
//   sayWhy(error)       -> string            that error in words for the visitor
//   myId()              -> string            a random id for this browser, so one person has one vote
//
// Plain fetch on purpose: a guest who only wants to vote shouldn't download the whole Supabase library.
// Things that need an account go through js/sync.js instead.

import { SUPABASE_URL, SUPABASE_KEY } from "./sync-config.js";

const WORDS = {
    offline: "Couldn’t reach the server. Check your connection and try again.",
    party_closed: "Voting has closed.",
    party_full: "This vote is full: 50 people have voted.",
    no_party: "This vote has expired.",
    no_votes: "Nobody has voted yet.",
    not_host: "Only the person who started the vote can reveal the winner.",
    name_needed: "Add your name first.",
    bad_films: "Something’s wrong with those films. Choose them again.",
    too_busy: "Too many votes are being started right now. Try again in a little while.",
    too_many_lists: "You have 30 lists, which is the most there’s room for.",
    no_list: "This list doesn’t exist any more.",
    sign_in: "Sign in again to do that.",
    wrong_password: "That isn’t your password.",
    weak_password: "Use at least 8 characters.",
    same_password: "That’s already your password. Choose a new one.",
};

export class CloudError extends Error {
    constructor(code) { super(code); this.code = code; }
}

export const sayWhy = (error) => WORDS[error?.code] || WORDS[error?.message] || "That didn’t work. Please try again.";

export async function rpc(name, args = {}) {
    let response;
    try {
        response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
            method: "POST",
            headers: { apikey: SUPABASE_KEY, "content-type": "application/json" },
            body: JSON.stringify(args),
        });
    } catch {
        throw new CloudError("offline");
    }
    const body = await response.json().catch(() => null);
    if (!response.ok) throw new CloudError(body?.message || "failed");
    return body;
}

const READY = "cinemaHub.cloudReady";
let asking;
export function cloudReady() {
    if (!SUPABASE_URL || !SUPABASE_KEY) return Promise.resolve(false);
    try { if (localStorage.getItem(READY) === "2") return Promise.resolve(true); } catch { /* private mode */ }
    return (asking ||= rpc("mn_version").then((version) => {
        const ready = version >= 2;
        try { if (ready) localStorage.setItem(READY, "2"); } catch { /* ask again next time */ }
        return ready;
    }).catch(() => false));
}

export async function showCloudLinks(root) {
    if (await cloudReady()) root.querySelectorAll("[data-needs-cloud]").forEach((el) => { el.hidden = false; });
}

export function myId() {
    const KEY = "cinemaHub.voter";
    let id = null;
    try { id = localStorage.getItem(KEY); } catch { /* private mode */ }
    if (!id) {
        id = crypto.randomUUID();
        try { localStorage.setItem(KEY, id); } catch { /* this visit only */ }
    }
    return id;
}
