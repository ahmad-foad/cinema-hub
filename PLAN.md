# Movie Night — upgrade plan (overnight run, 12 Dec 2026)

Rules for every phase: only add, never remove. Pick for me, the watchlist, Share, the PWA,
link previews, private contacts, the Discord link and the Movie Night name all stay as they are.
Each phase is tested on its own (desktop and mobile, dark and light, no console errors,
old features re-checked), then pushed.

Research note: Letterboxd and Trakt block automated readers, so their features below come from
how those sites are widely known to work. JustWatch was read directly.

Already on the site (so not in this plan): trailers (played inside the page, or a YouTube search
as a fallback), "/" and Ctrl+K search, and profile stats.

## Phase 1: Rate and log ("I've seen it")
- **Why:** It's the heart of Letterboxd. The watchlist is "films I want to see", and this is the other half:
  "films I've seen, and what I thought".
- **What:** a "Seen it" button on each film page opens a small card where you give 1–5 stars, add an
  optional one-line note, and save. You can change or remove it later. The profile gets a "Your diary"
  section with your stars, and an "Average rating" figure.
- **Files:** js/auth.js (diary storage), movie.html, js/pages/movie.js, css/movie.css, profile.html,
  js/pages/profile.js, css/pages.css.
- **Test:** signed out, the button sends you to sign in and back. Signed in, rate, change, remove,
  and confirm the diary on the profile. Save still works next to it.

## Phase 2: Where to watch
- **Why:** JustWatch's whole idea: "I want to watch it, so where is it streaming?"
- **What:** a "Where to watch" button on each film page that opens a JustWatch search for that title.
  No key needed.
- **Files:** movie.html, js/pages/movie.js.
- **Test:** the link opens JustWatch with the right title, and the buttons still wrap well on mobile.

## Phase 3: "Because you saved…" and "Recently viewed" on home
- **Why:** Netflix and TMDB-style personal rows. The home page starts to feel like yours.
- **What:** signed-in visitors get a "Because you saved *X*" row (films from the same shelves as the
  last title they saved) and a "Recently viewed" row (from their history). Nobody signed in sees no change.
- **Files:** js/pages/home.js.
- **Test:** signed out, home looks the same as before. Signed in with saves and history, both rows
  appear with no duplicates of the saved title.

## Phase 4: A proper 404 page
- **Why:** every polished site has one. Right now a broken link shows Vercel's plain error page.
- **What:** 404.html in the Movie Night style ("This reel is missing"), with a way home and to search.
- **Files:** 404.html (Vercel serves it automatically for missing pages).
- **Test:** an unknown URL locally and live shows the page with a 404 status.

## Progress
(filled in as phases ship)
