// The curated part of Cinema Hub: which titles we feature, how they're grouped,
// and the trailers we know about. Everything else (posters, plots, ratings) comes from OMDb.

// imdbID -> YouTube video id
export const trailers = {
    tt7069210: "h9Q4zZS2v1k", tt0078748: "jQ5lPt9edzQ", tt3352390: "llEP88wJqiY",
    tt4281724: "fN5j1MtGO2Q", tt3567288: "76yBTNDB6vU", tt0060196: "5IzCZMB35Oc",
    tt0059578: "bNt9NcLteoU", tt0058461: "aEkjT5A9iKc", tt0063032: "nMrhQp35uUo",
    tt11613450: "UFoCCUhEs_M", tt0071562: "OA1ij0alE0w", tt0114369: "KPOuJGkpblk",
    tt26753003: "hJiPAJKjUVg", tt4160708: "76yBTNDB6vU", tt6079516: "1z3bGnYhMis",
    tt0816692: "zSWdZVtXT7E", tt0120737: "V75dMMIW2B4", tt6263850: "73_1biulkYk",
    tt0468569: "EXeTwQWrcwY", tt1375666: "YoHD9XEInc0",
    tt9813792: "pDHqAj4eJcM", tt3743822: "yzXglr5bc3w", tt1520211: "sfAc2U20uyg",
    tt13062500: "iTOaFootkSk", tt0903747: "HhesaQXLuRY", tt3032476: "HN4oydykJFc",
    tt0773262: "BfBnqwnXxY8", tt2802850: "setgvHG3w48", tt0285331: "-Tldme1j_Ec",
    tt0455275: "z-lKHRVfZXQ", tt5675620: "s4QV6OZdmWY", tt2193021: "XQS7JkQmlx8",
    tt2017109: "VI7haj7HTCA", tt9288030: "GSycMV-_Csw", tt2085059: "1iqra1ojEvM",
    tt1119644: "NLVWIFhLhKk", tt3230854: "M0QwBp_da28", tt0475784: "kEkZdgWu7mM",
    tt1839578: "WYDWSNMTauQ", tt8134186: "Fp9LMsI6uJ8",
};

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
