// A tilted wall of posters from the catalog, used behind the sign-in forms.
//
// Interface:
//   mountPosterWall(element)

import { getTitles, posterAt } from "../omdb.js";
import { allIds } from "../catalog.js";

export async function mountPosterWall(element) {
    const titles = (await getTitles(allIds().slice(0, 28))).filter((t) => t.poster);
    if (!titles.length) return;
    // Repeat to fill large screens.
    const tiles = [...titles, ...titles].slice(0, 42);
    element.innerHTML = tiles
        .map((t) => `<img src="${posterAt(t.poster, 300)}" alt="" loading="lazy" decoding="async">`)
        .join("");
    element.classList.add("is-loaded");
}
