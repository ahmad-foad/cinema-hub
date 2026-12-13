// "My year in film": draws a 1080x1350 share card from your diary.
//
// Interface:
//   yearSummary(entries, titles, year) -> { year, count, average, hours, genre, top }   (pure)
//   drawYearCard({ name, summary })     -> Promise<Blob>  (JPEG)
//   Also shared with the other share cards: drawBackdrop, loadImage, roundRect, fitText, the size and palette.

import { posterAt } from "../omdb.js";

export const W = 1080;
export const H = 1350;
export const AMBER = "#f2b44c";
export const INK = "#f3efe7";
export const INK_2 = "rgba(243,239,231,0.68)";
export const SERIF = '"Instrument Serif", Georgia, serif';
export const SANS = 'system-ui, "Segoe UI", Roboto, sans-serif';

// Entries from this year; if none yet, everything you've rated.
export function yearSummary(entries, titles, year = new Date().getFullYear()) {
    const thisYear = entries.filter((e) => new Date(e.at).getFullYear() === year);
    const pool = thisYear.length ? thisYear : entries;
    const byId = Object.fromEntries(titles.map((t) => [t.id, t]));
    const rated = pool.filter((e) => byId[e.id]);
    const average = rated.reduce((s, e) => s + e.rating, 0) / (rated.length || 1);
    const minutes = rated
        .map((e) => byId[e.id])
        .filter((t) => t.type === "movie")
        .reduce((s, t) => s + (parseInt(t.runtime, 10) || 0), 0);
    const genres = {};
    rated.forEach((e) => byId[e.id].genres?.forEach((g) => { genres[g] = (genres[g] || 0) + 1; }));
    const genre = Object.entries(genres).sort((a, b) => b[1] - a[1])[0]?.[0] || "—";
    const top = [...rated]
        .sort((a, b) => b.rating - a.rating || new Date(b.at) - new Date(a.at))
        .slice(0, 4)
        .map((e) => ({ title: byId[e.id], rating: e.rating }));
    return { year, count: rated.length, average, hours: Math.round(minutes / 60), genre, top };
}

export function loadImage(src) {
    return new Promise((resolve) => {
        if (!src) return resolve(null);
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = src;
    });
}

export function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
}

export function fitText(ctx, text, maxWidth) {
    if (ctx.measureText(text).width <= maxWidth) return text;
    let t = text;
    while (t.length > 1 && ctx.measureText(`${t}…`).width > maxWidth) t = t.slice(0, -1);
    return `${t.trimEnd()}…`;
}

// Shared by every share card: the dark room, the projector glow and the Movie Night mark.
export function drawBackdrop(ctx) {
    // Room: near-black with a warm projector glow.
    ctx.fillStyle = "#08090c";
    ctx.fillRect(0, 0, W, H);
    const glow = ctx.createRadialGradient(W * 0.82, 0, 0, W * 0.82, 0, W * 0.95);
    glow.addColorStop(0, "rgba(242,180,76,0.32)");
    glow.addColorStop(1, "rgba(242,180,76,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // Brand.
    ctx.fillStyle = AMBER;
    ctx.shadowColor = AMBER;
    ctx.shadowBlur = 24;
    ctx.beginPath();
    ctx.arc(92, 100, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.textBaseline = "middle";
    ctx.font = `44px ${SERIF}`;
    ctx.fillStyle = INK;
    ctx.fillText("Movie", 120, 102);
    ctx.font = `italic 44px ${SERIF}`;
    ctx.fillStyle = AMBER;
    ctx.fillText("Night", 120 + ctx.measureText("Movie ").width + 4, 102);
}

export async function drawYearCard({ name, summary }) {
    await Promise.all([
        document.fonts?.load(`110px ${SERIF}`),
        document.fonts?.load(`italic 110px ${SERIF}`),
    ]).catch(() => {});
    const posters = await Promise.all(summary.top.map(({ title }) => loadImage(posterAt(title.poster, 400))));

    const canvas = Object.assign(document.createElement("canvas"), { width: W, height: H });
    const ctx = canvas.getContext("2d");

    drawBackdrop(ctx);

    // Headline.
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = INK_2;
    ctx.font = `600 26px ${SANS}`;
    ctx.letterSpacing = "6px";
    ctx.fillText(`${name.toUpperCase()}’S`, 80, 250);
    ctx.letterSpacing = "0px";
    ctx.fillStyle = INK;
    ctx.font = `128px ${SERIF}`;
    ctx.fillText(String(summary.year), 74, 372);
    ctx.font = `italic 128px ${SERIF}`;
    ctx.fillStyle = AMBER;
    ctx.fillText("in film", 74 + ctx.measureText(`${summary.year} `).width + 30, 372);

    // Numbers.
    const stats = [
        [String(summary.count), summary.count === 1 ? "title rated" : "titles rated"],
        [`${summary.average.toFixed(1)}★`, "average"],
        [String(summary.hours), summary.hours === 1 ? "hour of film" : "hours of film"],
        [summary.genre, "top genre"],
    ];
    const colW = (W - 160) / 4;
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(80, 440);
    ctx.lineTo(W - 80, 440);
    ctx.stroke();
    stats.forEach(([value, label], i) => {
        const x = 80 + i * colW;
        ctx.fillStyle = INK;
        ctx.font = `76px ${SERIF}`;
        ctx.fillText(fitText(ctx, value, colW - 20), x, 535);
        ctx.fillStyle = INK_2;
        ctx.font = `500 24px ${SANS}`;
        ctx.fillText(label, x, 578);
    });

    // Your top films.
    ctx.fillStyle = INK_2;
    ctx.font = `600 22px ${SANS}`;
    ctx.letterSpacing = "5px";
    ctx.fillText("YOUR TOP FILMS", 80, 680);
    ctx.letterSpacing = "0px";

    const gap = 28;
    const pw = (W - 160 - gap * 3) / 4;
    const ph = pw * 1.48;
    summary.top.forEach(({ title, rating }, i) => {
        const x = 80 + i * (pw + gap);
        const y = 712;
        ctx.save();
        ctx.shadowColor = "rgba(0,0,0,0.7)";
        ctx.shadowBlur = 40;
        ctx.shadowOffsetY = 18;
        roundRect(ctx, x, y, pw, ph, 18);
        ctx.fillStyle = "#1a1d24";
        ctx.fill();
        ctx.restore();
        ctx.save();
        roundRect(ctx, x, y, pw, ph, 18);
        ctx.clip();
        const img = posters[i];
        if (img) {
            // Cover-fit the poster into the frame.
            const scale = Math.max(pw / img.width, ph / img.height);
            const dw = img.width * scale;
            const dh = img.height * scale;
            ctx.drawImage(img, x + (pw - dw) / 2, y + (ph - dh) / 2, dw, dh);
        } else {
            ctx.fillStyle = INK_2;
            ctx.font = `30px ${SERIF}`;
            ctx.fillText(fitText(ctx, title.title, pw - 30), x + 15, y + ph / 2);
        }
        ctx.restore();
        ctx.fillStyle = INK;
        ctx.font = `600 24px ${SANS}`;
        ctx.fillText(fitText(ctx, title.title, pw), x, y + ph + 44);
        ctx.fillStyle = AMBER;
        ctx.font = `26px ${SANS}`;
        ctx.fillText("★".repeat(rating) + "☆".repeat(5 - rating), x, y + ph + 82);
    });

    // Footer.
    ctx.fillStyle = INK_2;
    ctx.font = `500 24px ${SANS}`;
    ctx.fillText("Rated on Movie Night", 80, H - 70);
    ctx.textAlign = "right";
    ctx.fillStyle = AMBER;
    ctx.fillText("cinema-hub-beta.vercel.app", W - 80, H - 70);

    return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
}
