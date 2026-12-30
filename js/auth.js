// Browser-only accounts and watch history (replaces the old PHP + SQLite backend).
// Everything is stored in this browser's localStorage, so it works on any static host.
(function () {
    const USERS_KEY = "cinemaHub.users";
    const HISTORY_KEY = "cinemaHub.history";
    const WATCHLIST_KEY = "cinemaHub.watchlist";
    const SESSION_KEY = "cinemaHub.session";
    const DIARY_KEY = "cinemaHub.diary";

    function read(key, fallback) {
        try {
            const value = JSON.parse(localStorage.getItem(key));
            return value ?? fallback;
        } catch {
            return fallback;
        }
    }

    const DIRTY_KEY = "cinemaHub.syncDirty";
    let quiet = false; // true while cloud sync is writing, so its own writes don't count as your changes

    function write(key, value) {
        localStorage.setItem(key, JSON.stringify(value));
        if (key === USERS_KEY || quiet) return;
        // Remember there's a change the cloud hasn't got yet (even if sync hasn't started on this page),
        // and tell js/sync.js so it can send it.
        const session = sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY);
        if (session) {
            const dirty = read(DIRTY_KEY, {});
            dirty[session] = true;
            localStorage.setItem(DIRTY_KEY, JSON.stringify(dirty));
        }
        window.dispatchEvent(new Event("movienight:datachange"));
    }

    async function hashPassword(username, password) {
        const bytes = new TextEncoder().encode(`cinema-hub:${username}:${password}`);
        const digest = await crypto.subtle.digest("SHA-256", bytes);
        return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
    }

    function normalize(username) {
        return String(username).trim().toLowerCase();
    }

    window.Auth = {
        async register({ firstName, lastName, username, password }) {
            const key = normalize(username);
            const users = read(USERS_KEY, {});
            if (users[key]) {
                throw new Error("Username already exists. Please choose a different username.");
            }
            users[key] = {
                username: username.trim(),
                firstName: firstName.trim(),
                lastName: lastName.trim(),
                password: await hashPassword(key, password),
            };
            write(USERS_KEY, users);
        },

        async login(username, password, remember) {
            const key = normalize(username);
            const user = read(USERS_KEY, {})[key];
            if (!user || user.password !== (await hashPassword(key, password))) {
                return false;
            }
            // "Remember me" keeps you signed in after the browser closes; otherwise only for this tab session.
            (remember ? localStorage : sessionStorage).setItem(SESSION_KEY, key);
            return true;
        },

        logout() {
            localStorage.removeItem(SESSION_KEY);
            sessionStorage.removeItem(SESSION_KEY);
        },

        currentUser() {
            const key = sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY);
            if (!key) return null;
            const user = read(USERS_KEY, {})[key];
            return user ? { ...user, password: undefined, key } : null;
        },

        addHistory(type, id) {
            const user = this.currentUser();
            if (!user || !type || !id) return;
            const history = read(HISTORY_KEY, {});
            (history[user.key] ||= []).push({ type, id: String(id), watchedAt: new Date().toISOString() });
            write(HISTORY_KEY, history);
        },

        getHistory() {
            const user = this.currentUser();
            if (!user) return [];
            return read(HISTORY_KEY, {})[user.key] || [];
        },

        // Watchlist: imdbIDs, most recently saved first.
        getWatchlist() {
            const user = this.currentUser();
            return user ? read(WATCHLIST_KEY, {})[user.key] || [] : [];
        },

        isSaved(id) {
            return this.getWatchlist().includes(String(id));
        },

        // Returns true if now saved, false if removed, null when nobody is signed in.
        toggleWatchlist(id) {
            const user = this.currentUser();
            if (!user || !id) return null;
            const all = read(WATCHLIST_KEY, {});
            const list = (all[user.key] || []).filter((x) => x !== String(id));
            const saved = list.length === (all[user.key] || []).length;
            all[user.key] = saved ? [String(id), ...list] : list;
            write(WATCHLIST_KEY, all);
            return saved;
        },

        // ----- Used by cloud sync (js/sync.js) -----

        // Everything personal for the signed-in user, as one object.
        exportData() {
            const user = this.currentUser();
            if (!user) return null;
            return {
                watchlist: read(WATCHLIST_KEY, {})[user.key] || [],
                diary: read(DIARY_KEY, {})[user.key] || {},
                history: (read(HISTORY_KEY, {})[user.key] || []).slice(-500),
            };
        },

        // Replace the signed-in user's lists with these.
        importData(data) {
            const user = this.currentUser();
            if (!user || !data) return;
            quiet = true;
            try {
            for (const [key, value, empty] of [
                [WATCHLIST_KEY, data.watchlist, []],
                [DIARY_KEY, data.diary, {}],
                [HISTORY_KEY, data.history, []],
            ]) {
                const all = read(key, {});
                all[user.key] = value ?? empty;
                write(key, all);
            }
            } finally {
                quiet = false;
            }
        },

        // Signing in on a new device: create (or refresh) this account here, then start a session.
        // `cloud` marks an account the cloud knows, so an old password can't open it here once it's changed there.
        async adoptUser({ username, firstName, lastName, cloud }, password, remember) {
            const key = normalize(username);
            const users = read(USERS_KEY, {});
            users[key] = {
                username: String(username).trim(),
                firstName: String(firstName || users[key]?.firstName || "").trim(),
                lastName: String(lastName || users[key]?.lastName || "").trim(),
                password: await hashPassword(key, password),
                ...(cloud || users[key]?.cloud ? { cloud: true } : {}),
            };
            write(USERS_KEY, users);
            localStorage.removeItem(SESSION_KEY);
            sessionStorage.removeItem(SESSION_KEY);
            (remember ? localStorage : sessionStorage).setItem(SESSION_KEY, key);
        },

        hasLocalUser(username) {
            return Boolean(read(USERS_KEY, {})[normalize(username)]);
        },

        isCloudUser(username) {
            return Boolean(read(USERS_KEY, {})[normalize(username)]?.cloud);
        },

        markCloudUser(username) {
            const users = read(USERS_KEY, {});
            const user = users[normalize(username)];
            if (!user || user.cloud) return;
            user.cloud = true;
            write(USERS_KEY, users);
        },

        // Is this the signed-in user's password, as far as this browser knows?
        async checkPassword(password) {
            const user = this.currentUser();
            return Boolean(user) && read(USERS_KEY, {})[user.key].password === (await hashPassword(user.key, password));
        },

        // "Remember me" was ticked.
        isRemembered() {
            return !sessionStorage.getItem(SESSION_KEY) && Boolean(localStorage.getItem(SESSION_KEY));
        },

        // Deletes the signed-in user and everything of theirs from this browser.
        removeUser() {
            const user = this.currentUser();
            if (!user) return;
            quiet = true;
            try {
                for (const key of [USERS_KEY, WATCHLIST_KEY, DIARY_KEY, HISTORY_KEY, DIRTY_KEY]) {
                    const all = read(key, {});
                    delete all[user.key];
                    write(key, all);
                }
            } finally {
                quiet = false;
            }
            this.logout();
        },

        // Diary: titles you've seen, with 1-5 stars and an optional short note.
        getDiary() {
            const user = this.currentUser();
            const mine = user ? read(DIARY_KEY, {})[user.key] || {} : {};
            return Object.entries(mine)
                .map(([id, entry]) => ({ id, ...entry }))
                .sort((a, b) => new Date(b.at) - new Date(a.at));
        },

        getEntry(id) {
            const user = this.currentUser();
            return user ? read(DIARY_KEY, {})[user.key]?.[String(id)] || null : null;
        },

        // Returns the saved entry, or null when nobody is signed in.
        setEntry(id, { rating, note }) {
            const user = this.currentUser();
            const stars = Math.round(Number(rating));
            if (!user || !id || !(stars >= 1 && stars <= 5)) return null;
            const all = read(DIARY_KEY, {});
            const film = all[user.key]?.[String(id)]?.film; // what an import knew about it
            const entry = { rating: stars, note: String(note || "").trim().slice(0, 140), at: new Date().toISOString(), ...(film ? { film } : {}) };
            (all[user.key] ||= {})[String(id)] = entry;
            write(DIARY_KEY, all);
            return entry;
        },

        // From an import: only adds, never replaces what's already there. All or nothing; false when storage is full.
        importEntries({ diary = {}, watchlist = [] }) {
            const user = this.currentUser();
            if (!user) return false;
            const before = [localStorage.getItem(DIARY_KEY), localStorage.getItem(WATCHLIST_KEY)];
            try {
                const diaries = read(DIARY_KEY, {});
                diaries[user.key] = { ...diary, ...(diaries[user.key] || {}) };
                write(DIARY_KEY, diaries);
                const lists = read(WATCHLIST_KEY, {});
                lists[user.key] = [...new Set([...(lists[user.key] || []), ...watchlist])];
                write(WATCHLIST_KEY, lists);
                return true;
            } catch {
                [DIARY_KEY, WATCHLIST_KEY].forEach((key, i) => (before[i] === null ? localStorage.removeItem(key) : localStorage.setItem(key, before[i])));
                return false;
            }
        },

        removeEntry(id) {
            const user = this.currentUser();
            if (!user) return;
            const all = read(DIARY_KEY, {});
            if (all[user.key]) delete all[user.key][String(id)];
            write(DIARY_KEY, all);
        },
    };
})();
