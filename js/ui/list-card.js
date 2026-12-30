// A list as a picture: a 1080x1350 share card with its title and up to fifteen posters.
//
// Interface:
//   drawListCard({ title, by, films, total }) -> Promise<Blob>  (JPEG)
//     films: the first titles, with { title, poster }, in order; total: how many the whole list has

import { posterAt } from "../omdb.js";
import { W, H, AMBER, INK, INK_2, SERIF, SANS, drawBackdrop, loadImage, roundRect, fitText } from "./year-card.js";

const MAX = 15;
const GAP = 20;

// The number of columns that gives the biggest posters in the room there is.
function layout(count, width, height) {
    let best = null;
    for (let cols = 1; cols <= 5; cols++) {
        const rows = Math.ceil(count / cols);
        const w = Math.min((width - GAP * (cols - 1)) / cols, ((height - GAP * (rows - 1)) / rows) / 1.48);
        if (!best || w > best.w) best = { cols, w, h: w * 1.48 };
    }
    return best;
}

function twoLines(ctx, text, width) {
    const words = text.split(/\s+/);
    let first = words.shift();
    while (words.length && ctx.measureText(`${first} ${words[0]}`).width <= width) first += ` ${words.shift()}`;
    return [fitText(ctx, first, width), ...(words.length ? [fitText(ctx, words.join(" "), width)] : [])];
}

export async function drawListCard({ title, by, films, total }) {
    await document.fonts?.load(`92px ${SERIF}`).catch(() => {});
    const shown = films.slice(0, MAX);
    const posters = await Promise.all(shown.map((f) => loadImage(posterAt(f.poster, 500))));
    const canvas = Object.assign(document.createElement("canvas"), { width: W, height: H });
    const ctx = canvas.getContext("2d");
    drawBackdrop(ctx);
    ctx.textBaseline = "alphabetic";

    ctx.fillStyle = INK_2;
    ctx.font = `600 26px ${SANS}`;
    ctx.letterSpacing = "6px";
    ctx.fillText(fitText(ctx, by ? `A LIST BY ${by.toUpperCase()}` : "A LIST OF FILMS", W - 160), 80, 236);
    ctx.letterSpacing = "0px";
    ctx.fillStyle = INK;
    ctx.font = `92px ${SERIF}`;
    const lines = twoLines(ctx, title, W - 160);
    lines.forEach((line, i) => ctx.fillText(line, 76, 336 + i * 94));

    const top = 336 + (lines.length - 1) * 94 + 56;
    const { cols, w, h } = layout(shown.length, W - 160, H - 150 - top);
    const left = (W - (Math.min(cols, shown.length) * (w + GAP) - GAP)) / 2;
    shown.forEach((film, i) => {
        const x = left + (i % cols) * (w + GAP);
        const y = top + Math.floor(i / cols) * (h + GAP);
        ctx.save();
        ctx.shadowColor = "rgba(0,0,0,0.7)";
        ctx.shadowBlur = 34;
        ctx.shadowOffsetY = 14;
        roundRect(ctx, x, y, w, h, 14);
        ctx.fillStyle = "#1a1d24";
        ctx.fill();
        ctx.restore();
        ctx.save();
        roundRect(ctx, x, y, w, h, 14);
        ctx.clip();
        const img = posters[i];
        if (img) {
            const scale = Math.max(w / img.width, h / img.height);
            ctx.drawImage(img, x + (w - img.width * scale) / 2, y + (h - img.height * scale) / 2, img.width * scale, img.height * scale);
        } else {
            ctx.fillStyle = INK_2;
            ctx.font = `28px ${SERIF}`;
            ctx.fillText(fitText(ctx, film.title, w - 24), x + 12, y + h / 2);
        }
        ctx.restore();
    });

    ctx.fillStyle = INK_2;
    ctx.font = `500 24px ${SANS}`;
    ctx.fillText(total > shown.length ? `and ${total - shown.length} more, on Movie Night` : "Made on Movie Night", 80, H - 70);
    ctx.textAlign = "right";
    ctx.fillStyle = AMBER;
    ctx.fillText("cinema-hub-beta.vercel.app", W - 80, H - 70);
    return new Promise((resolve) => { canvas.toBlob(resolve, "image/jpeg", 0.92); });
}
