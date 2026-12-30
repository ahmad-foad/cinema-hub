// "Your taste": what your diary says about you.
//
// Interface:
//   tasteOf(entries, titles) -> null | { genres: [{ name, share }], decade, director, vsImdb }   (pure)
//   tasteHTML(taste)         -> string
//
// genres: your top four, as a share of the titles you've rated. decade: where most of your films come from.
// director: the one you've rated most (2+ films), or null. vsImdb: your stars on IMDb's 10-point scale,
// minus IMDb's rating, averaged (positive = you're kinder than IMDb), or null with too few to say.

import { escape } from "./cards.js";

const MIN_ENTRIES = 3;

export function tasteOf(entries, titles) {
    const byId = Object.fromEntries(titles.map((t) => [t.id, t]));
    const rated = entries.filter((e) => byId[e.id]).map((e) => ({ ...e, title: byId[e.id] }));
    if (rated.length < MIN_ENTRIES) return null;

    const tally = (keysOf) => {
        const counts = {};
        rated.forEach((e) => keysOf(e.title).forEach((k) => { counts[k] = (counts[k] || 0) + 1; }));
        return Object.entries(counts).sort((a, b) => b[1] - a[1]);
    };

    const genres = tally((t) => t.genres || [])
        .slice(0, 4)
        .map(([name, n]) => ({ name, share: n / rated.filter((e) => e.title.genres?.length).length }));
    const decade = tally((t) => {
        const year = parseInt(t.year, 10);
        return year ? [`${Math.floor(year / 10) * 10}s`] : [];
    })[0]?.[0] || null;
    const [director, directorCount] = tally((t) => (t.type === "movie" ? t.director || [] : []))[0] || [];

    const gaps = rated
        .filter((e) => Number(e.title.ratings?.imdb))
        .map((e) => e.rating * 2 - Number(e.title.ratings.imdb));
    const vsImdb = gaps.length >= MIN_ENTRIES ? gaps.reduce((s, g) => s + g, 0) / gaps.length : null;

    return { genres, decade, director: directorCount >= 2 ? { name: director, count: directorCount } : null, vsImdb };
}

function verdict(vsImdb) {
    if (vsImdb === null) return "";
    const points = Math.abs(vsImdb).toFixed(1);
    if (Math.abs(vsImdb) < 0.3) return "You rate almost exactly like IMDb does.";
    return vsImdb > 0
        ? `You’re kinder than IMDb: ${points} points higher, out of 10.`
        : `You’re tougher than IMDb: ${points} points lower, out of 10.`;
}

export function tasteHTML(taste) {
    const bars = taste.genres.map(({ name, share }) => `
        <li>
            <span class="taste-genre">${escape(name)}</span>
            <span class="taste-bar" style="--share: ${(share * 100).toFixed(1)}%"><span></span></span>
            <span class="taste-share">${Math.round(share * 100)}%</span>
        </li>`).join("");
    const facts = [
        taste.decade && `<div><dt>Your decade</dt><dd>${escape(taste.decade)}</dd></div>`,
        taste.director && `<div><dt>Your director</dt><dd>${escape(taste.director.name)} <small>${taste.director.count} films</small></dd></div>`,
    ].filter(Boolean).join("");
    return `
        <h3 class="taste-title">Your taste</h3>
        <ul class="taste-genres" aria-label="Your top genres">${bars}</ul>
        ${facts ? `<dl class="taste-facts">${facts}</dl>` : ""}
        ${taste.vsImdb === null ? "" : `<p class="taste-verdict">${escape(verdict(taste.vsImdb))}</p>`}`;
}
