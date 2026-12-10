// Ratings as small dials. The ring fills once when it first appears.
//
// Interface:
//   scoresHTML(title) -> string of <div> items for a <dl class="scores">

const SOURCES = [
    { key: "imdb", label: "IMDb", max: 10, format: (v) => v.toFixed(1) },
    { key: "rottenTomatoes", label: "Rotten Tomatoes", max: 100, format: (v) => `${v}%` },
    { key: "metacritic", label: "Metacritic", max: 100, format: (v) => String(v) },
];

const R = 22;
const C = 2 * Math.PI * R;

export function scoresHTML(title) {
    return SOURCES
        .filter((s) => title.ratings?.[s.key] != null)
        .map((s, i) => {
            const value = title.ratings[s.key];
            const fill = Math.max(0, Math.min(1, value / s.max));
            return `
            <div class="score" style="--i:${i}">
                <svg class="score-dial" viewBox="0 0 52 52" aria-hidden="true">
                    <circle class="score-track" cx="26" cy="26" r="${R}"/>
                    <circle class="score-ring" cx="26" cy="26" r="${R}"
                        style="--len:${C.toFixed(2)};--off:${(C * (1 - fill)).toFixed(2)}"/>
                </svg>
                <dd class="score-value">${s.format(value)}</dd>
                <dt class="score-label">${s.label}</dt>
            </div>`;
        })
        .join("");
}
