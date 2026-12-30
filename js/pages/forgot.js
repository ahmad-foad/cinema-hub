// Forgotten password: username + recovery code + a new password, then straight in, with a fresh code.

import { mountPosterWall } from "../ui/poster-wall.js";
import { cloudLogin, cloudCall, resetPassword } from "../sync.js";
import { sayWhy } from "../cloud.js";
import { showCode } from "../ui/recovery-code.js";

mountPosterWall(document.querySelector(".poster-wall"));

const form = document.getElementById("forgot-form");
const error = document.getElementById("form-error");

function showError(message) {
    error.textContent = message;
    form.classList.remove("is-shaking");
    void form.offsetWidth; // restart the shake
    form.classList.add("is-shaking");
}

form.addEventListener("input", () => { error.textContent = ""; });

form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const { username, code, password } = Object.fromEntries(new FormData(form));
    const button = form.querySelector(".input-submit");
    const home = () => { location.href = "/"; };
    button.disabled = true;
    try {
        if (!(await resetPassword(username, code, password))) {
            button.disabled = false;
            return showError("That username and recovery code don’t match.");
        }
        if (!(await cloudLogin(username, password, true))) return void (location.href = "/login.html");
        // The code just used no longer works, so hand over the next one.
        const next = await cloudCall("mn_recovery_new", { p_password: password }).catch(() => null);
        if (next) showCode(form, { code: next, username, title: "You’re back in", onDone: home });
        else home();
    } catch (e) {
        button.disabled = false;
        showError(sayWhy(e));
    }
});
