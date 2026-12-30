// Shows a recovery code once, with ways to keep it. Used after signing up, after a reset, and on the profile.
//
// Interface:
//   showCode(element, { code, username, title?, onDone })   replaces what's in `element`; onDone runs when they've kept it
// Needs css/recovery.css.

import { escape } from "./cards.js";
import { copyText } from "./share.js";

const pretty = (code) => code.toUpperCase().match(/.{1,4}/g).join("-");

export function showCode(element, { code, username, title = "Keep this code", onDone }) {
    const text = pretty(code);
    element.innerHTML = `
        <div class="recovery">
            <h2 class="recovery-title" tabindex="-1">${escape(title)}</h2>
            <p>Your account has no email address, so this recovery code is the only way back in if you forget your password. We can’t show it again.</p>
            <p class="recovery-code" translate="no">${text.split("-").map((part) => `<span>${part}</span>`).join("<wbr>")}</p>
            <div class="recovery-keep">
                <button type="button" data-copy>Copy</button>
                <button type="button" data-save>Save as a file</button>
            </div>
            <button type="button" class="recovery-done" data-done>I’ve kept it safe</button>
        </div>`;
    const copy = element.querySelector("[data-copy]");
    copy.addEventListener("click", async () => {
        copy.textContent = (await copyText(text)) ? "Copied" : "Copy failed";
        setTimeout(() => { copy.textContent = "Copy"; }, 2000);
    });
    element.querySelector("[data-save]").addEventListener("click", () => {
        const file = new Blob([`Movie Night recovery code\r\n\r\nUsername: ${username}\r\nCode: ${text}\r\n\r\nUse it at ${location.origin}/forgot.html if you forget your password.\r\n`], { type: "text/plain" });
        const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(file), download: "movie-night-recovery-code.txt" });
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    });
    element.querySelector("[data-done]").addEventListener("click", onDone);
    element.querySelector("h2").focus({ preventScroll: true });
}
