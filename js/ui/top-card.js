// "My Top 250": a 1080x1350 share card of how much of the list you've seen.
//
// Interface:
//   drawTopCard({ name, films, seen }) -> Promise<Blob>  (JPEG)
//     films: the ranked list from data/top250.json; seen: a Set of ids in your diary.
//
// The card: "87 of 250 seen", a progress bar, one dot per film (#1 top-left to #250 bottom-right,
// lit when seen), and the posters of the five highest-ranked films you've seen.

import { posterAt } from "../omdb.js";
import { W, H, AMBER, INK, INK_2, SERIF, SANS, drawBackdrop, loadImage, roundRect, fitText } from "./year-card.js";

const COLS = 25;

export async function drawTopCard({ name, films, seen }) {
    await Promise.all([
        document.fonts?.load(`110px ${SERIF}`),
        document.fonts?.load(`italic 110px ${SERIF}`),
    ]).catch(() => {});
    const best = films.filter((f) => seen.has(f.id)).sort((a, b) => a.rank - b.rank).slice(0, 5);
    const posters = await Promise.all(best.map((f) => loadImage(posterAt(f.poster, 400))));
    const count = films.filter((f) => seen.has(f.id)).length;
    const total = films.length;

    const canvas = Object.assign(document.createElement("canvas"), { width: W, height: H });
    const ctx = canvas.getContext("2d");
    drawBackdrop(ctx);
    ctx.textBaseline = "alphabetic";

    // Headline: "NAME'S TOP 250" then "87 of 250 seen".
    ctx.fillStyle = INK_2;
    ctx.font = `600 26px ${SANS}`;
    ctx.letterSpacing = "6px";
    ctx.fillText(`${name.toUpperCase()}’S TOP 250`, 80, 236);
    ctx.letterSpacing = "0px";
    ctx.fillStyle = INK;
    ctx.font = `176px ${SERIF}`;
    ctx.fillText(String(count), 72, 396);
    const numberWidth = ctx.measureText(String(count)).width;
    ctx.font = `italic 88px ${SERIF}`;
    ctx.fillStyle = AMBER;
    ctx.fillText(`of ${total} seen`, 72 + numberWidth + 24, 396);

    // Progress bar.
    const barY = 440;
    const barW = W - 160;
    roundRect(ctx, 80, barY, barW, 14, 7);
    ctx.fillStyle = "rgba(255,255,255,0.1)";
    ctx.fill();
    if (count) {
        ctx.save();
        ctx.shadowColor = AMBER;
        ctx.shadowBlur = 18;
        roundRect(ctx, 80, barY, Math.max(14, (barW * count) / total), 14, 7);
        ctx.fillStyle = AMBER;
        ctx.fill();
        ctx.restore();
    }
    ctx.fillStyle = INK_2;
    ctx.font = `500 24px ${SANS}`;
    ctx.fillText(`${Math.round((count / total) * 100)}% of the list`, 80, barY + 56);

    // One dot per film, in rank order.
    const top = 540;
    const cell = barW / COLS;
    const radius = cell * 0.3;
    films.slice().sort((a, b) => a.rank - b.rank).forEach((film, i) => {
        const cx = 80 + (i % COLS) * cell + cell / 2;
        const cy = top + Math.floor(i / COLS) * cell + cell / 2;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        if (seen.has(film.id)) {
            ctx.save();
            ctx.shadowColor = AMBER;
            ctx.shadowBlur = 12;
            ctx.fillStyle = AMBER;
            ctx.fill();
            ctx.restore();
        } else {
            ctx.fillStyle = "rgba(255,255,255,0.09)";
            ctx.fill();
        }
    });
    const dotsBottom = top + Math.ceil(total / COLS) * cell;
    ctx.fillStyle = INK_2;
    ctx.font = `500 22px ${SANS}`;
    ctx.fillText("Each dot is a film, from #1 to #250", 80, dotsBottom + 38);

    // The five highest-ranked films you've seen.
    if (best.length) {
        const gap = 22;
        const pw = (barW - gap * 4) / 5;
        const ph = pw * 1.48;
        const y = dotsBottom + 84;
        best.forEach((film, i) => {
            const x = 80 + i * (pw + gap);
            ctx.save();
            ctx.shadowColor = "rgba(0,0,0,0.7)";
            ctx.shadowBlur = 34;
            ctx.shadowOffsetY = 14;
            roundRect(ctx, x, y, pw, ph, 14);
            ctx.fillStyle = "#1a1d24";
            ctx.fill();
            ctx.restore();
            ctx.save();
            roundRect(ctx, x, y, pw, ph, 14);
            ctx.clip();
            const img = posters[i];
            if (img) {
                const scale = Math.max(pw / img.width, ph / img.height);
                ctx.drawImage(img, x + (pw - img.width * scale) / 2, y + (ph - img.height * scale) / 2,
                    img.width * scale, img.height * scale);
            } else {
                ctx.fillStyle = INK_2;
                ctx.font = `24px ${SERIF}`;
                ctx.fillText(fitText(ctx, film.title, pw - 20), x + 10, y + ph / 2);
            }
            // The rank, big and italic, over a soft shade at the bottom of the poster.
            const shade = ctx.createLinearGradient(0, y + ph * 0.5, 0, y + ph);
            shade.addColorStop(0, "rgba(0,0,0,0)");
            shade.addColorStop(1, "rgba(0,0,0,0.85)");
            ctx.fillStyle = shade;
            ctx.fillRect(x, y + ph * 0.5, pw, ph * 0.5);
            ctx.fillStyle = INK;
            ctx.font = `italic 64px ${SERIF}`;
            ctx.fillText(String(film.rank), x + 12, y + ph - 14);
            ctx.restore();
        });
    }

    // Footer.
    ctx.fillStyle = INK_2;
    ctx.font = `500 24px ${SANS}`;
    ctx.fillText("Tracked on Movie Night", 80, H - 70);
    ctx.textAlign = "right";
    ctx.fillStyle = AMBER;
    ctx.fillText("cinema-hub-beta.vercel.app/top250", W - 80, H - 70);

    return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
}
