// Collections: films that belong together, in the order they came out.
//
// Interface:
//   collections                 -> [{ id, title, short, eyebrow, mood, tint, films: [{ id, year }] }]
//   collectionById(id)          -> collection | undefined
//   collectionsWith(filmId)     -> collections holding that film
//   collectionProgress(c, seen) -> { seen, total, next }   (seen: Set of film ids; next: first film not seen, or null)
//   collectionIds()             -> every film id used here, once each
//
// "Every…" titles are complete lists of features; anything selective says "essentials".
// Years are the original release (OMDb sometimes gives a later US one), so the order reads right.

const c = (id, title, short, eyebrow, tint, mood, films) => ({
    id, title, short, eyebrow, tint, mood,
    films: films.trim().split(/\s+/).map((pair) => {
        const [year, film] = pair.split(":");
        return { id: film, year };
    }),
});

export const collections = [
    c("nolan", "Every Christopher Nolan film", "Nolan, in order", "Director, complete", "#4f7fb5",
        "Clocks, guilt and enormous rooms. Watch a man with a borrowed camera become the one who fills IMAX.",
        `1998:tt0154506 2000:tt0209144 2002:tt0278504 2005:tt0372784 2006:tt0482571 2008:tt0468569 2010:tt1375666
         2012:tt1345836 2014:tt0816692 2017:tt5013056 2020:tt6723592 2023:tt15398776 2026:tt33764258`),
    c("godfather", "The Godfather trilogy", "The Godfather trilogy", "Trilogy", "#a8672a",
        "A family business, told in low light. Clear an evening for each, and don’t answer the phone.",
        "1972:tt0068646 1974:tt0071562 1990:tt0099674"),
    c("miyazaki", "Every Hayao Miyazaki film", "Miyazaki, in order", "Director, complete", "#5c9a6b",
        "Wind, flight and food you can almost smell. For the days that need to be gentler.",
        `1979:tt0079833 1984:tt0087544 1986:tt0092067 1988:tt0096283 1989:tt0097814 1992:tt0104652
         1997:tt0119698 2001:tt0245429 2004:tt0347149 2008:tt0876563 2013:tt2013293 2023:tt6587046`),
    c("lord-of-the-rings", "The Lord of the Rings trilogy", "The Lord of the Rings", "Trilogy", "#8a8f4a",
        "The long walk. Best over one weekend, with blankets and a serious amount of food.",
        "2001:tt0120737 2002:tt0167261 2003:tt0167260"),
    c("tarantino", "Every Quentin Tarantino film", "Tarantino, in order", "Director, complete", "#c0443a",
        "Long talks that end badly, and the best record collection in cinema.",
        `1992:tt0105236 1994:tt0110912 1997:tt0119396 2003:tt0266697 2004:tt0378194 2007:tt1028528
         2009:tt0361748 2012:tt1853728 2015:tt3460252 2019:tt7131622`),
    c("dark-knight", "The Dark Knight trilogy", "The Dark Knight trilogy", "Trilogy", "#3f6f8f",
        "A city that keeps asking what it costs to be good. Louder is better.",
        "2005:tt0372784 2008:tt0468569 2012:tt1345836"),
    c("before", "The Before trilogy", "The Before trilogy", "Trilogy", "#c98a5a",
        "Two people talking, nine years apart each time. Nothing happens, and it’s everything.",
        "1995:tt0112471 2004:tt0381681 2013:tt2209418"),
    c("star-wars", "The original Star Wars trilogy", "The original Star Wars", "Trilogy", "#4a6fc0",
        "Where it all started: a farm boy, a princess, and the best villain entrance ever filmed.",
        "1977:tt0076759 1980:tt0080684 1983:tt0086190"),
    c("hitchcock", "Hitchcock essentials", "Hitchcock essentials", "Director, essentials", "#8c7a9e",
        "Curtains drawn, voices low. Six ways to feel watched in your own living room.",
        "1940:tt0032976 1954:tt0046912 1954:tt0047396 1958:tt0052357 1959:tt0053125 1960:tt0054215"),
    c("dollars", "The Dollars trilogy", "The Dollars trilogy", "Trilogy", "#c79a3e",
        "Dust, squinting and Morricone. Nobody hurries, and nobody blinks first.",
        "1964:tt0058461 1965:tt0059578 1966:tt0060196"),
    c("scorsese", "Scorsese essentials", "Scorsese essentials", "Director, essentials", "#b5523c",
        "Men who want too much, and the exact moment it turns. Fast, funny, then not funny at all.",
        "1976:tt0075314 1980:tt0081398 1990:tt0099685 1995:tt0112641 2006:tt0407887 2010:tt1130884 2013:tt0993846"),
    c("indiana-jones", "The original Indiana Jones trilogy", "The original Indiana Jones", "Trilogy", "#b98545",
        "Pure Saturday afternoon. Popcorn isn’t optional.",
        "1981:tt0082971 1984:tt0087469 1989:tt0097576"),
    c("kubrick", "Kubrick essentials", "Kubrick essentials", "Director, essentials", "#b04a52",
        "Seven films, no two alike, every frame exactly where he wanted it. Cold, funny, unforgettable.",
        "1957:tt0050825 1964:tt0057012 1968:tt0062622 1971:tt0066921 1975:tt0072684 1980:tt0081505 1987:tt0093058"),
    c("kurosawa", "Kurosawa essentials", "Kurosawa essentials", "Director, essentials", "#7f8b95",
        "Rain, swords and conscience. Half of modern cinema learned to walk here.",
        "1950:tt0042876 1952:tt0044741 1954:tt0047478 1961:tt0055630 1963:tt0057565 1985:tt0089881"),
];

export const collectionById = (id) => collections.find((one) => one.id === id);

export const collectionsWith = (filmId) => collections.filter((one) => one.films.some((f) => f.id === filmId));

export function collectionProgress(collection, seen) {
    return {
        seen: collection.films.filter((f) => seen.has(f.id)).length,
        total: collection.films.length,
        next: collection.films.find((f) => !seen.has(f.id)) || null,
    };
}

export const collectionIds = () => [...new Set(collections.flatMap((one) => one.films.map((f) => f.id)))];
