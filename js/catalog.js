import { trailers } from "./trailers.js";

// The curated part of Cinema Hub: which titles we feature, how they're grouped,
// and how to find a trailer (the list is in trailers.js). Everything else (posters, plots, ratings) comes from OMDb.

// An editorial pairing shown between shelves.
export const doubleBill = {
    eyebrow: "Double bill",
    title: "Christopher Nolan, back to back",
    note: "One bends a city, the other bends a dream. Watch them in this order.",
    ids: ["tt0468569", "tt1375666"],
};

// The hero rotates through these.
export const featured = ["tt0816692", "tt0903747", "tt0468569", "tt0120737", "tt0060196"];

export const shelves = [
    {
        id: "dread",
        title: "Lights off",
        note: "Horror that follows you home",
        ids: ["tt7069210", "tt4160708", "tt4281724", "tt3567288", "tt9813792", "tt6079516", "tt3352390", "tt26753003", "tt0078748"],
    },
    {
        id: "worlds",
        title: "Other worlds",
        note: "Space, dreams and Middle-earth",
        ids: ["tt0816692", "tt1375666", "tt0120737", "tt0078748", "tt3230854", "tt8134186", "tt1119644", "tt0475784"],
    },
    {
        id: "crime",
        title: "Crime & consequence",
        note: "Everyone pays, eventually",
        ids: ["tt0071562", "tt0468569", "tt0114369", "tt0903747", "tt3032476", "tt2802850", "tt0773262", "tt6263850"],
    },
    {
        id: "western",
        title: "Dust & gunsmoke",
        note: "The long, quiet stare",
        ids: ["tt0060196", "tt0059578", "tt0058461", "tt0063032", "tt11613450"],
    },
    {
        id: "series",
        title: "One more episode",
        note: "Series worth losing sleep over",
        ids: ["tt0903747", "tt3032476", "tt1520211", "tt2085059", "tt9288030", "tt0455275", "tt0285331", "tt5675620", "tt2017109", "tt1839578", "tt2193021", "tt3743822", "tt13062500"],
    },
];

// Old links looked like movie.html?id=17&type=movie. Map them to IMDb ids.
const legacy = {
    movie: ["tt7069210", "tt0078748", "tt3352390", "tt4281724", "tt3567288", "tt0060196", "tt0059578", "tt0058461", "tt0063032", "tt11613450", "tt0071562", "tt0114369", "tt26753003", "tt4160708", "tt6079516", "tt0816692", "tt0120737", "tt6263850", "tt0468569", "tt1375666"],
    series: ["tt9813792", "tt3743822", "tt1520211", "tt13062500", "tt0903747", "tt3032476", "tt0773262", null, "tt2802850", null, "tt0285331", "tt0455275", "tt5675620", "tt2193021", "tt2017109", "tt9288030", "tt2085059", "tt1119644", "tt3230854", "tt0475784", "tt1839578", "tt8134186"],
};

export function resolveId(id, type) {
    if (/^tt\d+$/.test(id || "")) return id;
    const index = Number(id) - 1;
    return legacy[type === "series" ? "series" : "movie"][index] || null;
}

export function trailerFor(id) {
    return trailers[id] || null;
}

const everyId = [...new Set(shelves.flatMap((s) => s.ids))];

// Titles that share a shelf with this one. Empty for titles on no shelf: a random row would mislead,
// and film pages fill that gap from the Top 250 instead.
export function relatedIds(id, max = 10) {
    const mates = shelves.filter((s) => s.ids.includes(id)).flatMap((s) => s.ids);
    return [...new Set(mates)].filter((other) => other !== id).slice(0, max);
}

export function allIds() {
    return everyId;
}
