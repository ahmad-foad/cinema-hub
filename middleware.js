// Vercel Routing Middleware: film, collection and list pages with their own title, description and picture.
//
// Link-preview bots (WhatsApp, Telegram, iMessage, X, Discord…) and some search engines don't run
// JavaScript, so they would only ever see the generic Movie Night head. For those bots this sends the
// same page with its head filled in (js/page-head.js, the very code the page itself runs for visitors).
// Everyone else, and any request where something goes wrong, gets the normal page untouched.

import { resolveId } from "./js/catalog.js";
import { collectionById } from "./js/collections.js";
import { normalise } from "./js/omdb.js";
import { rpc } from "./js/cloud.js";
import { filmHead, collectionHead, listHead, renderHead } from "./js/page-head.js";

export const config = { matcher: ["/movie.html", "/collections.html", "/list.html"] };

const BOTS = /facebookexternalhit|facebot|whatsapp|telegrambot|twitterbot|slackbot|discordbot|linkedinbot|skypeuripreview|pinterest|redditbot|embedly|vkshare|viber|snapchat|googlebot|google-inspectiontool|bingbot|duckduckbot|applebot|yandexbot|baiduspider|slurp/i;

const passThrough = () => new Response(null, { headers: { "x-middleware-next": "1" } });

const json = (url) => fetch(url).then((r) => (r.ok ? r.json() : null)).catch(() => null);

async function findTitle(id, origin) {
    const saved = await json(`${origin}/data/titles.json`);
    if (saved?.titles?.[id]) return saved.titles[id];
    const film = await json(`${origin}/data/films/${id}.json`);
    if (film) return film;
    const raw = await json(`https://www.omdbapi.com/?apikey=41bcba27&i=${id}`);
    return raw && raw.Response !== "False" ? normalise(raw) : null;
}

async function headFor(url) {
    if (url.pathname === "/collections.html") {
        const collection = collectionById(url.searchParams.get("c"));
        return collection ? collectionHead(collection) : null;
    }
    if (url.pathname === "/list.html") {
        const list = await rpc("mn_list_get", { p_id: url.searchParams.get("l") || "" });
        return list ? listHead(list) : null;
    }
    const id = resolveId(url.searchParams.get("id"), url.searchParams.get("type"));
    const title = id ? await findTitle(id, url.origin) : null;
    return title ? filmHead(title) : null;
}

export default async function middleware(request) {
    try {
        if (!BOTS.test(request.headers.get("user-agent") || "")) return passThrough();
        const url = new URL(request.url);
        const [head, page] = await Promise.all([headFor(url), fetch(`${url.origin}${url.pathname}`)]);
        if (!head || !page.ok) return passThrough();
        return new Response(renderHead(await page.text(), head), {
            headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=3600" },
        });
    } catch {
        return passThrough();
    }
}
