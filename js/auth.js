// Browser-only accounts and watch history (replaces the old PHP + SQLite backend).
// Everything is stored in this browser's localStorage, so it works on any static host.
(function () {
    const USERS_KEY = "cinemaHub.users";
    const HISTORY_KEY = "cinemaHub.history";
    const SESSION_KEY = "cinemaHub.session";

    function read(key, fallback) {
        try {
            const value = JSON.parse(localStorage.getItem(key));
            return value ?? fallback;
        } catch {
            return fallback;
        }
    }

    function write(key, value) {
        localStorage.setItem(key, JSON.stringify(value));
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
    };
})();
