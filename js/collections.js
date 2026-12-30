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
    c("one-night", "All in one night", "All in one night", "Theme", "#c9843f",
        "Everything goes wrong, or finally right, before the sun comes up. Start late.",
        `1973:tt0069704 1985:tt0088680 1988:tt0095016 1993:tt0106677 1995:tt0112471 2004:tt0369339
         2015:tt4226388 2017:tt4846232`),
    c("godfather", "The Godfather trilogy", "The Godfather trilogy", "Trilogy", "#a8672a",
        "A family business, told in low light. Clear an evening for each, and don’t answer the phone.",
        "1972:tt0068646 1974:tt0071562 1990:tt0099674"),
    c("miyazaki", "Every Hayao Miyazaki film", "Miyazaki, in order", "Director, complete", "#5c9a6b",
        "Wind, flight and food you can almost smell. For the days that need to be gentler.",
        `1979:tt0079833 1984:tt0087544 1986:tt0092067 1988:tt0096283 1989:tt0097814 1992:tt0104652
         1997:tt0119698 2001:tt0245429 2004:tt0347149 2008:tt0876563 2013:tt2013293 2023:tt6587046`),
    c("villeneuve", "Every Denis Villeneuve film", "Villeneuve, in order", "Director, complete", "#b88a52",
        "Quiet dread on a colossal scale. From a shoestring debut in Québec all the way to Arrakis.",
        `1998:tt0156248 2000:tt0220627 2009:tt1194238 2010:tt1255953 2013:tt1392214 2013:tt2316411
         2015:tt3397884 2016:tt2543164 2017:tt1856101 2021:tt1160419 2024:tt15239678 2026:tt31378509`),
    c("lord-of-the-rings", "The Lord of the Rings trilogy", "The Lord of the Rings", "Trilogy", "#8a8f4a",
        "The long walk. Best over one weekend, with blankets and a serious amount of food.",
        "2001:tt0120737 2002:tt0167261 2003:tt0167260"),
    c("fincher", "Every David Fincher film", "Fincher, in order", "Director, complete", "#6f8a4e",
        "Green light, clean cuts and people who can’t let it go. Neither will you.",
        `1992:tt0103644 1995:tt0114369 1997:tt0119174 1999:tt0137523 2002:tt0258000 2007:tt0443706 2008:tt0421715
         2010:tt1285016 2011:tt1568346 2014:tt2267998 2020:tt10618286 2023:tt1136617 2026:tt36408401`),
    c("tarantino", "Every Quentin Tarantino film", "Tarantino, in order", "Director, complete", "#c0443a",
        "Long talks that end badly, and the best record collection in cinema.",
        `1992:tt0105236 1994:tt0110912 1997:tt0119396 2003:tt0266697 2004:tt0378194 2007:tt1028528
         2009:tt0361748 2012:tt1853728 2015:tt3460252 2019:tt7131622`),
    c("pixar", "Pixar essentials", "Pixar essentials", "Studio, essentials", "#4f9fc9",
        "For the children, officially. Keep tissues within reach of the adults.",
        `1995:tt0114709 1999:tt0120363 2001:tt0198781 2003:tt0266543 2004:tt0317705 2007:tt0382932
         2008:tt0910970 2009:tt1049413 2010:tt0435761 2015:tt2096673 2017:tt2380307 2020:tt2948372`),
    c("dark-knight", "The Dark Knight trilogy", "The Dark Knight trilogy", "Trilogy", "#3f6f8f",
        "A city that keeps asking what it costs to be good. Louder is better.",
        "2005:tt0372784 2008:tt0468569 2012:tt1345836"),
    c("one-room", "Nobody leaves the room", "Nobody leaves the room", "Theme", "#8d6f5a",
        "One room, one car, one very small box. All they have is the talking, and it’s plenty.",
        `1948:tt0040746 1954:tt0047396 1957:tt0050083 2007:tt0756683 2010:tt1462758 2013:tt2692904
         2018:tt6742252`),
    c("before", "The Before trilogy", "The Before trilogy", "Trilogy", "#c98a5a",
        "Two people talking, nine years apart each time. Nothing happens, and it’s everything.",
        "1995:tt0112471 2004:tt0381681 2013:tt2209418"),
    c("star-wars", "The original Star Wars trilogy", "The original Star Wars", "Trilogy", "#4a6fc0",
        "Where it all started: a farm boy, a princess, and the best villain entrance ever filmed.",
        "1977:tt0076759 1980:tt0080684 1983:tt0086190"),
    c("ghibli", "Studio Ghibli, beyond Miyazaki", "Ghibli, beyond Miyazaki", "Studio, essentials", "#7fa9b8",
        "The studio’s other voices: quieter, stranger, and just as good at breaking your heart.",
        `1988:tt0095327 1991:tt0102587 1994:tt0110008 1995:tt0113824 1999:tt0206013 2002:tt0347618
         2010:tt1568921 2011:tt1798188 2013:tt2576852 2014:tt3398268`),
    c("hitchcock", "Hitchcock essentials", "Hitchcock essentials", "Director, essentials", "#8c7a9e",
        "Curtains drawn, voices low. Six ways to feel watched in your own living room.",
        "1940:tt0032976 1954:tt0046912 1954:tt0047396 1958:tt0052357 1959:tt0053125 1960:tt0054215"),
    c("dollars", "The Dollars trilogy", "The Dollars trilogy", "Trilogy", "#c79a3e",
        "Dust, squinting and Morricone. Nobody hurries, and nobody blinks first.",
        "1964:tt0058461 1965:tt0059578 1966:tt0060196"),
    c("time-loops", "Stuck in time", "Stuck in time", "Theme", "#9a6fb0",
        "The same day, again. The fun is watching what they do differently, and what they can’t.",
        `1993:tt0107048 1998:tt0130827 2007:tt0480669 2009:tt1187064 2011:tt0945513 2014:tt1631867
         2020:tt9484998`),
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
