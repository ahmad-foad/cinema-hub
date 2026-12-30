// node --test scripts/test-import.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";
import { parseCSV, unzip, readExport, pickMatch } from "../js/import.js";

function zip(files) {
    const parts = [], dir = [];
    let at = 0;
    for (const [name, text] of Object.entries(files)) {
        const n = Buffer.from(name), raw = Buffer.from(text), data = deflateRawSync(raw);
        const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(8, 8); local.writeUInt16LE(n.length, 26);
        const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42);
        parts.push(local, n, data); dir.push(c, n); at += 30 + n.length + data.length;
    }
    const d = Buffer.concat(dir), end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(dir.length / 2, 10); end.writeUInt32LE(d.length, 12); end.writeUInt32LE(at, 16);
    return Buffer.concat([...parts, d, end]);
}
const file = (name, content) => new File([content], name);

test("CSV: quotes, commas and line breaks inside a cell", () => {
    assert.deepEqual(parseCSV('\uFEFFName,Review\r\n"Crouching Tiger, Hidden Dragon","He said ""wow""\nTwice"\r\nHeat,\r\n'),
        [{ Name: "Crouching Tiger, Hidden Dragon", Review: 'He said "wow"\nTwice' }, { Name: "Heat", Review: "" }]);
    assert.deepEqual(parseCSV(""), []);
});

test("a Letterboxd ZIP: stars, dates and words from the right lists", async () => {
    const z = zip({
        "ratings.csv": "Date,Name,Year,Letterboxd URI,Rating\n2024-01-01,Heat,1995,x,4.5\n2024-01-01,Crash,2004,x,0.5\n",
        "diary.csv": "Date,Name,Year,Letterboxd URI,Rating,Rewatch,Tags,Watched Date\n2024-03-02,Heat,1995,x,4,,,2024-03-01\n2024-04-02,Yi Yi,2000,x,5,,,2024-04-01\n2024-04-02,Jaws,1975,x,,,,2024-04-01\n",
        "reviews.csv": "Date,Name,Year,Letterboxd URI,Rating,Rewatch,Review,Tags,Watched Date\n2024-03-02,Heat,1995,x,4,,\"<b>Best</b> diner &amp; coffee\",,2024-03-01\n",
        "watched.csv": "Date,Name,Year,Letterboxd URI\n2024-01-01,Heat,1995,x\n2024-01-01,Jaws,1975,x\n",
        "watchlist.csv": "Date,Name,Year,Letterboxd URI\n2024-01-01,Ran,1985,x\n",
        "deleted/diary.csv": "Date,Name,Year,Letterboxd URI,Rating,Rewatch,Tags,Watched Date\n2024-03-02,Cats,2019,x,5,,,2024-03-01\n",
    });
    const got = await readExport([file("letterboxd-me.zip", z)]);
    assert.equal(got.from, "Letterboxd");
    const heat = got.rated.find((r) => r.title === "Heat");
    assert.deepEqual([heat.rating, heat.note, heat.at.slice(0, 10)], [5, "Best diner & coffee", "2024-03-01"]);
    assert.equal(got.rated.find((r) => r.title === "Crash").rating, 1);
    assert.equal(got.rated.length, 3); // Yi Yi was only rated in the diary; the deleted entry stays deleted
    assert.equal(got.unrated, 1);
    assert.deepEqual(got.saved, [{ id: null, title: "Ran", year: "1985" }]);
});

test("an IMDb file: ten becomes five, episodes are left out, a watchlist is only saved", async () => {
    const ratings = "Const,Your Rating,Date Rated,Title,Original Title,URL,Title Type,IMDb Rating,Runtime (mins),Year,Genres,Num Votes,Release Date,Directors\ntt0113277,7,2023-05-06,Heat,Heat,u,Movie,8.3,170,1995,\"Crime, Drama\",1,1995-12-15,Michael Mann\ntt0959621,10,2023-05-06,Pilot,Pilot,u,TV Episode,9,58,2008,Drama,1,2008-01-20,Vince Gilligan\n";
    const watchlist = "Position,Const,Created,Modified,Description,Title,Original Title,URL,Title Type,IMDb Rating,Runtime (mins),Year,Genres,Num Votes,Release Date,Directors,Your Rating,Date Rated\n1,tt0089881,2023-01-01,2023-01-01,,Ran,Ran,u,Movie,8.2,162,1985,Drama,1,1985-06-01,Akira Kurosawa,,\n";
    const got = await readExport([file("ratings.csv", ratings), file("watchlist.csv", watchlist)]);
    assert.equal(got.rated.length, 1);
    assert.equal(got.rated[0].rating, 4);
    assert.deepEqual(got.rated[0].film, { title: "Heat", year: "1995", type: "movie", runtime: 170, genres: ["Crime", "Drama"], director: ["Michael Mann"], imdb: 8.3 });
    assert.equal(got.other, 1);
    assert.equal(got.saved[0].id, "tt0089881");
});

test("our own download can come back in", async () => {
    const got = await readExport([file("movie-night-me.json", JSON.stringify({ app: "Movie Night", diary: [{ id: "tt1", rating: 5, note: "x", at: "2026-01-02T00:00:00Z" }, { id: "<b>", rating: 5 }], watchlist: [{ id: "tt2" }] }))]);
    assert.deepEqual([got.rated.length, got.saved.length], [1, 1]);
});

test("other files are refused", async () => {
    await assert.rejects(readExport([file("notes.csv", "a,b\n1,2\n")]), /unknown_file/);
    await assert.rejects(readExport([file("photo.zip", "not a zip at all, really not one")]), /unknown_file/);
});

test("same name: the right year wins, then the better known film, and never a wrong year", () => {
    const parasites = [{ id: "old", years: [1982], links: 10 }, { id: "new", years: [2019, 2020], links: 83 }, { id: "tiny", years: [2019], links: 1 }];
    assert.equal(pickMatch({ year: "2019" }, parasites).id, "new");
    assert.equal(pickMatch({ year: "1983" }, parasites).id, "old");
    assert.equal(pickMatch({ year: "2001" }, parasites), null);
});
