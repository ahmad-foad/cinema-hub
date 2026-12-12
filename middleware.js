// Vercel Routing Middleware: film-specific link previews.
//
// Link-preview bots (WhatsApp, Telegram, iMessage, X, Discord…) don't run JavaScript, so on
// movie.html they would only ever see the generic Movie Night card. For those bots only, this
// answers with a tiny page carrying the film's own title, plot and poster. Everyone else, and
// any request where something goes wrong, gets the normal page untouched.

import { resolveId } from "./js/catalog.js";
import { normalise, posterAt } from "./js/omdb.js";

export const config = { matcher: ["/movie.html"] };

const PREVIEW_BOTS = /facebookexternalhit|facebot|whatsapp|telegrambot|twitterbot|slackbot|discordbot|linkedinbot|skypeuripreview|pinterest|redditbot|embedly|vkshare|viber|snapchat/i;

const passThrough = () => new Response(null, { headers: { "x-middleware-next": "1" } });

const escape = (text = "") => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

async function findTitle(id, origin) {
    const saved = await fetch(`${origin}/data/titles.json`).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
    if (saved.titles?.[id]) return saved.titles[id];
    const raw = await fetch(`https://www.omdbapi.com/?apikey=41bcba27&i=${id}`).then((r) => r.json()).catch(() => null);
    return raw && raw.Response !== "False" ? normalise(raw) : null;
}

function previewHTML(t, url) {
    const kind = t.type === "series" ? "Series" : "Film";
    const rating = t.ratings?.imdb ? ` · ★ ${t.ratings.imdb} IMDb` : "";
    const title = `${t.title}${t.year ? ` (${t.year})` : ""} — Movie Night`;
    const description = `${kind}${t.genres?.length ? ` · ${t.genres.slice(0, 2).join(" / ")}` : ""}${rating}. ${t.plot || "Trailer, ratings and more on Movie Night."}`.slice(0, 300);
    const image = posterAt(t.poster, 800) || "https://cinema-hub-beta.vercel.app/images/og-card.jpg";
    return `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8">
<title>${escape(title)}</title>
<meta name="description" content="${escape(description)}">
<meta property="og:type" content="video.${t.type === "series" ? "tv_show" : "movie"}">
<meta property="og:site_name" content="Movie Night">
<meta property="og:title" content="${escape(title)}">
<meta property="og:description" content="${escape(description)}">
<meta property="og:image" content="${escape(image)}">
<meta property="og:url" content="${escape(url)}">
<meta name="twitter:card" content="summary_large_image">
</head><body><a href="${escape(url)}">${escape(title)}</a></body></html>`;
}

export default async function middleware(request) {
    try {
        if (!PREVIEW_BOTS.test(request.headers.get("user-agent") || "")) return passThrough();
        const url = new URL(request.url);
        const id = resolveId(url.searchParams.get("id"), url.searchParams.get("type"));
        if (!id) return passThrough();
        const title = await findTitle(id, url.origin);
        if (!title) return passThrough();
        return new Response(previewHTML(title, url.href), {
            headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=3600" },
        });
    } catch {
        return passThrough();
    }
}
