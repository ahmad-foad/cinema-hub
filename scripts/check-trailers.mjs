// Which trailers have stopped working? Asks YouTube about each one: node scripts/check-trailers.mjs
// 404 = taken down, 401/403 = no longer allowed on other sites. Replace those in js/trailers.js.
import { trailers } from "../js/trailers.js";

const queue = Object.entries(trailers);
const dead = [];
await Promise.all(Array.from({ length: 10 }, async () => {
    while (queue.length) {
        const [id, video] = queue.pop();
        const url = `https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=${video}`;
        const status = await fetch(url).then((r) => r.status, () => "no answer");
        if (status !== 200) dead.push(`${id}  https://youtu.be/${video}  ${status}`);
    }
}));
console.log(dead.length ? `Broken:\n${dead.join("\n")}` : `All ${Object.keys(trailers).length} trailers are fine.`);
process.exitCode = dead.length ? 1 : 0;
