// node --test scripts/test-year.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { diaryYears, recapYear, yearSummary } from "../js/year.js";

const film = (id, extra = {}) => ({ id, title: id, type: "movie", runtime: "120 min", genres: ["Drama"], director: ["Ann"], ...extra });
const seen = (id, rating, at, note) => ({ id, rating, at, note });
const titles = [film("a"), film("b"), film("c", { director: ["Bo"], genres: ["Crime"] }), film("s", { type: "series", runtime: "50 min", director: [] })];
const diary = [
    seen("a", 5, "2026-03-10T12:00:00", "wow"), seen("b", 3, "2026-03-11T12:00:00"),
    seen("s", 4, "2026-07-01T12:00:00"), seen("c", 2, "2027-01-02T12:00:00"),
];

test("years, newest first", () => assert.deepEqual(diaryYears(diary), [2027, 2026]));

test("January looks back at the year that just ended", () => {
    assert.equal(recapYear(diary, new Date(2027, 0, 1)), 2026);
    assert.equal(recapYear(diary, new Date(2027, 1, 1)), 2027);
    assert.equal(recapYear(diary, new Date(2026, 11, 31)), 2026);
});
test("falls back to the latest year with entries, or null", () => {
    assert.equal(recapYear(diary, new Date(2029, 5, 1)), 2027);
    assert.equal(recapYear([], new Date(2027, 0, 1)), null);
});
test("a year never borrows another year's films", () => {
    assert.equal(yearSummary(diary, titles, 2026).count, 3);
    assert.equal(yearSummary(diary, titles, 2027).count, 1);
    assert.equal(yearSummary(diary, titles, 2025).count, 0);
    assert.equal(yearSummary(diary, titles, 2025).best, null);
});
test("the numbers", () => {
    const s = yearSummary(diary, titles, 2026);
    assert.equal(s.hours, 4); // series don't count towards hours of film
    assert.equal(s.average, 4);
    assert.deepEqual(s.genres[0], { name: "Drama", count: 3 });
    assert.equal(s.director.name, "Ann");
    assert.equal(s.busiest, 2);
    assert.equal(s.best.title.id, "a");
    assert.equal(s.best.note, "wow");
});
test("a tie for best goes to the one with a note", () => {
    const tied = [seen("a", 5, "2026-01-01T12:00:00", "loved it"), seen("b", 5, "2026-09-01T12:00:00")];
    assert.equal(yearSummary(tied, titles, 2026).best.title.id, "a");
});
test("one film by someone isn't a favourite director", () => assert.equal(yearSummary(diary, titles, 2027).director, null));
test("a title we couldn't load is left out", () => assert.equal(yearSummary(diary, titles.slice(1), 2026).count, 2));
