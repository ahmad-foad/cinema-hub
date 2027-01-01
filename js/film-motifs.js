// The little drawings behind the film cursors, and which film gets which.
//
// Interface:
//   motifFor(id, genres)  -> motif name    a film's own drawing, else one that suits its kind
//   draw(name, g)         -> paints one frame; (0, 0) is the exact pointer
//   motifNames            -> every name
//
// g: { c: 2d context, t: seconds, dt, age: seconds since it appeared, p: 0..1 appearing,
//      vx, vy: pointer speed in px/s, dx, dy: px moved this frame, down: pressed, bits: [] kept between frames }

const own = {
    space: "tt0816692",
    top: "tt1375666",
    fire: "tt0468569 tt0372784 tt1345836 tt0892769 tt0091251 tt1392214",
    neon: "tt0083658 tt1856101 tt0017136 tt0475784",
    ink: "tt2543164",
    code: "tt0133093 tt1839578 tt1568346 tt1285016",
    sand: "tt1160419 tt15239678 tt31378509 tt1392190 tt0056172",
    ring: "tt0120737 tt0167261 tt0167260",
    blade: "tt0076759 tt0080684 tt0086190",
    fin: "tt0073195",
    bubbles: "tt0266543 tt0876563 tt0082096",
    soap: "tt0137523",
    balloons: "tt1049413",
    spiral: "tt0052357 tt0114814 tt0338013",
    roses: "tt0068646 tt0071562 tt0099674 tt0169547 tt0434409",
    marigolds: "tt2380307",
    cymbal: "tt2582802",
    shower: "tt0054215",
    soot: "tt0245429 tt0096283",
    thump: "tt0107290",
    bolt: "tt0088763",
    snow: "tt0081505 tt0084787 tt0116282 tt2802850 tt3460252 tt0063032 tt4729430 tt0038650 tt0015864",
    atom: "tt15398776 tt0903747",
    feather: "tt0109830",
    eye: "tt0062622 tt0088247 tt0103064",
    moth: "tt0102926",
    comet: "tt5311514",
    compass: "tt0325980 tt0082971 tt0087469 tt0097576 tt33764258",
    orbs: "tt2096673 tt4154756 tt4154796 tt21357150",
    web: "tt4633694 tt9362722 tt2316411",
    radar: "tt0078748 tt0090605 tt0103644",
    sun: "tt0110357",
    umbrella: "tt0045152",
    wand: "tt1201607 tt0347149 tt0097814 tt0032138",
    sprout: "tt0910970 tt0119698 tt0087544",
    key: "tt2278388 tt0111161 tt0455275 tt0258000",
    clock: "tt6723592 tt0209144 tt0421715 tt0107048 tt0480669 tt1187064 tt0945513 tt1631867 tt9484998 tt0130827",
    card: "tt7286456 tt0112641 tt0120735 tt0070735 tt0482571",
    notes: "tt0086879 tt0253474 tt2948372 tt0059742 tt6966692 tt8503618",
};
const byFilm = new Map(Object.entries(own).flatMap(([name, ids]) => ids.split(" ").map((id) => [id, name])));

// First match wins: the most telling kind of film comes first.
const kinds = [["Horror", "candle"], ["Western", "sand"], ["War", "ash"], ["Sci-Fi", "planet"], ["Music", "notes"], ["Musical", "notes"],
    ["Animation", "wand"], ["Fantasy", "wand"], ["Film-Noir", "smoke"], ["Mystery", "glass"], ["Romance", "blossom"], ["Comedy", "confetti"],
    ["Crime", "smoke"], ["Adventure", "compass"], ["Action", "sparks"], ["Thriller", "glass"], ["Sport", "confetti"], ["Biography", "feather"], ["History", "feather"]];

export function motifFor(id, genres = []) {
    return byFilm.get(id) || kinds.find(([kind]) => genres.includes(kind))?.[1] || "light";
}

/* ===== Small helpers ===================================================== */

const TAU = Math.PI * 2, { sin, cos, abs, min, max, PI } = Math;
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => max(a, min(b, v));
const GOLD = "#f2b44c", DARK = "#15110a";

const clear = (colour) => colour[0] === "#" ? colour + (colour.length === 4 ? "0" : "00") : colour.replace(/( \/ [^)]+)?\)$/, " / 0)");
function glow(c, x, y, r, stops) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    // Fade out to the same colour, not to "transparent" (which is black, and leaves a dirty edge on pale posters).
    stops.forEach(([at, colour], k) => g.addColorStop(at, colour === "transparent" ? clear(stops[k - 1][1]) : colour));
    c.fillStyle = g;
    c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
}
function dot(c, r = 4, colour = GOLD) {
    c.fillStyle = "rgb(0 0 0 / 0.55)"; c.beginPath(); c.arc(0, 0, r + 1.5, 0, TAU); c.fill();
    c.fillStyle = colour; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
}
const ring = (c, x, y, r, colour, width = 1.5, from = 0, to = TAU) => { c.strokeStyle = colour; c.lineWidth = width; c.beginPath(); c.arc(x, y, r, from, to); c.stroke(); };
const line = (c, x1, y1, x2, y2, colour, width) => { c.strokeStyle = colour; c.lineWidth = width; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); };

// Particles that stay where they were dropped while the pointer moves on.
function particles(g, perSecond, make, paint) {
    g.owed = (g.owed || 0) + perSecond * g.dt * (g.down ? 2.5 : 1);
    while (g.owed >= 1 && g.bits.length < 150) { g.owed--; g.bits.push({ a: 0, life: 1, x: 0, y: 0, vx: 0, vy: 0, seed: rand(0, 99), ...make() }); }
    g.owed = min(g.owed, 1);
    for (const b of g.bits) {
        b.a += g.dt; b.x += b.vx * g.dt - g.dx; b.y += b.vy * g.dt - g.dy;
        const left = 1 - b.a / b.life;
        if (left > 0) paint(b, left);
    }
    g.bits = g.bits.filter((b) => b.a < b.life);
}
const star = (c, x, y, r) => { c.beginPath(); for (let k = 0; k < 8; k++) { const q = k % 2 ? r * 0.28 : r, a = k * PI / 4; c.lineTo(x + cos(a) * q, y + sin(a) * q); } c.fill(); };

const petals = (colours) => (g) => {
    const { c } = g;
    particles(g, 11, () => ({ x: rand(-16, 16), y: rand(-10, 4), vx: rand(-16, 16) + g.vx * 0.05, vy: rand(22, 58), life: rand(1.1, 2), s: rand(5, 9), col: colours[Math.floor(rand(0, colours.length))] }), (b, left) => {
        c.save(); c.translate(b.x + sin(g.t * 3 + b.seed) * 7, b.y); c.rotate(g.t * 2 + b.seed); c.scale(1, 0.35 + abs(sin(g.t * 3 + b.seed)) * 0.65);
        c.globalAlpha = min(1, left * 2.5); c.fillStyle = b.col; c.strokeStyle = "rgb(0 0 0 / 0.25)"; c.lineWidth = 0.7;
        c.beginPath(); c.moveTo(0, -b.s); c.bezierCurveTo(b.s, -b.s, b.s * 0.9, b.s * 0.7, 0, b.s); c.bezierCurveTo(-b.s * 0.9, b.s * 0.7, -b.s, -b.s, 0, -b.s); c.fill(); c.stroke(); c.restore();
    });
    dot(c, 4.5, colours[0]);
};
const flames = (rate, hot, size) => (g) => {
    const { c } = g;
    c.globalCompositeOperation = "lighter";
    particles(g, rate, () => ({ x: rand(-5, 5), y: rand(-3, 3), vx: rand(-22, 22) + g.vx * 0.08, vy: rand(-120, -50), life: rand(0.45, 1.1), r: rand(5, size) }), (b, q) =>
        glow(c, b.x + sin(g.t * 6 + b.seed) * 5, b.y, b.r * q + 0.5, [[0, `hsl(${hot + q * 34} 100% ${50 + q * 28}% / ${q * 0.85})`], [1, "transparent"]]));
    c.globalCompositeOperation = "source-over";
    dot(c, 4, "#fff3d6");
};
const bubbling = (tint) => (g) => {
    const { c } = g;
    particles(g, 9, () => ({ x: rand(-14, 14), y: rand(-6, 10), vx: rand(-9, 9) + g.vx * 0.04, vy: rand(-70, -28), life: rand(1, 1.9), r: rand(3, 11) }), (b, left) => {
        const x = b.x + sin(g.t * 3 + b.seed) * 5, r = b.r * min(1, b.a * 5); c.globalAlpha = min(1, left * 4);
        glow(c, x, b.y, r, [[0, "rgb(255 255 255 / 0.04)"], [0.75, `${tint} / 0.22)`], [1, `${tint} / 0.6)`]]); ring(c, x, b.y, r, "rgb(255 255 255 / 0.85)", 1);
        c.fillStyle = "#fff"; c.beginPath(); c.arc(x - r * 0.35, b.y - r * 0.4, max(0.7, r * 0.16), 0, TAU); c.fill();
    });
    c.globalAlpha = 1; dot(c, 4, "#fff");
};

/* ===== The drawings ====================================================== */

const motifs = {
    // Interstellar: a small black hole.
    space({ c, t }) {
        const r = 21; c.rotate(-0.28);
        glow(c, 0, 0, r * 3.4, [[0, "rgb(255 170 80 / 0.55)"], [0.45, "rgb(255 130 50 / 0.16)"], [1, "transparent"]]);
        const disc = (from, to) => { for (let k = 0; k < 9; k++) { c.beginPath(); c.ellipse(0, 0, r * (1.45 + k * 0.13), r * (0.3 + k * 0.035), 0, from, to); c.strokeStyle = `hsl(${40 - k * 2.5} 100% ${84 - k * 5}% / ${0.95 - k * 0.09})`; c.lineWidth = r * 0.13; c.stroke(); } };
        disc(PI, TAU);
        c.fillStyle = "#000"; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
        c.shadowColor = "#ffb765"; c.shadowBlur = 10; ring(c, 0, 0, r * 1.08, "#ffe9c4", 2); c.shadowBlur = 0;
        disc(0, PI);
        for (let k = 0; k < 7; k++) { const a = t * (2.4 - k * 0.12) + k * 1.9, q = 1.5 + k * 0.14; if (sin(a) < 0 && abs(cos(a) * q) < 1) continue; c.fillStyle = "#fff"; c.beginPath(); c.arc(cos(a) * r * q, sin(a) * r * (0.3 + k * 0.035), 1.5, 0, TAU); c.fill(); }
    },
    // Inception: a spinning top that leans as you move. Its point is the pointer.
    top({ c, t, vx }) {
        c.rotate(sin(t * 4.2) * 0.09 + clamp(vx / 2600, -0.5, 0.5));
        const g = c.createLinearGradient(-20, 0, 20, 0), s = (sin(t * 22) + 1) / 2;
        g.addColorStop(0, "#4b4f57"); g.addColorStop(0.15 + s * 0.6, "#fff"); g.addColorStop(1, "#5d626b");
        c.fillStyle = g; c.strokeStyle = "rgb(0 0 0 / 0.65)"; c.lineWidth = 1.2;
        c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(3, -9, 20, -13, 20, -20); c.bezierCurveTo(18, -27, 4, -26, 2.6, -32); c.lineTo(2.2, -47); c.lineTo(-2.2, -47); c.lineTo(-2.6, -32); c.bezierCurveTo(-4, -26, -18, -27, -20, -20); c.bezierCurveTo(-20, -13, -3, -9, 0, 0); c.fill(); c.stroke();
        for (let k = 0; k < 3; k++) { c.strokeStyle = "rgb(255 255 255 / 0.45)"; c.beginPath(); c.ellipse(0, -20, 23 + k * 5, 4 + k, 0, t * 14 + k * 2, t * 14 + k * 2 + 1.5); c.stroke(); }
    },
    fire: flames(75, 16, 13),
    sparks(g) {
        const { c } = g;
        particles(g, 34, () => { const a = rand(0, TAU), v = rand(50, 190); return { vx: cos(a) * v, vy: sin(a) * v - 30, life: rand(0.25, 0.7) }; }, (b, q) => { b.vy += 260 * g.dt; line(c, b.x, b.y, b.x - b.vx * 0.05, b.y - b.vy * 0.05, `hsl(${25 + q * 30} 100% ${50 + q * 35}% / ${q})`, 2.2); });
        glow(c, 0, 0, 20, [[0, "rgb(255 190 90 / 0.7)"], [1, "transparent"]]); dot(c, 4, "#fff3d6");
    },
    ash(g) {
        const { c } = g;
        particles(g, 20, () => ({ x: rand(-34, 34), y: rand(-26, 20), vx: rand(-14, 14), vy: rand(-36, 16), life: rand(0.9, 2), r: rand(1.2, 3) }), (b, q) => { c.fillStyle = b.seed > 50 ? `hsl(22 100% ${55 + sin(g.t * 9 + b.seed) * 15}% / ${q})` : `rgb(215 210 200 / ${q * 0.9})`; c.beginPath(); c.arc(b.x + sin(g.t * 2 + b.seed) * 6, b.y, b.r, 0, TAU); c.fill(); });
        dot(c, 4, "#ff9a4d");
    },
    // Blade Runner: rain and neon.
    neon({ c, t, dt, bits }) {
        glow(c, 0, 0, 74, [[0, "rgb(255 110 40 / 0.5)"], [0.5, "rgb(255 60 90 / 0.18)"], [1, "transparent"]]);
        while (bits.length < 46) bits.push({ x: rand(-58, 58), y: rand(-62, 62), v: rand(190, 340), l: rand(7, 18) });
        for (const b of bits) { b.y += b.v * dt; if (b.y > 62) { b.y = -62; b.x = rand(-58, 58); } const e = 1 - Math.hypot(b.x, b.y) / 64; if (e > 0) line(c, b.x, b.y, b.x, b.y + b.l, `rgb(130 235 255 / ${min(1, e * 1.3)})`, 1.3); }
        c.shadowBlur = 16; c.shadowColor = "#35e6ff"; ring(c, 0, 0, 25, "#35e6ff", 2.5, t * 1.6, t * 1.6 + 4.2); c.shadowColor = "#ff4fa0"; ring(c, 0, 0, 18, "#ff4fa0", 2.5, -t * 2, -t * 2 + 3.4); c.shadowBlur = 0; dot(c, 3.5, "#fff");
    },
    // Arrival: a ring of ink that draws itself.
    ink({ c, t, age }) {
        glow(c, 0, 0, 62, [[0, "rgb(240 238 230 / 0.6)"], [0.62, "rgb(240 238 230 / 0.45)"], [1, "transparent"]]); c.fillStyle = "#0b0c0e";
        for (let k = 0; k < 90 * clamp(age / 0.7, 0, 1); k++) {
            const a = k / 90 * TAU - 1.9, w = sin(a * 3 + 1) * 0.5 + sin(a * 7 + 2) * 0.35 + sin(a * 13) * 0.2, r = 32 + sin(a * 5 + t * 0.8) * 1.4;
            c.beginPath(); c.arc(cos(a) * r, sin(a) * r, max(1.2, 3 + w * 3), 0, TAU); c.fill();
            if (k % 11 === 0) { c.beginPath(); c.arc(cos(a) * (r + 8 + w * 5), sin(a) * (r + 8 + w * 5), 1.8 + abs(w) * 2, 0, TAU); c.fill(); }
        }
        dot(c, 3, "#fff");
    },
    // The Matrix: falling green signs.
    code({ c, t, dt, bits }) {
        glow(c, 0, 0, 66, [[0, "rgb(0 25 8 / 0.8)"], [0.6, "rgb(0 25 8 / 0.5)"], [1, "transparent"]]);
        if (!bits.length) for (let k = -4; k <= 4; k++) bits.push({ x: k * 13, y: rand(-60, 60), v: rand(55, 125), s: Math.floor(rand(0, 90)) });
        c.font = "600 12px ui-monospace, Consolas, monospace"; c.textAlign = "center";
        for (const b of bits) { b.y += b.v * dt; if (b.y > 110) { b.y = -60; b.v = rand(55, 125); } for (let k = 0; k < 6; k++) { const y = b.y - k * 13, e = 1 - Math.hypot(b.x, y) / 66; if (e <= 0) continue; c.fillStyle = k ? `rgb(60 255 120 / ${e * (1.2 - k * 0.17)})` : `rgb(225 255 235 / ${min(1, e * 2)})`; c.fillText(String.fromCharCode(0x30a0 + (b.s + k * 7 + Math.floor(t * 5 + k)) % 90), b.x, y); } }
        dot(c, 4, "#7dffab");
    },
    // Dune, Mad Max, westerns: sand turning in the wind.
    sand(g) {
        const { c, t } = g;
        glow(c, 0, 0, 50, [[0, "rgb(226 150 70 / 0.4)"], [1, "transparent"]]);
        for (let k = 0; k < 130; k++) { const q = ((k * 0.0371 + t * 0.16) % 1), a = k * 2.4 + t * (1.5 + (1 - q) * 3), r = 7 + q * 46; c.fillStyle = `hsl(${30 + k % 12} 85% ${58 + k % 5 * 6}% / ${sin(q * PI)})`; c.beginPath(); c.arc(cos(a) * r - g.vx * q * 0.02, sin(a) * r * 0.62 - g.vy * q * 0.02, 0.9 + k % 3 * 0.5, 0, TAU); c.fill(); }
        dot(c, 4, "#ffd59a");
    },
    // The Lord of the Rings: gold, with fire running round it.
    ring({ c, t }) {
        glow(c, 0, 0, 56, [[0, "rgb(255 150 40 / 0.15)"], [0.5, "rgb(255 150 40 / 0.45)"], [1, "transparent"]]);
        const w = 26 * (0.55 + 0.45 * abs(cos(t * 0.9)));
        for (const [width, colour] of [[9.5, "#5b3205"], [7.5, "#d98e1c"], [3, "#ffe7a3"]]) { c.strokeStyle = colour; c.lineWidth = width; c.beginPath(); c.ellipse(0, 0, w, 26, 0.25, 0, TAU); c.stroke(); }
        c.strokeStyle = `rgb(200 40 0 / ${0.6 + sin(t * 5) * 0.3})`; c.lineWidth = 2; c.setLineDash([3, 2, 6, 3, 1, 3]); c.lineDashOffset = -t * 10; c.beginPath(); c.ellipse(0, 0, w, 26, 0.25, 0, TAU); c.stroke(); c.setLineDash([]); dot(c, 3, "#fff1c9");
    },
    // Star Wars: a blade of light. Its tip is the pointer.
    blade(g) {
        const { c, t } = g;
        g.angle ??= 0.9; g.turn ??= 0; g.turn += ((0.9 + clamp(g.vx / 1500, -1.2, 1.2) - g.angle) * 120 - g.turn * 13) * g.dt; g.angle += g.turn * g.dt;
        c.rotate(g.angle); c.lineCap = "round"; const hue = g.down ? 355 : 205;
        for (const [w, a] of [[26, 0.13], [17, 0.25], [10, 0.6]]) line(c, 0, 0, 74, 0, `hsl(${hue} 100% 60% / ${a * (1 + sin(t * 50) * 0.06)})`, w);
        line(c, 0, 0, 74, 0, "#fff", 4); c.lineCap = "butt";
        const m = c.createLinearGradient(0, -6, 0, 6); m.addColorStop(0, "#eceef2"); m.addColorStop(0.5, "#8b9099"); m.addColorStop(1, "#3c4048"); c.fillStyle = m; c.fillRect(74, -6, 36, 12); c.fillStyle = "#16181c"; c.fillRect(72, -7, 5, 14); for (let k = 0; k < 4; k++) c.fillRect(87 + k * 5, -6, 2.5, 12);
    },
    // Jaws: a fin going round you.
    fin({ c, t }) {
        const a = t * 1.3, x = cos(a) * 42, y = sin(a) * 15, way = -sin(a) >= 0 ? 1 : -1;
        for (let k = 0; k < 3; k++) { const q = (t * 0.6 + k / 3) % 1; c.strokeStyle = `rgb(225 245 255 / ${(1 - q) * 0.9})`; c.lineWidth = 1.6; c.beginPath(); c.ellipse(0, 0, 8 + q * 50, 3 + q * 18, 0, 0, TAU); c.stroke(); }
        const fin = () => { c.save(); c.translate(x, y); c.scale(way, 1); c.fillStyle = "#39444f"; c.strokeStyle = "#dfeaf2"; c.lineWidth = 1.3; c.beginPath(); c.moveTo(-15, 2); c.quadraticCurveTo(-6, -20, -13, -28); c.quadraticCurveTo(10, -22, 14, 2); c.closePath(); c.fill(); c.stroke(); c.strokeStyle = "rgb(255 255 255 / 0.9)"; c.beginPath(); c.ellipse(0, 3, 19, 4, 0, 0, TAU); c.stroke(); c.restore(); };
        if (y < 0) fin(); dot(c, 4, "#ff5a4d"); if (y >= 0) fin();
    },
    bubbles: bubbling("rgb(120 205 255"),
    soap: bubbling("rgb(255 110 170"),
    // Up: balloons that lean back as you move.
    balloons({ c, t, vx, vy }) {
        const lean = clamp(-vx / 40, -24, 24), lift = clamp(vy / 60, -8, 12);
        [[-19, -47, 350], [18, -50, 205], [0, -66, 48], [-9, -40, 130], [11, -37, 280]].forEach(([x, y, hue], k) => {
            const bx = x + lean + sin(t * 1.6 + k) * 3, by = y + lift + cos(t * 1.3 + k * 2) * 2; c.strokeStyle = "rgb(255 255 255 / 0.75)"; c.lineWidth = 0.9; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(lean * 0.2, by * 0.5, bx, by + 13); c.stroke();
            glow(c, bx, by, 13, [[0, `hsl(${hue} 95% 78%)`], [0.55, `hsl(${hue} 85% 58%)`], [1, `hsl(${hue} 80% 42%)`]]); c.fillStyle = "rgb(255 255 255 / 0.75)"; c.beginPath(); c.ellipse(bx - 4.5, by - 5, 2.4, 3.8, 0.6, 0, TAU); c.fill();
        });
        dot(c, 3.5, "#fff");
    },
    // Vertigo.
    spiral({ c, t, vx }) {
        c.rotate(t * 1.7 + vx / 1500);
        for (const [colour, w] of [["rgb(0 0 0 / 0.55)", 6.5], ["#ff5b2e", 3.4]]) { c.strokeStyle = colour; c.lineWidth = w; for (const turn of [0, PI]) { c.beginPath(); for (let a = 0; a < 11; a += 0.15) c.lineTo(cos(a + turn) * a * 3.6, sin(a + turn) * a * 3.6); c.stroke(); } }
        dot(c, 3, "#fff");
    },
    roses: petals(["#c01d2e", "#8f1020", "#dd3a48"]),
    marigolds: petals(["#ff9a1f", "#ffb938", "#f26a0a"]),
    blossom: petals(["#ffb3c8", "#ff8fb0", "#ffd9e4"]),
    // Whiplash: the cymbal shakes, harder when you press.
    cymbal({ c, t, down }) {
        const hit = down ? 1 : max(0, 1 - ((t * 2.1) % 1) * 2.6), tilt = sin(t * 34) * 0.16 * hit;
        for (let k = 1; k < 4; k++) ring(c, 0, 0, 27 + k * 8 * (1.25 - hit * 0.3), `rgb(255 220 130 / ${hit * (0.7 - k * 0.17)})`, 2);
        c.rotate(tilt); const g = c.createConicGradient(t * 0.5, 0, 0); ["#8a5b12", "#ffe59a", "#b87d1e", "#fff3c4", "#8a5b12"].forEach((col, k) => g.addColorStop(k / 4, col)); c.fillStyle = g; c.strokeStyle = DARK; c.lineWidth = 1.2; c.beginPath(); c.ellipse(0, 0, 27, 24, 0, 0, TAU); c.fill(); c.stroke();
        for (let r = 9; r < 25; r += 4) { c.strokeStyle = "rgb(80 45 0 / 0.4)"; c.lineWidth = 0.8; c.beginPath(); c.ellipse(0, 0, r, r * 0.89, 0, 0, TAU); c.stroke(); } dot(c, 3.5, "#fff6d6");
    },
    // Psycho: water from above.
    shower({ c, dt, bits }) {
        while (bits.length < 44) bits.push({ q: Math.random(), s: rand(-1, 1), v: rand(1.3, 2.1) });
        c.fillStyle = "#cfd6dd"; c.strokeStyle = "#22262b"; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-15, -52); c.lineTo(15, -52); c.lineTo(8, -62); c.lineTo(-8, -62); c.closePath(); c.fill(); c.stroke(); c.fillRect(-2.5, -74, 5, 12);
        for (const b of bits) { b.q = (b.q + b.v * dt) % 1; const y = -50 + b.q * 86, x = b.s * (12 + b.q * 18); line(c, x, y, x + b.s * 1.8, y + 8, `rgb(190 225 255 / ${(1 - b.q) * 0.95})`, 1.5); } dot(c, 4, "#e2202c");
    },
    // Spirited Away and Totoro: a shy ball of soot that looks where it's going.
    soot({ c, t, vx, vy, down }) {
        const hop = abs(sin(t * 5)) * 4; c.translate(0, -hop); c.strokeStyle = "#0b0b0d"; c.lineWidth = 2; for (let k = 0; k < 40; k++) { const a = k / 40 * TAU, r = 23 + sin(k * 7.3 + t * 9) * 3; c.beginPath(); c.moveTo(cos(a) * 12, sin(a) * 12); c.lineTo(cos(a) * r, sin(a) * r); c.stroke(); }
        glow(c, 0, 0, 34, [[0, "rgb(255 255 255 / 0)"], [0.62, "rgb(255 240 200 / 0.28)"], [1, "transparent"]]); c.fillStyle = "#0b0b0d"; c.beginPath(); c.arc(0, 0, 17, 0, TAU); c.fill();
        const shut = down || (t % 3.4) < 0.13, lx = clamp(vx / 260, -2.6, 2.6), ly = clamp(vy / 260, -2.6, 2.6); for (const x of [-6.5, 6.5]) { c.fillStyle = "#fff"; c.beginPath(); c.ellipse(x, -2, 5, shut ? 0.9 : 5.6, 0, 0, TAU); c.fill(); if (!shut) { c.fillStyle = "#000"; c.beginPath(); c.arc(x + lx, -2 + ly, 2, 0, TAU); c.fill(); } }
    },
    // Jurassic Park: the glass of water.
    thump({ c, t }) {
        const beat = (t * 0.9) % 1; glow(c, 0, 0, 46, [[0, "rgb(255 200 90 / 0.4)"], [1, "transparent"]]); c.save(); c.scale(1, 0.55);
        for (let k = 0; k < 5; k++) { const q = beat * 1.5 - k * 0.14; if (q > 0 && q < 1) { ring(c, 0, 0, 6 + q * 46, `rgb(0 0 0 / ${(1 - q) * 0.5})`, 5); ring(c, 0, 0, 6 + q * 46, `rgb(235 248 255 / ${1 - q})`, 2.6); } } ring(c, 0, 0, 52, "rgb(255 255 255 / 0.75)", 2); c.restore(); dot(c, 4.5 + max(0, 0.25 - beat) * 10, "#ffb52e");
    },
    // Back to the Future.
    bolt(g) {
        const { c, t } = g; glow(c, 0, 0, 52, [[0, "rgb(120 190 255 / 0.55)"], [1, "transparent"]]);
        if (!g.arcs || t - g.arcAt > 0.06) { g.arcAt = t; g.arcs = Array.from({ length: 5 }, (_, k) => { const a = k * TAU / 5 + rand(-0.4, 0.4); return Array.from({ length: 7 }, (_, n) => [cos(a) * n * 8 + rand(-5, 5) * min(n, 1), sin(a) * n * 8 + rand(-5, 5) * min(n, 1)]); }); }
        c.lineJoin = "round"; for (const [colour, w] of [["rgb(70 150 255 / 0.55)", 5], ["#eef7ff", 1.7]]) for (const arc of g.arcs) { c.strokeStyle = colour; c.lineWidth = w; c.beginPath(); arc.forEach(([x, y]) => c.lineTo(x, y)); c.stroke(); } dot(c, 4, "#fff");
    },
    snow(g) {
        const { c, t } = g; c.save(); c.rotate(t * 0.5); for (const [colour, w] of [["rgb(20 50 90 / 0.55)", 4.5], ["#fff", 2]]) for (let k = 0; k < 6; k++) { c.save(); c.rotate(k * PI / 3); line(c, 0, 0, 0, -21, colour, w); for (const y of [-9, -15]) { line(c, 0, y, 5, y - 5, colour, w * 0.85); line(c, 0, y, -5, y - 5, colour, w * 0.85); } c.restore(); } c.restore();
        particles(g, 15, () => ({ x: rand(-50, 50), y: rand(-50, -10), vx: rand(-10, 10), vy: rand(24, 54), life: rand(1, 2), r: rand(1, 2.7) }), (b, q) => { c.fillStyle = `rgb(255 255 255 / ${min(1, q * 2)})`; c.beginPath(); c.arc(b.x + sin(t * 2 + b.seed) * 7, b.y, b.r, 0, TAU); c.fill(); });
    },
    // Oppenheimer.
    atom({ c, t }) {
        glow(c, 0, 0, 44, [[0, "rgb(255 150 50 / 0.8)"], [0.4, "rgb(255 110 30 / 0.25)"], [1, "transparent"]]);
        for (let k = 0; k < 3; k++) { c.save(); c.rotate(k * PI / 3 + t * 0.3); for (const [colour, w] of [["rgb(0 0 0 / 0.5)", 3.6], ["#ffd9a0", 1.5]]) { c.strokeStyle = colour; c.lineWidth = w; c.beginPath(); c.ellipse(0, 0, 36, 12, 0, 0, TAU); c.stroke(); } const a = t * 5 + k * 2; glow(c, cos(a) * 36, sin(a) * 12, 7, [[0, "#fff"], [0.35, "#ffcf7a"], [1, "transparent"]]); c.restore(); } dot(c, 5.5, "#ffb04a");
    },
    // Forrest Gump.
    feather({ c, t, vx }) {
        c.rotate(0.55 + sin(t * 1.9) * 0.22 + clamp(vx / 1600, -0.7, 0.7)); c.fillStyle = "#fbfaf5"; c.strokeStyle = "rgb(60 60 70 / 0.65)"; c.lineWidth = 1; c.beginPath(); c.moveTo(0, -12); c.bezierCurveTo(-15, -26, -12, -50, 3, -66); c.bezierCurveTo(15, -48, 13, -26, 0, -12); c.fill(); c.stroke();
        for (let y = -18; y > -56; y -= 5) { line(c, 1, y, -8, y - 7, "rgb(90 95 110 / 0.28)", 0.9); line(c, 1, y, 9, y - 7, "rgb(90 95 110 / 0.28)", 0.9); } c.strokeStyle = "#8d8672"; c.lineWidth = 1.7; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(-2, -34, 3, -64); c.stroke(); dot(c, 2);
    },
    // 2001, The Terminator: something is watching.
    eye({ c, t, down }) {
        const b = 0.8 + sin(t * 2) * 0.2; c.fillStyle = "#0a0a0c"; c.beginPath(); c.arc(0, 0, 27, 0, TAU); c.fill(); ring(c, 0, 0, 27, "#b9bec6", 3); ring(c, 0, 0, 23, "#43474e", 1.5);
        glow(c, 0, 0, down ? 27 : 23, [[0, "#fff3c0"], [0.14, "#ffb000"], [0.3, `rgb(255 30 10 / ${b})`], [0.75, `rgb(140 0 0 / ${b * 0.7})`], [1, "transparent"]]); c.strokeStyle = "rgb(255 255 255 / 0.5)"; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 18, 3.9, 4.9); c.stroke();
    },
    // The Silence of the Lambs.
    moth({ c, t, vx }) {
        const flap = 0.35 + abs(sin(t * 9)) * 0.65; c.rotate(clamp(vx / 1800, -0.5, 0.5));
        for (const side of [-1, 1]) { c.save(); c.scale(side * flap, 1); c.strokeStyle = "#1c130a"; c.lineWidth = 1.2; c.fillStyle = "#e0a63c"; c.beginPath(); c.moveTo(2, 2); c.bezierCurveTo(20, 2, 26, 16, 15, 23); c.bezierCurveTo(8, 21, 3, 12, 2, 2); c.fill(); c.stroke(); c.fillStyle = "#6e4a26"; c.beginPath(); c.moveTo(2, 1); c.bezierCurveTo(14, -22, 34, -28, 42, -20); c.bezierCurveTo(37, -5, 22, 8, 2, 4); c.fill(); c.stroke(); c.fillStyle = "#f0d9ae"; c.beginPath(); c.arc(22, -11, 2.7, 0, TAU); c.fill(); c.restore(); }
        c.fillStyle = "#2a1c0e"; c.beginPath(); c.ellipse(0, 3, 4, 14, 0, 0, TAU); c.fill(); c.fillStyle = "#f2e5c8"; c.beginPath(); c.ellipse(0, -5, 3.3, 4, 0, 0, TAU); c.fill(); c.fillStyle = "#000"; c.fillRect(-2.1, -6.3, 1.5, 1.7); c.fillRect(0.6, -6.3, 1.5, 1.7);
    },
    // Your Name.
    comet(g) {
        const { c } = g; c.globalCompositeOperation = "lighter"; const a = -0.75 + clamp(g.vx / 3000, -0.5, 0.5);
        for (let k = 0; k < 3; k++) { const q = a + (k - 1) * 0.13, l = 78 - abs(k - 1) * 20, h = c.createLinearGradient(0, 0, cos(q) * l, sin(q) * l), col = ["120 200 255", "255 255 255", "255 130 210"][k]; h.addColorStop(0, `rgb(${col} / 0.9)`); h.addColorStop(1, `rgb(${col} / 0)`); c.fillStyle = h; c.beginPath(); c.moveTo(-sin(q) * 5, cos(q) * 5); c.lineTo(cos(q) * l, sin(q) * l); c.lineTo(sin(q) * 5, -cos(q) * 5); c.fill(); }
        particles(g, 22, () => ({ vx: cos(a) * rand(40, 110) + rand(-14, 14), vy: sin(a) * rand(40, 110) + rand(-14, 14), life: rand(0.5, 1) }), (b, q) => { c.fillStyle = `rgb(200 230 255 / ${q})`; star(c, b.x, b.y, 4 * q + 1); }); glow(c, 0, 0, 17, [[0, "#fff"], [0.35, "rgb(150 215 255 / 0.9)"], [1, "transparent"]]); c.globalCompositeOperation = "source-over"; dot(c, 3.5, "#fff");
    },
    // Adventure: the needle swings towards where you're heading.
    compass(g) {
        const { c, t } = g, speed = Math.hypot(g.vx, g.vy); g.angle ??= 0; g.turn ??= 0; const want = speed > 60 ? Math.atan2(g.vy, g.vx) + PI / 2 : g.angle + sin(t * 1.7) * 0.05, off = Math.atan2(sin(want - g.angle), cos(want - g.angle)); g.turn += (off * 70 - g.turn * 6) * g.dt; g.angle += g.turn * g.dt;
        glow(c, 0, 0, 28, [[0, "#fff6de"], [0.8, "#ecd6a4"], [1, "#b98a3a"]]); ring(c, 0, 0, 28, DARK, 5.5); ring(c, 0, 0, 28, "#d6a24a", 3.5); for (let k = 0; k < 16; k++) { const a = k * TAU / 16, r = k % 4 ? 22 : 19; line(c, cos(a) * r, sin(a) * r, cos(a) * 25, sin(a) * 25, "#5b4016", k % 4 ? 1 : 2); }
        c.rotate(g.angle); for (const [y, colour] of [[-21, "#c8281e"], [21, "#2b3038"]]) { c.fillStyle = colour; c.beginPath(); c.moveTo(0, y); c.lineTo(5.5, 0); c.lineTo(-5.5, 0); c.fill(); } dot(c, 2.5, "#f6dc9c");
    },
    // Inside Out, Avengers: six lights going round.
    orbs({ c, t, down }) {
        c.globalCompositeOperation = "source-over"; const r = down ? 17 : 30 + sin(t * 2) * 2.5; [48, 210, 355, 130, 280, 25].forEach((hue, k) => { const a = t * 1.5 + k * TAU / 6, x = cos(a) * r, y = sin(a) * r; glow(c, x, y, 15, [[0, `hsl(${hue} 100% 65% / 0.75)`], [1, "transparent"]]); glow(c, x, y, 7, [[0, "#fff"], [0.45, `hsl(${hue} 95% 65%)`], [1, `hsl(${hue} 85% 42%)`]]); }); dot(c, 4, "#fff");
    },
    // Spider-Man.
    web({ c, t, p, vx, vy }) {
        const pull = (x, y) => { const q = Math.hypot(x, y) / 46; return [x - clamp(vx / 50, -16, 16) * q * q, y - clamp(vy / 50, -16, 16) * q * q]; }; c.rotate(sin(t) * 0.07);
        for (const [colour, w] of [["rgb(0 0 0 / 0.6)", 3.6], ["#fff", 1.3]]) { c.strokeStyle = colour; c.lineWidth = w; for (let k = 0; k < 8; k++) { const a = k * PI / 4; c.beginPath(); c.moveTo(0, 0); c.lineTo(...pull(cos(a) * 46, sin(a) * 46)); c.stroke(); } for (let n = 1; n < 5; n++) { const r = n * 10.5 * p; c.beginPath(); for (let k = 0; k <= 8; k++) { const a = k * PI / 4, b = a - PI / 8, to = pull(cos(a) * r, sin(a) * r); if (k) c.quadraticCurveTo(...pull(cos(b) * r * 0.78, sin(b) * r * 0.78), ...to); else c.moveTo(...to); } c.stroke(); } } dot(c, 4, "#ff2c46");
    },
    // Alien: something is moving out there.
    radar({ c, t }) {
        c.fillStyle = "rgb(0 22 12 / 0.82)"; c.beginPath(); c.arc(0, 0, 36, 0, TAU); c.fill(); const a = t * 2.6, g = c.createConicGradient(a, 0, 0); g.addColorStop(0, "transparent"); g.addColorStop(0.7, "transparent"); g.addColorStop(1, "rgb(70 255 160 / 0.75)"); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 36, 0, TAU); c.fill(); for (const r of [12, 24, 36]) ring(c, 0, 0, r, "rgb(90 255 170 / 0.75)", r === 36 ? 2 : 1);
        for (const [q, r] of [[1.1, 27], [3.9, 19]]) { const since = ((a - q) % TAU + TAU) % TAU; glow(c, cos(q) * r, sin(q) * r, 7, [[0, `rgb(220 255 235 / ${1 - since / TAU})`], [1, "transparent"]]); } dot(c, 3, "#b8ffd9");
    },
    // The Lion King.
    sun({ c, t }) {
        glow(c, 0, 0, 62, [[0, "rgb(255 190 60 / 0.75)"], [0.5, "rgb(255 130 30 / 0.28)"], [1, "transparent"]]); c.save(); c.rotate(t * 0.35); for (let k = 0; k < 12; k++) { c.rotate(PI / 6); c.fillStyle = k % 2 ? "#ffcf4d" : "#ff8f1f"; const l = 35 + sin(t * 3 + k) * 3.5; c.beginPath(); c.moveTo(-5, -19); c.lineTo(0, -l); c.lineTo(5, -19); c.fill(); } c.restore(); glow(c, 0, 0, 19, [[0, "#fff3b0"], [0.7, "#ffc233"], [1, "#ff9a1f"]]);
    },
    // Singin' in the Rain.
    umbrella({ c, t, dt, bits, vx }) {
        while (bits.length < 30) bits.push({ x: rand(-54, 54), y: rand(-95, 30), v: rand(170, 260) }); for (const b of bits) { b.y += b.v * dt; const roof = abs(b.x) < 34 ? -44 - 20 * sin((1 - abs(b.x) / 34) * PI / 2) : 30; if (b.y > roof) { b.y = -98; b.x = rand(-54, 54); } line(c, b.x, b.y, b.x - 1, b.y + 8, "rgb(190 225 255 / 0.85)", 1.4); }
        c.rotate(sin(t * 2) * 0.05 + clamp(vx / 2600, -0.4, 0.4)); for (const [colour, w] of [[DARK, 4.5], ["#e9c88a", 2.4]]) { c.strokeStyle = colour; c.lineWidth = w; c.beginPath(); c.moveTo(0, -46); c.lineTo(0, 0); c.arc(5, 0, 5, PI, 0, true); c.stroke(); }
        c.fillStyle = "#ffc42e"; c.strokeStyle = DARK; c.lineWidth = 1.4; c.beginPath(); c.moveTo(-34, -42); c.bezierCurveTo(-31, -74, 31, -74, 34, -42); for (let k = 0; k < 4; k++) c.quadraticCurveTo(25.5 - k * 17, -50, 17 - k * 17, -42); c.fill(); c.stroke();
    },
    // Magic, and most animation.
    wand(g) {
        const { c, t } = g; particles(g, 26, () => ({ x: rand(-5, 5), y: rand(-5, 5), vx: rand(-34, 34), vy: rand(-16, 62), life: rand(0.5, 1.2), s: rand(3, 7.5), h: rand(38, 62) }), (b, q) => { c.fillStyle = `hsl(${b.h} 100% ${66 + 24 * abs(sin(g.t * 9 + b.seed))}% / ${q})`; star(c, b.x, b.y, b.s * (0.4 + q * 0.6)); });
        c.save(); c.rotate(0.85); line(c, 7, 0, 52, 0, DARK, 6.5); line(c, 7, 0, 52, 0, "#8a5a30", 4); line(c, 38, 0, 52, 0, "#4f2f14", 5); c.restore(); glow(c, 0, 0, 19, [[0, "#fff"], [0.3, "rgb(255 232 140 / 0.9)"], [1, "transparent"]]); c.fillStyle = "#fffbe6"; c.save(); c.rotate(t); star(c, 0, 0, 12); c.restore();
    },
    // WALL·E: one small plant.
    sprout({ c, t, p, vx }) {
        const sway = sin(t * 2) * 4 - clamp(vx / 90, -10, 10); glow(c, 0, -22, 44, [[0, "rgb(160 255 120 / 0.42)"], [1, "transparent"]]); for (const [colour, w] of [["#173a12", 5], ["#69c244", 3]]) { c.strokeStyle = colour; c.lineWidth = w; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(0, -16, sway, -32 * p); c.stroke(); }
        for (const side of [-1, 1]) { c.save(); c.translate(sway * 0.9, -30 * p); c.rotate(side * (0.55 + sin(t * 2.4) * 0.07)); c.scale(p, p); c.fillStyle = side > 0 ? "#86dd55" : "#5fbd3a"; c.strokeStyle = "#173a12"; c.lineWidth = 1.2; c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(-11, -9, -8, -23, 0, -29); c.bezierCurveTo(8, -23, 11, -9, 0, 0); c.fill(); c.stroke(); line(c, 0, -2, 0, -22, "rgb(23 58 18 / 0.45)", 1); c.restore(); }
        c.fillStyle = "#6a4426"; c.strokeStyle = "#2a180a"; c.beginPath(); c.ellipse(0, 3, 14, 6, 0, 0, TAU); c.fill(); c.stroke(); dot(c, 2.5, "#fff");
    },
    // The Grand Budapest Hotel, The Shawshank Redemption. The end of the key is the pointer.
    key({ c, t, vx }) {
        c.rotate(0.8 + sin(t * 2) * 0.07 + clamp(vx / 2200, -0.5, 0.5)); for (const [colour, w] of [[DARK, 3], [null, 0]]) { c.fillStyle = c.strokeStyle = colour || GOLD; c.fillRect(-w / 2, -3 - w / 2, 44 + w, 6 + w); c.fillRect(4 - w / 2, -w / 2, 5 + w, 13 + w); c.fillRect(13 - w / 2, -w / 2, 5 + w, 10 + w); c.lineWidth = 6 + w; for (const [x, y] of [[50, -7.5], [50, 7.5], [60, 0]]) { c.beginPath(); c.arc(x, y, 7, 0, TAU); c.stroke(); } } line(c, 2, -1.6, 42, -1.6, "#ffe9b5", 1.3);
    },
    // Time films: the hands run backwards.
    clock({ c, t, vx }) {
        glow(c, 0, 0, 29, [[0, "#fffdf5"], [0.85, "#eee6d2"], [1, "#cdbf9c"]]); ring(c, 0, 0, 29, DARK, 5); ring(c, 0, 0, 29, GOLD, 3); for (let k = 0; k < 12; k++) { const a = k * PI / 6; line(c, cos(a) * 21, sin(a) * 21, cos(a) * 25, sin(a) * 25, "#2a2416", k % 3 ? 1.2 : 2.6); } const a = -t * 3.2 + vx / 1400; line(c, 0, 0, sin(a) * 20, -cos(a) * 20, "#1b1710", 2.4); line(c, 0, 0, sin(a / 12) * 13, -cos(a / 12) * 13, "#1b1710", 3.6); dot(c, 2.6, "#d2362a");
    },
    // Joker, Casino: a card turning over.
    card({ c, t, vx }) {
        const turn = cos(t * 2.1); c.rotate(-0.15 + clamp(vx / 2400, -0.4, 0.4)); c.scale(abs(turn) < 0.06 ? 0.06 : abs(turn), 1); c.fillStyle = turn > 0 ? "#fdfbf4" : "#8e1526"; c.strokeStyle = "#16120c"; c.lineWidth = 1.6; c.beginPath(); c.roundRect(-20, -28, 40, 56, 5); c.fill(); c.stroke();
        if (turn > 0) { c.fillStyle = "#c61f31"; c.beginPath(); c.moveTo(0, -14); c.lineTo(10, 0); c.lineTo(0, 14); c.lineTo(-10, 0); c.fill(); c.font = "700 11px Georgia, serif"; c.textAlign = "center"; c.fillText("J", -14, -17); c.save(); c.rotate(PI); c.fillText("J", -14, -17); c.restore(); } else { c.strokeStyle = "#f1c98a"; c.lineWidth = 1; c.strokeRect(-16, -24, 32, 48); for (let y = -16; y <= 16; y += 8) for (let x = -10; x <= 10; x += 10) { c.fillStyle = "#f1c98a"; star(c, x, y, 3.6); } }
    },
    notes(g) {
        const { c, t } = g; c.textAlign = "center"; particles(g, 7, () => ({ x: rand(-10, 10), y: -6, vx: rand(-26, 26), vy: rand(-62, -34), life: rand(1, 1.8), ch: Math.random() > 0.5 ? "♪" : "♫", s: rand(18, 29) }), (b, q) => { c.save(); c.translate(b.x + sin(t * 3 + b.seed) * 8, b.y); c.rotate(sin(t * 2 + b.seed) * 0.35); c.globalAlpha = min(1, q * 2); c.font = `${b.s}px Georgia, "Segoe UI Symbol", serif`; c.lineWidth = 3; c.strokeStyle = "rgb(0 0 0 / 0.65)"; c.strokeText(b.ch, 0, 0); c.fillStyle = b.seed > 50 ? GOLD : "#fff6e0"; c.fillText(b.ch, 0, 0); c.restore(); }); dot(c, 4.5);
    },
    // Horror.
    candle({ c, t, vx, down }) {
        const f = sin(t * 13) * 0.07 + sin(t * 7.3) * 0.08, lean = clamp(-vx / 50, -15, 15) + sin(t * 5) * 1.5, h = (down ? 15 : 31) * (1 + f); glow(c, 0, -14, 72 * (1 + f * 0.5), [[0, "rgb(255 180 70 / 0.5)"], [0.5, "rgb(255 120 30 / 0.16)"], [1, "transparent"]]);
        for (const [w, k, col] of [[9, 1, "#ff8a1e"], [6, 0.74, "#ffd04d"], [3, 0.45, "#fffbe3"]]) { c.fillStyle = col; c.beginPath(); c.moveTo(0, -h * k); c.moveTo(lean * k, -h * k - 2); c.bezierCurveTo(w * 0.5 + lean * 0.3, -h * k * 0.55, w, -3, 0, 0); c.bezierCurveTo(-w, -3, -w * 0.5 + lean * 0.3, -h * k * 0.55, lean * k, -h * k - 2); c.fill(); }
        line(c, 0, 4, 0, -3, "#1a120a", 2); c.fillStyle = "#efe6d0"; c.strokeStyle = "#4b4030"; c.lineWidth = 1.1; c.beginPath(); c.moveTo(-7, 32); c.lineTo(-7, 7); c.quadraticCurveTo(0, 2, 7, 7); c.lineTo(7, 32); c.closePath(); c.fill(); c.stroke();
    },
    // Science fiction.
    planet({ c, t, vx }) {
        c.rotate(-0.35 + clamp(vx / 3000, -0.4, 0.4)); for (let k = 0; k < 10; k++) { c.fillStyle = `rgb(255 255 255 / ${0.45 + 0.55 * abs(sin(t * 2 + k * 1.7))})`; star(c, cos(k * 2.4) * (31 + k * 2.4), sin(k * 2.4) * (29 + k * 1.6), 3.2); }
        const belt = (from, to) => { for (const [w, col] of [[7, "rgb(20 25 50 / 0.55)"], [4.5, "#ffd08a"], [1.3, "#fff2d6"]]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.ellipse(0, 0, 34, 9, 0, from, to); c.stroke(); } }; belt(PI, TAU);
        const g = c.createLinearGradient(-15, -15, 15, 15); g.addColorStop(0, "#a8e4ff"); g.addColorStop(0.5, "#4a7bea"); g.addColorStop(1, "#1d1b5e"); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 18, 0, TAU); c.fill(); belt(0, PI); const a = t * 2; if (sin(a) > 0 || abs(cos(a)) > 0.5) glow(c, cos(a) * 34, sin(a) * 9, 6, [[0, "#fff"], [1, "transparent"]]);
    },
    // Mystery: looking for something.
    glass({ c, t, vx }) {
        c.rotate(clamp(vx / 2600, -0.35, 0.35)); glow(c, 0, 0, 26, [[0, "rgb(255 250 225 / 0.35)"], [1, "rgb(255 235 180 / 0.12)"]]); c.save(); c.rotate(0.8); line(c, 26, 0, 58, 0, DARK, 10); line(c, 27, 0, 57, 0, "#8a5126", 7); line(c, 28, -1.7, 55, -1.7, "#d79a62", 1.3); c.restore(); ring(c, 0, 0, 25, DARK, 6.5); ring(c, 0, 0, 25, GOLD, 4); ring(c, 0, 0, 18, "rgb(255 255 255 / 0.8)", 2.5, 3.5 + sin(t) * 0.12, 4.5 + sin(t) * 0.12); dot(c, 2.5, "#fff");
    },
    // Crime and noir.
    smoke(g) {
        const { c, t } = g; particles(g, 20, () => ({ x: rand(-2, 2), vx: rand(-5, 5) + g.vx * 0.03, vy: rand(-58, -38), life: rand(1.2, 2), r: rand(7, 12) }), (b, q) => { const k = 1 - q; glow(c, b.x + sin(t * 1.7 + b.y * 0.05) * 16 * k, b.y, b.r * (0.35 + k * 1.3), [[0, `rgb(225 228 236 / ${0.42 * q})`], [1, "transparent"]]); }); glow(c, 0, 0, 15 + sin(t * 4) * 2, [[0, "rgb(255 120 40 / 0.9)"], [1, "transparent"]]); dot(c, 4, "#ff7a2f");
    },
    confetti(g) {
        const { c, t } = g; particles(g, 24, () => ({ x: rand(-4, 4), vx: rand(-85, 85), vy: rand(-165, -55), life: rand(0.8, 1.5), h: [45, 345, 195, 130, 275][Math.floor(rand(0, 5))], s: rand(4, 7.5) }), (b, q) => { b.vy += 215 * g.dt; c.save(); c.translate(b.x, b.y); c.rotate(t * 5 + b.seed); c.scale(1, sin(t * 9 + b.seed)); c.globalAlpha = min(1, q * 2.5); c.fillStyle = `hsl(${b.h} 92% 62%)`; c.fillRect(-b.s / 2, -b.s / 3, b.s, b.s / 1.5); c.restore(); }); dot(c, 4.5);
    },
    // Drama, family, everything else: warm light with dust in it.
    light({ c, t }) {
        glow(c, 0, 0, 66, [[0, "rgb(255 222 155 / 0.6)"], [0.5, "rgb(255 190 95 / 0.2)"], [1, "transparent"]]); for (let k = 0; k < 24; k++) { const a = k * 2.4 + t * (0.25 + k % 3 * 0.12), r = 10 + (k * 7.7 + sin(t + k) * 5) % 44; c.fillStyle = `rgb(255 250 230 / ${0.35 + 0.6 * abs(sin(t * 1.4 + k))})`; c.beginPath(); c.arc(cos(a) * r, sin(a) * r, 1 + k % 3 * 0.45, 0, TAU); c.fill(); } dot(c, 4.5);
    },
};

export const motifNames = Object.keys(motifs);

export function draw(name, g) {
    g.c.save();
    motifs[name](g);
    g.c.restore();
}
