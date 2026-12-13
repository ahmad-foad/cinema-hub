// Person page: an actor or director. Photo, life dates, biography, best-known titles and every credit.
// When Wikipedia has no biography, the page writes a short one from the facts, so it is never empty.
import { getPerson, worksOf, matchWorks, imdbOf, findPerson, photoAt } from "../people.js";
import { loadTop } from "../top-list.js";
import { paletteOf, setAmbient } from "../ambient.js";
import { bindCards, escape } from "../ui/cards.js";
import { shelfHTML, mountShelf } from "../ui/shelf.js";
import { mountChrome } from "../ui/chrome.js";

mountChrome();

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const FIRST_ROWS = 24;

if (document.referrer && new URL(document.referrer).origin === location.origin) {
    $("back-link").addEventListener("click", (event) => {
        if (history.length > 1) {
            event.preventDefault();
            history.back();
        }
    });
}

/* ----- Dates ---------------------------------------------------------------- */

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const dateText = (d) => d && [d.day, d.month && MONTHS[d.month - 1], d.year].filter(Boolean).join(" ");

function ageAt(born, end) {
    if (!born?.year) return null;
    const now = new Date();
    const to = end || { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() };
    let age = to.year - born.year;
    if (born.month && to.month && (to.month < born.month || (to.month === born.month && born.day && to.day && to.day < born.day))) age--;
    return age >= 0 && age < 130 ? age : null;
}

/* ----- Top of the page ------------------------------------------------------ */

const initials = (name) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

function paintHead(p) {
    document.title = `${p.name} — Movie Night`;
    $("person-name").textContent = p.name;
    $("person-name").dataset.length = p.name.length > 22 ? "long" : "short";
    $("person-initials").textContent = initials(p.name);

    const life = p.born?.year ? (p.died?.year ? `${p.born.year}–${p.died.year}` : `Born ${p.born.year}`) : null;
    $("person-eyebrow").textContent = life || " ";
    $("person-tagline").textContent = cleanDescription(p.description) || "";

    const age = ageAt(p.born, p.died);
    // Each fact: the date (with age) on one line, the place under it.
    const fact = (date, extra, place) => (date || place
        ? `${escape(date || "")}${extra ? ` <span class="fact-age">${extra}</span>` : ""}${place ? `<span class="fact-place">${escape(place)}</span>` : ""}`
        : null);
    const facts = [
        ["Born", fact(dateText(p.born), !p.died && age != null ? `age ${age}` : "", p.birthPlace)],
        ["Died", p.died && fact(dateText(p.died), age != null ? `aged ${age}` : "", p.deathPlace)],
    ].filter(([, v]) => v);
    $("person-facts").innerHTML = facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("");
    if (p.died) $("person").classList.add("is-remembered");

    const frame = $("person-photo");
    if (p.photo) {
        const handed = frame.querySelector("img");
        if (handed) {
            // The cast card's small photo is already here: swap in the sharp one once it has decoded.
            handed.alt = `Portrait of ${p.name}`;
            const sharp = new Image();
            sharp.src = photoAt(p.photo, 500);
            sharp.decode().then(() => { handed.src = sharp.src; }).catch(() => {});
        } else {
            const img = new Image();
            img.alt = `Portrait of ${p.name}`;
            img.decoding = "async";
            img.src = photoAt(p.photo, 500);
            img.addEventListener("load", () => frame.classList.add("has-photo"), { once: true });
            img.addEventListener("error", () => img.remove(), { once: true });
            frame.append(img);
        }
        if (p.photoPage) {
            frame.insertAdjacentHTML("beforeend",
                `<figcaption><a href="${escape(p.photoPage)}" target="_blank" rel="noopener">Photo: Wikimedia Commons</a></figcaption>`);
        }
        paletteOf(photoAt(p.photo, 250)).then((palette) => palette && setAmbient(palette));
    }
    document.body.classList.add("is-ready");
}

// "American actor (1899–1957)" -> "American actor": the dates are already on the page.
const cleanDescription = (d) => d?.replace(/\s*\([^)]*\d{4}[^)]*\)\s*$/, "").replace(/^./, (c) => c.toUpperCase());

/* ----- Biography ------------------------------------------------------------- */

function paintBio(paragraphs, source) {
    if (!paragraphs.length) return;
    const section = $("person-bio");
    const text = $("bio-text");
    text.innerHTML = paragraphs.map((p) => `<p>${escape(p)}</p>`).join("");
    $("bio-source").innerHTML = source;
    section.hidden = false;

    const more = $("bio-more");
    const long = paragraphs.length > 2 || paragraphs.join(" ").length > 900;
    more.hidden = !long;
    text.classList.toggle("is-clamped", long);
    if (long && !more.dataset.wired) {
        more.dataset.wired = "1";
        more.addEventListener("click", () => {
            const open = text.classList.toggle("is-clamped") === false;
            more.setAttribute("aria-expanded", String(open));
            more.textContent = open ? "Show less" : "Read more";
        });
    }
}

const listOf = (items) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`);
const article = (word) => (/^[aeiou]/i.test(word) ? "an" : "a");

// No Wikipedia article: write a short, honest paragraph from what we do know.
function briefFor(p, works, top) {
    const sentences = [];
    const verb = p.died ? "was" : "is";
    // Keep the description's own capitals ("Iranian actor"); only a plain lowercase word was capitalised by us.
    const raw = p.description?.replace(/\s*\([^)]*\d{4}[^)]*\)\s*$/, "") || "";
    if (raw) sentences.push(`${p.name} ${verb} ${/^(the|a|an)\s/i.test(raw) ? raw : `${article(raw)} ${raw}`}.`);
    if (p.born) {
        let s = `Born ${dateText(p.born)}${p.birthPlace ? ` in ${p.birthPlace}` : ""}`;
        if (p.died) s += `, ${p.name.split(" ")[0]} died ${dateText(p.died)}${p.deathPlace ? ` in ${p.deathPlace}` : ""}${ageAt(p.born, p.died) != null ? ` at ${ageAt(p.born, p.died)}` : ""}`;
        sentences.push(`${s}.`);
    }
    if (works?.length) {
        const famous = [...works].sort((a, b) => b.fame - a.fame).slice(0, 3).map((w) => `${w.title}${w.year ? ` (${w.year})` : ""}`);
        const years = works.map((w) => w.year).filter(Boolean);
        const span = years.length > 1 && Math.min(...years) !== Math.max(...years) ? ` from ${Math.min(...years)} to ${Math.max(...years)}` : "";
        sentences.push(works.length === 1
            ? `On screen in ${famous[0]}.`
            : `${works.length} screen credits${span}, best known for ${listOf(famous)}.`);
        const ranked = works.map((w) => ({ w, r: top.get(w.imdb) })).filter((x) => x.r).sort((a, b) => a.r - b.r);
        if (ranked.length) {
            sentences.push(ranked.length === 1
                ? `${ranked[0].w.title} is #${ranked[0].r} in the Movie Night Top 250.`
                : `${ranked.length} of their films are in the Movie Night Top 250, led by ${ranked[0].w.title} at #${ranked[0].r}.`);
        }
    }
    return sentences.length ? [sentences.join(" ")] : [];
}

/* ----- Known for and filmography --------------------------------------------- */

function paintStats(works, top) {
    const seen = works.filter((w) => w.imdb && window.Auth?.getEntry?.(w.imdb)).length;
    const ranked = works.filter((w) => top.has(w.imdb)).length;
    const parts = [`<strong>${works.length}</strong> title${works.length === 1 ? "" : "s"}`];
    if (ranked) parts.push(`<strong>${ranked}</strong> in the Top 250`);
    if (window.Auth?.currentUser?.()) parts.push(`you’ve seen <strong>${seen}</strong>`);
    $("person-stats").innerHTML = parts.join(" · ");
    $("person-stats").hidden = !works.length;
}

function paintKnownFor(works, name) {
    const best = [...works].sort((a, b) => b.fame - a.fame).map((w) => w.imdb).filter(Boolean).slice(0, 10);
    if (best.length < 3) return;
    const container = $("known-for");
    container.innerHTML = shelfHTML({ id: "known", title: "Known for", note: `${name}’s most celebrated work`, ids: best });
    bindCards(container, { ambient: false });
    mountShelf($("known"), best);
}

const FILTERS = [
    ["all", "All", () => true],
    ["movie", "Films", (w) => w.kind === "movie"],
    ["series", "Series", (w) => w.kind === "series"],
    ["director", "Directed", (w) => w.roles.includes("director")],
];

function rowHTML(w, top, previousYear) {
    const entry = w.imdb && window.Auth?.getEntry?.(w.imdb);
    const rank = top.get(w.imdb);
    const tags = [
        w.kind === "series" ? `<span class="work-tag">Series</span>` : "",
        w.roles.includes("director") ? `<span class="work-tag">${w.roles.includes("cast") ? "Directed &amp; acted" : "Directed"}</span>` : "",
        rank ? `<span class="work-tag is-top">★ #${rank}</span>` : "",
        entry ? `<span class="work-tag is-seen" aria-label="You rated it ${entry.rating} out of 5">You ${"★".repeat(entry.rating)}</span>` : "",
    ].join("");
    return `
        <li class="work${entry ? " is-seen" : ""}">
            <span class="work-year${w.year === previousYear ? " is-repeat" : ""}">${w.year || "—"}</span>
            <a class="work-title" href="${w.imdb ? `movie.html?id=${encodeURIComponent(w.imdb)}` : `movie.html?wd=${encodeURIComponent(w.wd)}`}">${escape(w.title)}</a>
            <span class="work-tags">${tags}</span>
        </li>`;
}

function paintWorks(works, top) {
    const list = $("works-list");
    const all = $("works-all");
    const filterBar = $("works-filter");
    let filter = "all";
    let expanded = false;

    const available = FILTERS.filter(([key, , test]) => key === "all" || (works.some(test) && !works.every(test)));
    filterBar.hidden = available.length < 2;
    filterBar.innerHTML = available.map(([key, text, test]) =>
        `<button type="button" data-filter="${key}" aria-pressed="${key === filter}">${text} <span>${works.filter(test).length}</span></button>`).join("");

    const render = () => {
        const test = FILTERS.find(([key]) => key === filter)[2];
        const shown = works.filter(test);
        const visible = expanded ? shown : shown.slice(0, FIRST_ROWS);
        list.innerHTML = visible.map((w, i) => rowHTML(w, top, visible[i - 1]?.year)).join("")
            || `<li class="works-empty">No titles here.</li>`;
        list.setAttribute("aria-busy", "false");
        all.hidden = shown.length <= FIRST_ROWS;
        all.textContent = expanded ? "Show fewer" : `Show all ${shown.length}`;
    };

    filterBar.onclick = (event) => {
        const button = event.target.closest("[data-filter]");
        if (!button) return;
        filter = button.dataset.filter;
        expanded = false;
        filterBar.querySelectorAll("[data-filter]").forEach((b) => b.setAttribute("aria-pressed", String(b === button)));
        render();
    };
    all.onclick = () => {
        expanded = !expanded;
        render();
        if (!expanded) $("person-works").scrollIntoView({ block: "start" });
    };
    render();
}

function worksFailed(retry) {
    const list = $("works-list");
    list.setAttribute("aria-busy", "false");
    list.innerHTML = `<li class="works-empty">The film list is slow to answer right now.
        <button class="person-more" type="button" id="works-retry">Try again</button></li>`;
    $("works-retry").addEventListener("click", retry, { once: true });
}

// IMDb ids for the titles that need one: the best-known (for posters) and any in the Top 250 or your diary.
async function linkImdb(qid, works, topList) {
    const diary = (window.Auth?.getDiary?.() || []).map((e) => e.id);
    const [matched, best] = await Promise.all([
        matchWorks(qid, [...topList.map((f) => f.id), ...diary]).catch(() => ({})),
        Promise.all([...works].sort((a, b) => b.fame - a.fame).slice(0, 10).map(async (w) => [w.wd, await imdbOf(w.wd)])),
    ]);
    const ids = { ...Object.fromEntries(best), ...matched };
    works.forEach((w) => { w.imdb = ids[w.wd] || null; });
}

/* ----- Start ------------------------------------------------------------------ */

function notFound() {
    $("person-name").textContent = "Nobody by that name";
    $("person-tagline").textContent = "We couldn’t find this person. The link may be broken, or they aren’t in the film database yet.";
    $("person-works").hidden = true;
    document.body.classList.add("is-ready");
}

async function start() {
    let qid = params.get("id");
    if (!/^Q\d+$/.test(qid || "")) {
        qid = await findPerson(params.get("name"), params.get("film"));
        if (qid) history.replaceState(null, "", `person.html?id=${qid}`);
    }
    const person = await getPerson(qid);
    if (!person?.name) return notFound();
    paintHead(person);
    if (person.bio) {
        paintBio(person.bio.text.split("\n").filter(Boolean),
            `From <a href="${escape(person.bio.url)}" target="_blank" rel="noopener">Wikipedia</a>, the free encyclopedia`);
    }

    const topList = await loadTop();
    const top = new Map(topList.map((f) => [f.id, f.rank]));

    const loadWorks = async () => {
        $("works-list").setAttribute("aria-busy", "true");
        try {
            // One quiet retry: a single dropped request shouldn't cost the visitor the whole list.
            const works = await worksOf(person.id)
                .catch(() => new Promise((r) => setTimeout(r, 1200)).then(() => worksOf(person.id)));
            await linkImdb(person.id, works, topList);
            paintStats(works, top);
            paintKnownFor(works, person.name);
            paintWorks(works, top);
            if (!person.bio) paintBio(briefFor(person, works, top), "In brief, from their film credits on Wikidata");
            if (!works.length) $("person-works").hidden = true;
        } catch {
            if (!person.bio) paintBio(briefFor(person, null, top), "In brief, from Wikidata");
            worksFailed(loadWorks);
        }
    };
    loadWorks();
}

start();
