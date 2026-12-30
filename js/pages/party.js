// Watch party: choose a few films, send one link, everyone votes, then the light comes up on the winner.
//   /party.html                 start one   (?films=tt…,tt… fills it in)
//   /party.html?v=<id>          vote, wait together, see the result
//
// Kept in this browser: "cinemaHub.parties" { id: hostKey } for votes you started, and the name you voted with.

import { mountChrome } from "../ui/chrome.js";
import { escape, detailsUrl } from "../ui/cards.js";
import { filmsFor } from "../ui/collection-card.js";
import { openFilmFinder } from "../ui/search.js";
import { wireShareButton } from "../ui/share.js";
import { posterAt } from "../omdb.js";
import { paletteOf, setAmbient } from "../ambient.js";
import { loadTop } from "../top-list.js";
import { matches } from "../picker.js";
import { cloudReady, rpc, sayWhy, myId } from "../cloud.js";

mountChrome();

const main = document.getElementById("party");
const params = new URLSearchParams(location.search);
const MIN = 2;
const MAX = 5;
const POLL = 4000;

const icon = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
const icons = {
    plus: icon("M12 5v14M5 12h14"),
    close: icon("M6 6l12 12M18 6 6 18"),
    check: icon("M5 12.5l4.5 4.5L19 7.5"),
    share: icon("M12 15V3.5M7.5 8 12 3.5 16.5 8M5 13v5.5A2 2 0 0 0 7 20.5h10a2 2 0 0 0 2-2V13"),
};

const store = {
    get(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } },
    set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* this visit only */ } },
};
const hostKeys = () => store.get("cinemaHub.parties", {});
const myName = () => store.get("cinemaHub.voterName", "") || window.Auth?.currentUser()?.firstName || "";

const posterHTML = (film, width = 400) => (film?.poster
    ? `<img src="${escape(posterAt(film.poster, width))}" alt="" draggable="false">`
    : `<b>${escape(film?.title || "Film")}</b>`);

const headHTML = (eyebrow, title, lede) => `
    <header class="party-head">
        <p class="eyebrow">${eyebrow}</p>
        <h1 class="display party-title">${title}</h1>
        ${lede ? `<p class="party-lede">${lede}</p>` : ""}
    </header>`;

function showMessage(title, text) {
    main.innerHTML = `${headHTML("Watch party", title, text)}<p><a class="btn btn-primary" href="/party.html">Start a new vote</a></p>`;
}

/* ----- Starting one -------------------------------------------------------- */

async function showStart() {
    const wanted = (params.get("films") || "").split(",").filter((id) => /^tt\d+$/.test(id));
    let films = Object.values(await filmsFor([...new Set(wanted)].slice(0, MAX)));

    main.innerHTML = `
        ${headHTML("Watch party", "Let the room <em>decide</em>", "Choose a few films and send one link. Everyone votes on their own phone, no account needed. Nobody sees the count until you reveal the winner.")}
        <form class="party-start" id="party-start">
            <ol class="party-slots" id="party-slots" aria-label="Films to vote on"></ol>
            <button class="btn btn-ghost" type="button" id="party-fill">Choose some for me</button>
            <div class="party-send">
                <label class="party-field"><span>Your name</span><input type="text" id="party-name" maxlength="24" autocomplete="given-name" value="${escape(myName())}" required></label>
                <button class="btn btn-primary" type="submit" id="party-create">Get the link</button>
            </div>
            <p class="party-error" id="party-error" role="alert"></p>
        </form>`;

    const $ = (id) => document.getElementById(id);
    const error = $("party-error");

    function paint(added) {
        const empties = Math.max(films.length < 3 ? 3 - films.length : films.length < MAX ? 1 : 0, 0);
        $("party-slots").innerHTML = films.map((film) => `
            <li class="party-slot${film.id === added ? " is-new" : ""}">
                <span class="party-poster">${posterHTML(film)}
                    <button type="button" class="party-remove" data-remove="${film.id}" aria-label="Remove ${escape(film.title)}">${icons.close}</button>
                </span>
                <span class="party-name">${escape(film.title)}</span>
            </li>`).join("") + `
            <li class="party-slot"><button type="button" class="party-poster party-add" data-add>${icons.plus}<span>Add a film</span></button></li>`.repeat(empties);
        $("party-fill").hidden = films.length >= 3;
    }
    paint();

    async function add(ids) {
        const found = await filmsFor(ids.filter((id) => !films.some((f) => f.id === id)));
        films = [...films, ...Object.values(found)].slice(0, MAX);
        error.textContent = "";
        paint(ids.at(-1));
    }

    main.addEventListener("click", (event) => {
        const remove = event.target.closest("[data-remove]");
        if (remove) { films = films.filter((f) => f.id !== remove.dataset.remove); return paint(); }
        if (event.target.closest("[data-add]")) openFilmFinder({ label: "Add a film to the vote", onPick: (hit) => add([hit.id]) });
    });

    // What "Pick for me" would offer friends, starting with up to two you saved.
    $("party-fill").addEventListener("click", async () => {
        const seen = new Set((window.Auth?.getDiary() || []).map((e) => e.id));
        const saved = (window.Auth?.getWatchlist() || []).sort(() => Math.random() - 0.5);
        const top = (await loadTop()).map((f) => ({ ...f, type: "movie", ratings: { imdb: f.rating }, topRank: f.rank }));
        const pool = matches(top, { company: "friends", time: "long", mood: "any" }, { seen, saved: new Set(), recent: [], taste: null, onlySaved: false })
            .filter((f) => !seen.has(f.id) && parseInt(f.runtime, 10) <= 140)
            .sort(() => Math.random() - 0.5).map((f) => f.id);
        add([...new Set([...saved.slice(0, 2), ...pool])].filter((id) => !films.some((f) => f.id === id)).slice(0, 3 - films.length));
    });

    $("party-start").addEventListener("submit", async (event) => {
        event.preventDefault();
        if (films.length < MIN) { error.textContent = "Add at least two films."; return; }
        const button = $("party-create");
        const name = $("party-name").value.trim();
        button.disabled = true;
        try {
            const { id, key } = await rpc("mn_party_create", { p_films: films.map((f) => f.id), p_host: name });
            store.set("cinemaHub.parties", { ...hostKeys(), [id]: key });
            store.set("cinemaHub.voterName", name);
            location.href = `/party.html?v=${id}`;
        } catch (e) {
            error.textContent = sayWhy(e);
            button.disabled = false;
        }
    });
}

/* ----- Voting --------------------------------------------------------------- */

async function showParty(id) {
    const me = myId();
    const key = hostKeys()[id];
    let party = await rpc("mn_party_get", { p_id: id, p_voter: me });
    if (!party) return showMessage("This vote has <em>gone</em>", "Votes are kept for 30 days. Start a new one: it takes a minute.");
    const films = await filmsFor(party.films);
    const link = `${location.origin}/party.html?v=${id}`;
    if (party.closed) return showResult(party, films, { arrive: false });

    main.innerHTML = `
        ${headHTML(key ? "Your vote is ready" : `${escape(party.host)} is asking`, "What are we <em>watching?</em>", key ? "Send the link to everyone, then vote yourself." : "Tap the one you want. Nobody sees who voted for what until the reveal.")}
        ${key ? `<div class="party-link"><input type="text" readonly value="${escape(link)}" aria-label="Link to this vote"><button class="btn btn-primary" type="button" id="party-share">${icons.share}<span>Share link</span></button></div>` : ""}
        <form id="party-vote">
            <fieldset class="party-choices" data-count="${party.films.length}">
                <legend class="sr-only">Choose one film</legend>
                ${party.films.map((film, i) => `
                <div class="party-choice" style="--i:${i}">
                    <label>
                        <input type="radio" name="film" value="${film}" ${party.mine === film ? "checked" : ""} required>
                        <span class="party-poster">${posterHTML(films[film])}<span class="party-tick">${icons.check}</span></span>
                        <span class="party-name">${escape(films[film]?.title || "Film")}</span>
                        <span class="party-facts">${escape([parseInt(films[film]?.year, 10) || "", films[film]?.runtime].filter(Boolean).join(" · "))}</span>
                    </label>
                    <a href="${detailsUrl(film)}" target="_blank" rel="noopener">About it<span class="sr-only"> (${escape(films[film]?.title || "film")}, opens a new tab)</span></a>
                </div>`).join("")}
            </fieldset>
            <div class="party-send">
                <label class="party-field"><span>Your name</span><input type="text" id="party-name" maxlength="24" autocomplete="given-name" value="${escape(myName())}" required></label>
                <button class="btn btn-primary" type="submit" id="party-cast">Vote</button>
            </div>
            <p class="party-error" id="party-error" role="alert"></p>
        </form>
        <section class="party-room" aria-live="polite">
            <p id="party-count"></p>
            <ul class="party-voters" id="party-voters"></ul>
            ${key ? `<button class="btn btn-ghost" type="button" id="party-reveal">Reveal the winner</button>` : ""}
        </section>`;

    const $ = (name) => document.getElementById(name);
    const error = $("party-error");
    let shown = 0;
    let done = false;

    function paint() {
        const n = party.voters.length;
        $("party-count").textContent = n ? `${n} ${n === 1 ? "vote" : "votes"} in.${party.mine && !key ? ` Waiting for ${party.host} to reveal the winner.` : ""}` : "No votes yet.";
        // Only names that just arrived animate.
        $("party-voters").innerHTML = party.voters.map((name, i) => `<li class="${i >= shown ? "is-new" : ""}">${icons.check}${escape(name)}</li>`).join("");
        shown = n;
        const chosen = main.querySelector('input[name="film"]:checked')?.value;
        const cast = $("party-cast");
        cast.textContent = !party.mine ? "Vote" : chosen === party.mine ? "Vote is in" : "Change my vote";
        cast.disabled = Boolean(party.mine) && chosen === party.mine;
        if ($("party-reveal")) $("party-reveal").disabled = !n;
    }
    paint();

    function finish(result) {
        if (done) return;
        done = true;
        clearInterval(timer);
        showResult(result, films, { arrive: true });
    }

    async function refresh() {
        if (document.hidden || done) return;
        const next = await rpc("mn_party_get", { p_id: id, p_voter: me }).catch(() => null);
        if (!next || done) return;
        party = next;
        if (party.closed) finish(party);
        else paint();
    }
    const timer = setInterval(refresh, POLL);
    document.addEventListener("visibilitychange", refresh);

    if (key) {
        wireShareButton($("party-share"), () => ({ title: "What are we watching?", text: "Vote for tonight’s film", url: link }));
        main.querySelector(".party-link input").addEventListener("focus", (event) => event.target.select());
        $("party-reveal").addEventListener("click", async (event) => {
            event.target.disabled = true;
            try { finish(await rpc("mn_party_close", { p_id: id, p_key: key, p_voter: me })); } catch (e) { error.textContent = sayWhy(e); event.target.disabled = false; }
        });
    }
    main.querySelector(".party-choices").addEventListener("change", paint);
    $("party-vote").addEventListener("submit", async (event) => {
        event.preventDefault();
        const film = main.querySelector('input[name="film"]:checked')?.value;
        const name = $("party-name").value.trim();
        error.textContent = "";
        $("party-cast").disabled = true;
        try {
            party = await rpc("mn_party_vote", { p_id: id, p_voter: me, p_name: name, p_film: film });
            store.set("cinemaHub.voterName", name);
            paint();
        } catch (e) {
            $("party-cast").disabled = false;
            if (e.code === "party_closed") return refresh();
            error.textContent = sayWhy(e);
        }
    });
}

/* ----- The reveal ------------------------------------------------------------ */

function showResult(party, films, { arrive }) {
    const winner = films[party.winner];
    if (!winner) return showMessage("Nobody <em>voted</em>", "The vote closed before anyone chose. Try again?");
    const rows = party.films
        .map((id) => ({ id, film: films[id], names: party.votes.filter((v) => v.film === id).map((v) => v.name) }))
        .sort((a, b) => (b.id === party.winner) - (a.id === party.winner) || b.names.length - a.names.length);
    const minutes = parseInt(winner.runtime, 10);
    const until = minutes ? new Date(Date.now() + minutes * 60000).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "";

    main.innerHTML = `
        <section class="party-result${arrive ? "" : " is-lit"}">
            <div class="party-winner"><span class="party-poster">${posterHTML(winner, 600)}</span></div>
            <div class="party-verdict">
                <p class="eyebrow">Tonight, you’re watching</p>
                <h1 class="display party-title" tabindex="-1">${escape(winner.title)}</h1>
                <p class="party-lede">${party.tied ? "It was a tie, so a coin decided." : `${rows[0].names.length} of ${party.votes.length} ${party.votes.length === 1 ? "vote" : "votes"}.`}${until ? ` Start now, finish by <b>${until}</b>.` : ""}</p>
                <p class="party-actions"><a class="btn btn-primary" href="${detailsUrl(winner.id)}">Trailer &amp; details</a><a class="btn btn-ghost" href="/party.html">New vote</a></p>
                <ul class="party-tally">${rows.map(({ film, names, id }) => `
                    <li class="${id === party.winner ? "is-winner" : ""}">
                        <span class="party-tally-title">${escape(film?.title || "Film")}</span><span class="party-tally-count">${names.length}</span>
                        <span class="party-tally-bar" style="--size:${names.length / party.votes.length}"><i></i></span>
                        <small>${names.length ? escape(names.join(", ")) : "No votes"}</small>
                    </li>`).join("")}</ul>
            </div>
        </section>`;
    scrollTo(0, 0);
    if (winner.poster) paletteOf(posterAt(winner.poster, 300)).then((p) => p && setAmbient(p));
    if (!arrive) return;
    // The light comes up once there is a poster to light.
    const stage = main.querySelector(".party-result");
    const light = () => requestAnimationFrame(() => stage.classList.add("is-lit"));
    const img = stage.querySelector("img");
    if (!img || img.complete) light();
    else ["load", "error"].forEach((type) => img.addEventListener(type, light, { once: true }));
    stage.querySelector("h1").focus({ preventScroll: true });
}

/* ----- Which one? ------------------------------------------------------------ */

const id = params.get("v");
if (!(await cloudReady())) {
    showMessage("Not open <em>yet</em>", "Watch parties can’t be reached right now. Please try again later.");
} else {
    try {
        await (id ? showParty(id) : showStart());
    } catch (error) {
        showMessage("Something went <em>wrong</em>", sayWhy(error));
    }
}
