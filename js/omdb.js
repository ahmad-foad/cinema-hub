// OMDb module: the only place that knows about the OMDb API.
//
// Interface:
//   getTitle(imdbID)        -> Promise<Title | null>
//   getTitles(imdbIDs)      -> Promise<Title[]>   (same order, missing ones dropped)
//   peekTitle(imdbID)       -> Title | null       (synchronous, cache only)
//   search(query, {signal}) -> Promise<SearchHit[]>
//   posterAt(url, width)    -> url of the same poster at a different width
//
// Behind it: the API key, request de-duplication, a concurrency cap,
// a 7-day localStorage cache, and normalisation of OMDb's "N/A" strings.
// Featured titles come first from data/titles.json (saved by scripts/build-titles.mjs), and Top 250 films
// from data/films/<id>.json, so browsing doesn't spend the shared daily OMDb request limit.

const API = "https://www.omdbapi.com/";
const API_KEY = "41bcba27";
const CACHE_PREFIX = "cinemaHub.omdb.v1:";
const CACHE_TTL = 7 * 24 * 60 * 60 * 1000;
const MAX_PARALLEL = 6;

const inFlight = new Map();

// Loaded once per page; resolves to {} if the file is missing or we're not in a browser.
let saved;
function savedTitles() {
    if (!saved) {
        saved = typeof location === "undefined"
            ? Promise.resolve({})
            : fetch("/data/titles.json").then((r) => (r.ok ? r.json() : {})).then((d) => d.titles || {}).catch(() => ({}));
    }
    return saved;
}
// Top 250 films each have a saved copy too (data/films/<id>.json, written by scripts/build-top250.mjs).
function savedFilm(id) {
    if (typeof location === "undefined" || !/^tt\d+$/.test(id)) return Promise.resolve(null);
    return fetch(`/data/films/${id}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
}

let active = 0;
const queue = [];

function schedule(task) {
    return new Promise((resolve, reject) => {
        queue.push({ task, resolve, reject });
        pump();
    });
}

function pump() {
    while (active < MAX_PARALLEL && queue.length) {
        const { task, resolve, reject } = queue.shift();
        active++;
        task().then(resolve, reject).finally(() => {
            active--;
            pump();
        });
    }
}

async function request(params, signal) {
    const url = `${API}?${new URLSearchParams({ apikey: API_KEY, ...params })}`;
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error(`OMDb ${response.status}`);
    const data = await response.json();
    if (data.Response === "False") return null;
    return data;
}

const clean = (value) => (value && value !== "N/A" ? value : null);
const list = (value) => (clean(value) ? value.split(",").map((s) => s.trim()) : []);

export function posterAt(url, width) {
    if (!url) return null;
    // Amazon image URLs accept a size directive after "._V1_".
    return url.replace(/\._V1_.*\.(jpg|png)$/i, `._V1_SX${width}.$1`);
}

export function normalise(raw) {
    const ratings = Object.fromEntries((raw.Ratings || []).map((r) => [r.Source, r.Value]));
    const poster = clean(raw.Poster);
    return {
        id: raw.imdbID,
        title: raw.Title,
        year: clean(raw.Year)?.replace(/[–-]$/, "–"),
        type: raw.Type === "series" ? "series" : "movie",
        rated: clean(raw.Rated),
        released: clean(raw.Released),
        runtime: clean(raw.Runtime),
        genres: list(raw.Genre),
        director: list(raw.Director),
        writers: list(raw.Writer),
        actors: list(raw.Actors),
        plot: clean(raw.Plot),
        language: list(raw.Language)[0] || null,
        country: list(raw.Country)[0] || null,
        awards: clean(raw.Awards),
        boxOffice: clean(raw.BoxOffice),
        seasons: clean(raw.totalSeasons),
        poster,
        ratings: {
            imdb: clean(raw.imdbRating) ? Number(raw.imdbRating) : null,
            votes: clean(raw.imdbVotes),
            rottenTomatoes: ratings["Rotten Tomatoes"] ? parseInt(ratings["Rotten Tomatoes"], 10) : null,
            metacritic: clean(raw.Metascore) ? Number(raw.Metascore) : null,
        },
    };
}

function readCache(id) {
    try {
        const entry = JSON.parse(localStorage.getItem(CACHE_PREFIX + id));
        if (entry && Date.now() - entry.at < CACHE_TTL) return entry.title;
    } catch { /* corrupt entry: refetch */ }
    return null;
}

function writeCache(id, title) {
    try {
        localStorage.setItem(CACHE_PREFIX + id, JSON.stringify({ at: Date.now(), title }));
    } catch { /* storage full: the app still works, just uncached */ }
}

export function peekTitle(id) {
    return readCache(id);
}

export function getTitle(id) {
    const cached = readCache(id);
    if (cached) return Promise.resolve(cached);
    if (inFlight.has(id)) return inFlight.get(id);

    const promise = savedTitles()
        .then((titles) => titles[id] || savedFilm(id))
        .then((title) => title || schedule(() => request({ i: id, plot: "full" })).then((raw) => (raw ? normalise(raw) : null)))
        .then((title) => {
            if (title) writeCache(id, title);
            return title;
        })
        .catch(() => null)
        .finally(() => inFlight.delete(id));

    inFlight.set(id, promise);
    return promise;
}

export async function getTitles(ids) {
    const titles = await Promise.all(ids.map(getTitle));
    return titles.filter(Boolean);
}

export async function search(query, { signal } = {}) {
    const q = query.trim();
    if (q.length < 2) return [];
    const data = await request({ s: q }, signal);
    return (data?.Search || [])
        .filter((hit) => hit.Type === "movie" || hit.Type === "series")
        .map((hit) => ({
            id: hit.imdbID,
            title: hit.Title,
            year: hit.Year?.replace(/[–-]$/, "–"),
            type: hit.Type,
            poster: clean(hit.Poster),
        }));
}
