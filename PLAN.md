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

## Progress (morning summary)
| Phase | Status | Commit |
| --- | --- | --- |
| 1. Rate and log ("Seen it" + diary) | Live | 9e27df9 |
| 2. Where to watch (JustWatch) | Live | d584758 |
| 3. Because you saved / Recently viewed | Live | ffa26e0 |
| 4. 404 page | Live | see git log |

**Checked for each phase:**
- Desktop and mobile, dark and light themes, no console errors.
- Save, Share, Pick for me and the signed-out sign-in redirect all still work.
- Signed-out visitors see the home page exactly as before.

**Fixed along the way:** the rating card first saved on the dialog's "close" event, which this browser didn't always
fire. It now saves the moment you press Save.

**Test data:** the temporary test account (diary_test_viewer) was removed from this browser afterwards.

**Ideas for next time:**
- Accounts that sync across devices, so the watchlist and diary follow you from phone to computer.
- (Done 12 Dec: "Your year in film" share card on the profile.)

## Later upgrades (12–13 Dec)
| Upgrade | Status | Commit |
| --- | --- | --- |
| "Your year in film" share card on the profile | Live | 43c51ce |
| Accounts sync across devices (Supabase) | Live | 0fd41c8, 145a9ee |
| Top 250 page: our own ranking, progress bar, ticks, filters, home card | Live | fe14ee8 |
| Top 250 rank chip on film pages, "Surprise me", fixes | Live | e0c0ab1 |
| Pick for me: 8 moods, Top 250 in the pool, skips seen films, Save, "why this pick" | Live | 212dbd0 |
| Top 250 share card ("87 of 250 seen", dot grid, best-ranked posters) | Live | a2b1860 |
| Film pages: "More from <director>" and "Also in the Top 250"; no more random "If you liked this" | Live | d6da0cc |
| Pick for me: "Only from my list", and never a seen film while an unseen one fits | Live | 2165c31 |
| Profile: "Your taste" (top genres, decade, director, you vs IMDb) | Live | 2a067af |
| Cast row on film pages, and a page for every actor and director (photo, life dates, biography, Known for, full filmography with your ratings and Top 250 ranks) | Live | see git log |

**Notes:**
- The Top 250 is re-ranked every Monday (GitHub Action "Refresh Top 250"), about 300 OMDb requests. If OMDb's
  daily limit runs out mid-way, the job stops and keeps last week's list instead of publishing a thin one.
- Each Top 250 film has a saved copy in data/films/, so opening those films never uses OMDb.
- Lighthouse on the Top 250 page (local, simulated slow phone): performance 89, layout shift 0, best practices 100, SEO 100.

## The five upgrades, and Pick for me first (29–30 Dec)
| Upgrade | Status | Commit |
| --- | --- | --- |
| Pick for me, rebuilt: on every page, three questions, hand-tagged moods, learns from your ratings, trailer inside, nudges | Live | 52385d3 |
| A playable trailer for every Top 250 film (check: `node scripts/check-trailers.mjs`) | Live | affbd3b |
| Your year in film as a full-screen recap; in January it opens on the year that just ended | Live | 65002a9 |
| Found on search: sitemap.xml, robots.txt, title, description and structured data per film and collection | Live | 38200a4 |
| About page: what the site is for, what it keeps about you, credit for every source | Live | 38200a4 |
| Collections: 14, in order, with a mood and your progress; on the home page and film pages | Live | 38200a4 |

**Notes:**
- IMDb scores are left out of the structured data on purpose: Google's rules don't allow ratings taken from other sites.
- To add a collection, edit js/collections.js, then run build-titles.mjs, build-sitemap.mjs and test-collections.mjs.
- Google finds a sitemap faster if the site's owner adds it in Google Search Console.

## Six more (30 Dec)
| Upgrade | Status | Commit |
| --- | --- | --- |
| Watch party: 2 to 5 films, one link, votes without an account, a shared reveal | Live | ea443d1 |
| Account safety: recovery code, forgot password, change password, download, delete | Live | 797137e |
| Import from Letterboxd (ZIP) and IMDb (CSV), with a preview | Live | 797137e |
| New and worth seeing: recent films, refreshed every night | Live | 44aa34e |
| Lists to make and share, with a picture and link previews | Live | 4c638dd |
| Seven more collections (21 in all): Villeneuve, Fincher, Pixar, Ghibli beyond Miyazaki, three themes | Live | see git log |

**The database step:** `supabase/upgrade-2.sql` was run on 30 Dec; everything is switched on.

**Saved for later:** follow a friend and see their diary (needs a decision on who can see what).

## Film cursors (1 Jan 2027)
| Upgrade | Status | Commit |
| --- | --- | --- |
| Over a poster the mouse becomes something from that film; a gold ring everywhere else; on/off at the foot of every page | Live | see git log |

- To give a film its own cursor, add its IMDb id to `own` in js/film-motifs.js, then run test-motifs.mjs. All other films get one that suits their kind.
- Off by default on devices set to show less motion, and never on touch screens.
