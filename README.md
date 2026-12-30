# Movie Night

**Films worth your evening.** A hand-picked screening room for films and series: titles grouped by the feeling they leave you with, every rating in one place, and trailers that dim the lights like a real cinema.

**Live:** https://cinema-hub-beta.vercel.app

![Movie Night home page](images/readme-home.jpg)

## Features

- **Shelves by mood:** "Lights off", "Other worlds", "Crime & consequence" and more, instead of plain genre lists.
- **Pick for me:** three quick questions (who, how long, what mood) and one title, with the reasons it was picked, its trailer and the time you'd finish.
- **Watch party:** choose a few films, send one link, let friends vote without an account, and reveal the winner together.
- **New and worth seeing:** recent films people like, refreshed every night.
- **Lists:** make your own, share them with a link or a picture.
- **Bring your history:** import ratings and watchlist from Letterboxd or IMDb.
- **Collections:** every Nolan film, all of Miyazaki, whole trilogies, in the order they came out, with your progress.
- **The Top 250:** our own ranking, with filters and ticks for what you've seen.
- **A diary and your year in film:** rate what you watch, then tap through your year as a full-screen recap.
- **Every rating at a glance:** IMDb, Rotten Tomatoes and Metacritic on each title.
- **Cast and people pages:** the full billed cast with photos and characters; every actor and director has a page with their biography, life dates, best-known work and full filmography (from Wikipedia and Wikidata). Anyone without a Wikipedia article still gets a short biography written from their credits.
- **Lights-down trailers:** the page dims around the trailer like a cinema.
- **Your account, your call:** a recovery code instead of an email address, and one button each to download or delete everything.
- **Accounts, watch history and a watchlist:** save titles for later; "Your list" appears first on the home page, and follows you to every device.
- **Search anywhere:** press `/` or `Ctrl/Cmd + K`.
- **Share:** one tap opens your phone's share sheet; links show the film's own poster in WhatsApp, Telegram and iMessage.
- **Installable:** add it to your home screen and it opens like an app, with a friendly offline page.
- **Dark and light themes,** reduced-motion support, and 100 Lighthouse scores for accessibility and SEO.

## How it works

A static site (HTML, CSS and vanilla JavaScript modules, no build step) hosted on Vercel.

| Part | Where |
|---|---|
| Curated titles and shelves | `js/catalog.js` |
| Film data (OMDb API) with caching | `js/omdb.js` |
| Saved data for featured titles | `data/titles.json`, refreshed every night by a GitHub Action (`.github/workflows/refresh-titles.yml`) |
| Trailers | `js/trailers.js`, checked with `scripts/check-trailers.mjs` |
| Collections | `js/collections.js` |
| Title, description and structured data per page | `js/page-head.js`, and `middleware.js` for chat apps and search engines |
| Sitemap | `sitemap.xml`, built by `scripts/build-sitemap.mjs` |
| Accounts, history and watchlist | `js/auth.js` in the browser, synced between devices by `js/sync.js` (Supabase) |
| Votes, lists and recovery codes | `js/cloud.js`, `js/pages/party.js`, `js/pages/list.js`, with the database side in `supabase/upgrade-2.sql` |
| Import | `js/import.js` |
| New films | `data/new.json`, found every night by `scripts/build-new.mjs` |
| Install support and offline page | `manifest.webmanifest`, `sw.js`, `offline.html` |

## Run it locally

Any static file server works, for example:

```bash
python -m http.server 5173
```

Then open http://localhost:5173. To refresh the saved film data by hand:

```bash
node scripts/build-new.mjs
node scripts/build-titles.mjs
node scripts/build-sitemap.mjs
```

To run the tests (Node 22):

```bash
node --test scripts/test-*.mjs
```

## Credits

Made by Ahmed Fouad. Film data from [OMDb](https://www.omdbapi.com/); life stories and photos from [Wikipedia](https://www.wikipedia.org/) and [Wikidata](https://www.wikidata.org/).
