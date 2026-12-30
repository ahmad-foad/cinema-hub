// The titles behind a diary, without asking OMDb about every imported film.
//
// Interface:
//   diaryTitles(entries) -> Promise<Title[]>   entries: Auth.getDiary()
//
// Imported entries carry a small note about their film (js/import.js). When nothing better is already
// saved here, that note becomes a Title with `partial: true`: enough for statistics, but with no poster.

import { getTitle, peekTitle } from "./omdb.js";

function fromNote({ id, film }) {
    return {
        id, title: film.title, year: String(film.year || ""), type: film.type || "movie", partial: true, poster: null, released: null,
        runtime: film.runtime ? `${film.runtime} min` : null, genres: film.genres || [], director: film.director || [], writers: [], actors: [],
        ratings: { imdb: film.imdb || null, rottenTomatoes: null, metacritic: null },
    };
}

export async function diaryTitles(entries) {
    const titles = await Promise.all(entries.map((e) => peekTitle(e.id) || (e.film ? fromNote(e) : getTitle(e.id))));
    return titles.filter(Boolean);
}
