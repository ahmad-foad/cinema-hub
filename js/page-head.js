// What a page tells search engines and link previews about itself.
//
// Interface:
//   filmHead(title)             -> head for a film or series page
//   collectionHead(collection)  -> head for a collection page
//   listHead(list)              -> head for someone's shared list (from mn_list_get)
//   applyHead(head)             -> writes it into the open page (browser)
//   renderHead(html, head)      -> writes it into a page's HTML (middleware.js, for bots)
//
// Google's rules say not to mark up ratings taken from other websites, so the IMDb score is only
// ever plain text in the description, never `aggregateRating` in the structured data.

import { posterAt } from "./omdb.js";

export const SITE = "https://cinema-hub-beta.vercel.app";

const escape = (text = "") => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// Ends on a whole word, so a long plot never stops mid-word.
function clip(text, max) {
    if (text.length <= max) return text;
    return `${text.slice(0, max - 1).replace(/\s+\S*$/, "").replace(/[\s,;:.]+$/, "")}…`;
}

function isoDate(released) {
    const m = /^(\d{1,2}) (\w{3}) (\d{4})$/.exec(released || "");
    const month = m ? "JanFebMarAprMayJunJulAugSepOctNovDec".indexOf(m[2]) / 3 + 1 : 0;
    return month >= 1 ? `${m[3]}-${String(month).padStart(2, "0")}-${m[1].padStart(2, "0")}` : undefined;
}

function isoDuration(runtime) {
    const minutes = parseInt(runtime, 10);
    return minutes ? `PT${minutes}M` : undefined;
}

const people = (names) => (names?.length ? names.map((name) => ({ "@type": "Person", name })) : undefined);

export function filmHead(t) {
    const series = t.type === "series";
    const url = `${SITE}/movie.html?id=${t.id}`;
    const image = posterAt(t.poster, 800);
    const facts = [
        series ? "Series" : "Film",
        t.genres?.slice(0, 2).join(" / "),
        t.ratings?.imdb ? `★ ${t.ratings.imdb} IMDb` : "",
    ].filter(Boolean).join(" · ");
    return {
        title: `${t.title}${t.year ? ` (${t.year})` : ""} — Movie Night`,
        description: clip(`${facts}. ${t.plot || "Trailer, ratings and more on Movie Night."}`, 300),
        image: image || `${SITE}/images/og-card.jpg`,
        url,
        type: series ? "video.tv_show" : "video.movie",
        data: {
            "@context": "https://schema.org",
            "@type": series ? "TVSeries" : "Movie",
            name: t.title,
            url,
            image: image || undefined,
            description: t.plot || undefined,
            datePublished: isoDate(t.released),
            duration: series ? undefined : isoDuration(t.runtime),
            genre: t.genres?.length ? t.genres : undefined,
            contentRating: t.rated || undefined,
            director: people(t.director),
            author: people(t.writers),
            actor: people(t.actors),
        },
    };
}

export function collectionHead(c) {
    const url = `${SITE}/collections.html?c=${c.id}`;
    return {
        title: `${c.title} — Movie Night`,
        description: `${c.films.length} films, in order. ${c.mood}`,
        image: `${SITE}/images/og-card.jpg`,
        url,
        type: "website",
        data: {
            "@context": "https://schema.org",
            "@type": "ItemList",
            name: c.title,
            itemListElement: c.films.map((f, i) => ({ "@type": "ListItem", position: i + 1, url: `${SITE}/movie.html?id=${f.id}` })),
        },
    };
}

export function listHead(list) {
    return {
        title: `${list.title} — Movie Night`,
        description: clip([`${list.films.length} films, chosen by ${list.by || "a friend"}.`, list.note].filter(Boolean).join(" "), 300),
        image: `${SITE}/images/og-card.jpg`,
        url: `${SITE}/list.html?l=${encodeURIComponent(list.id)}`,
        type: "website",
        data: { "@context": "https://schema.org", "@type": "ItemList", name: list.title, numberOfItems: list.films.length },
    };
}

// "<" can't appear raw inside a <script>, or a plot could close it.
const jsonFor = (data) => JSON.stringify(data).replace(/</g, "\\u003c");

const metas = (head) => [
    ["name", "description", head.description],
    ["property", "og:type", head.type],
    ["property", "og:title", head.title],
    ["property", "og:description", head.description],
    ["property", "og:image", head.image],
    ["property", "og:url", head.url],
];

export function applyHead(head) {
    document.title = head.title;
    for (const [kind, key, value] of metas(head)) {
        let tag = document.head.querySelector(`meta[${kind}="${key}"]`);
        if (!tag) {
            tag = document.createElement("meta");
            tag.setAttribute(kind, key);
            document.head.append(tag);
        }
        tag.content = value;
    }
    let canonical = document.head.querySelector('link[rel="canonical"]');
    if (!canonical) {
        canonical = document.createElement("link");
        canonical.rel = "canonical";
        document.head.append(canonical);
    }
    canonical.href = head.url;
    let data = document.getElementById("page-data");
    if (!data) {
        data = document.createElement("script");
        data.type = "application/ld+json";
        data.id = "page-data";
        document.head.append(data);
    }
    data.textContent = jsonFor(head.data);
}

export function renderHead(html, head) {
    const ours = [
        `<title>${escape(head.title)}</title>`,
        ...metas(head).map(([kind, key, value]) => `<meta ${kind}="${key}" content="${escape(value)}">`),
        `<link rel="canonical" href="${escape(head.url)}">`,
        `<script type="application/ld+json" id="page-data">${jsonFor(head.data)}</script>`,
    ].join("\n    ");
    const cleaned = html
        .replace(/[ \t]*<title>[\s\S]*?<\/title>\r?\n?/, "")
        .replace(/[ \t]*<link rel="canonical"[^>]*>\r?\n?/, "")
        // og:image:width/height describe the generic card, not a poster, so they go too.
        .replace(/[ \t]*<meta (?:name="description"|property="og:(?:type|title|description|url|image(?::\w+)?)")[^>]*>\r?\n?/g, "");
    return cleaned.replace("</head>", () => `    ${ours}\n</head>`);
}
