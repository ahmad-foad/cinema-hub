# Movie Night

**Films worth your evening.** A hand-picked screening room for films and series: titles grouped by the feeling they leave you with, every rating in one place, and trailers that dim the lights like a real cinema.

**Live:** https://cinema-hub-beta.vercel.app

![Movie Night home page](images/readme-home.jpg)

## Features

- **Shelves by mood:** "Lights off", "Other worlds", "Crime & consequence" and more, instead of plain genre lists.
- **Pick for me:** answer two questions (how much time, what mood) and get one title, revealed with its poster lit up.
- **Every rating at a glance:** IMDb, Rotten Tomatoes and Metacritic on each title.
- **Cast and people pages:** the full billed cast with photos and characters; every actor and director has a page with their biography, life dates, best-known work and full filmography (from Wikipedia and Wikidata). Anyone without a Wikipedia article still gets a short biography written from their credits.
- **Lights-down trailers:** the page dims around the trailer like a cinema.
- **Accounts, watch history and a watchlist:** save titles for later; "Your list" appears first on the home page.
- **Search anywhere:** press `/` or `Ctrl/Cmd + K`.
- **Share:** one tap opens your phone's share sheet; links show the film's own poster in WhatsApp, Telegram and iMessage.
- **Installable:** add it to your home screen and it opens like an app, with a friendly offline page.
- **Dark and light themes,** reduced-motion support, and 100 Lighthouse scores for accessibility and SEO.

## How it works

A static site (HTML, CSS and vanilla JavaScript modules, no build step) hosted on Vercel.

| Part | Where |
|---|---|
| Curated titles, shelves and trailers | `js/catalog.js` |
| Film data (OMDb API) with caching | `js/omdb.js` |
| Saved data for featured titles | `data/titles.json`, refreshed every night by a GitHub Action (`.github/workflows/refresh-titles.yml`) |
| Film-specific link previews for chat apps | `middleware.js` (Vercel Routing Middleware) |
| Accounts, history and watchlist | `js/auth.js` (stored in the visitor's browser) |
| Install support and offline page | `manifest.webmanifest`, `sw.js`, `offline.html` |

Accounts live in each visitor's browser, so they don't sync between devices.

## Run it locally

Any static file server works, for example:

```bash
python -m http.server 5173
```

Then open http://localhost:5173. To refresh the saved film data by hand:

```bash
node scripts/build-titles.mjs
```

## Credits

Made by Ahmed Fouad. Film data from [OMDb](https://www.omdbapi.com/).
