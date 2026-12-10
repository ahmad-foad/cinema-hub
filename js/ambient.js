// Ambient light: the page takes on the colours of whatever poster is in focus,
// like light spilling off a cinema screen.
//
// Interface:
//   paletteOf(posterUrl) -> Promise<{ glow, deep } | null>   (CSS colour strings)
//   setAmbient(palette)                                       (null resets to the house colours)

const cache = new Map();

function toHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    if (max === min) return [0, 0, l];
    const d = max - min;
    const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    let h;
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    return [h * 60, s, l];
}

function extract(image) {
    const w = 24;
    const h = 36;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(image, 0, 0, w, h);
    const { data } = ctx.getImageData(0, 0, w, h);

    // Bucket hues, weighting each pixel by how vivid it is.
    const buckets = new Array(12).fill(null).map(() => ({ weight: 0, h: 0, s: 0, l: 0 }));
    for (let i = 0; i < data.length; i += 4) {
        const [hue, sat, light] = toHsl(data[i], data[i + 1], data[i + 2]);
        const weight = sat * (1 - Math.abs(light - 0.5) * 1.6);
        if (weight <= 0.05) continue;
        const bucket = buckets[Math.floor(hue / 30) % 12];
        bucket.weight += weight;
        bucket.h += hue * weight;
        bucket.s += sat * weight;
        bucket.l += light * weight;
    }
    const best = buckets.sort((a, b) => b.weight - a.weight)[0];
    if (!best.weight) return { glow: "hsl(36 40% 50%)", deep: "hsl(220 30% 12%)" };

    const hue = Math.round(best.h / best.weight);
    const sat = Math.round(Math.min(best.s / best.weight, 0.85) * 100);
    return {
        glow: `hsl(${hue} ${Math.max(sat, 35)}% 55%)`,
        deep: `hsl(${hue} ${Math.round(sat * 0.6)}% 14%)`,
    };
}

export function paletteOf(url) {
    if (!url) return Promise.resolve(null);
    if (cache.has(url)) return cache.get(url);
    const promise = new Promise((resolve) => {
        const image = new Image();
        image.crossOrigin = "anonymous";
        image.onload = () => {
            try { resolve(extract(image)); } catch { resolve(null); }
        };
        image.onerror = () => resolve(null);
        image.src = url;
    });
    cache.set(url, promise);
    return promise;
}

export function setAmbient(palette) {
    const root = document.documentElement.style;
    if (!palette) {
        root.removeProperty("--glow");
        root.removeProperty("--deep");
        return;
    }
    root.setProperty("--glow", palette.glow);
    root.setProperty("--deep", palette.deep);
}
