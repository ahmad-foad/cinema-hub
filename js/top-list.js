// The Movie Night Top 250, for any page that wants it.
//
// Interface:
//   loadTop()                    -> Promise<film[]>   (data/top250.json, fetched once per page; [] if it fails)
//   sameDirector(title, films)   -> film[]   other Top 250 films by this title's director(s), best-ranked first
//   alike(title, films, n = 12)  -> film[]   Top 250 films closest in genre, era and director
//
// `title` can be a full title from omdb.js (director as a list) or a Top 250 entry (director as text).

let topPromise;
export function loadTop() {
    return (topPromise ||= fetch("/data/top250.json")
        .then((r) => r.json())
        .then((d) => d.films || [])
        .catch(() => []));
}

const directorsOf = (t) =>
    (Array.isArray(t.director) ? t.director : String(t.director || "").split(", ")).filter(Boolean);

export function sameDirector(title, films) {
    const names = new Set(directorsOf(title));
    return films
        .filter((f) => f.id !== title.id && directorsOf(f).some((d) => names.has(d)))
        .sort((a, b) => a.rank - b.rank);
}

export function alike(title, films, n = 12) {
    const genres = new Set(title.genres || []);
    const year = parseInt(title.year, 10);
    const names = new Set(directorsOf(title));
    // Drama is on most of the list, so it says little about what a film is like.
    const weight = (g) => (g === "Drama" ? 0.4 : 1);
    return films
        .filter((f) => f.id !== title.id)
        .map((f) => {
            let score = f.genres.filter((g) => genres.has(g)).reduce((s, g) => s + weight(g), 0);
            const gap = Math.abs(parseInt(f.year, 10) - year);
            if (gap <= 10) score += 0.6;
            else if (gap <= 20) score += 0.3;
            if (directorsOf(f).some((d) => names.has(d))) score += 1;
            return { f, score };
        })
        .filter(({ score }) => score >= 1.6)
        .sort((a, b) => b.score - a.score || a.f.rank - b.f.rank)
        .slice(0, n)
        .map(({ f }) => f);
}
