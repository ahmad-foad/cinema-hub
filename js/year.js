// Your year in film, worked out from the diary. Pure: no page, no network.
//
// Interface:
//   diaryYears(entries)                -> [2027, 2026]   every year with something in it, newest first
//   recapYear(entries, now)            -> the year to open on. In January that's the year that just ended,
//                                         because that's when people look back. null with an empty diary.
//   yearSummary(entries, titles, year) -> { year, count, average, hours, genre, genres, top, director, months, busiest, best }
//
// A year only ever counts its own entries, so an empty year has count 0.

const yearOf = (entry) => new Date(entry.at).getFullYear();

export function diaryYears(entries) {
    return [...new Set(entries.map(yearOf))].filter(Boolean).sort((a, b) => b - a);
}

export function recapYear(entries, now = new Date()) {
    const years = diaryYears(entries);
    const current = now.getFullYear();
    if (now.getMonth() === 0 && years.includes(current - 1)) return current - 1;
    return years.includes(current) ? current : years[0] ?? null;
}

function tally(rated, keysOf) {
    const groups = new Map();
    rated.forEach((e) => keysOf(e.title).forEach((k) => groups.set(k, [...(groups.get(k) || []), e])));
    // Most films first; a tie goes to the one you rated higher.
    const stars = (list) => list.reduce((s, e) => s + e.rating, 0) / list.length;
    return [...groups].sort((a, b) => b[1].length - a[1].length || stars(b[1]) - stars(a[1]));
}

export function yearSummary(entries, titles, year) {
    const byId = Object.fromEntries(titles.map((t) => [t.id, t]));
    const rated = entries
        .filter((e) => yearOf(e) === year && byId[e.id])
        .map((e) => ({ ...e, title: byId[e.id] }));
    const films = rated.filter((e) => e.title.type === "movie");
    const minutes = films.reduce((s, e) => s + (parseInt(e.title.runtime, 10) || 0), 0);
    const ranked = [...rated].sort((a, b) => b.rating - a.rating || new Date(b.at) - new Date(a.at));

    // Several five-star films? The one you wrote about is the one you remember.
    const best = ranked.find((e) => e.rating === ranked[0].rating && e.note) || ranked[0];

    const genres = tally(rated, (t) => t.genres || []).slice(0, 4).map(([name, list]) => ({ name, count: list.length }));
    const [name, theirs] = tally(films, (t) => t.director || [])[0] || [];
    const months = Array(12).fill(0);
    rated.forEach((e) => { months[new Date(e.at).getMonth()] += 1; });
    const most = Math.max(...months);

    return {
        year,
        count: rated.length,
        average: rated.reduce((s, e) => s + e.rating, 0) / (rated.length || 1),
        hours: Math.round(minutes / 60),
        genre: genres[0]?.name || "—",
        genres,
        top: ranked.slice(0, 4).map(({ title, rating }) => ({ title, rating })),
        best: best ? { title: best.title, rating: best.rating, note: best.note || "" } : null,
        director: theirs?.length >= 2 ? { name, titles: theirs.map((e) => e.title) } : null,
        months,
        busiest: most ? months.indexOf(most) : null,
    };
}
