import { mountPosterWall } from "../ui/poster-wall.js";
import { cloudRegister } from "../sync.js";
import { showCode } from "../ui/recovery-code.js";

mountPosterWall(document.querySelector(".poster-wall"));

const registerForm = document.getElementById("register-form");
const confirmPasswordInput = document.getElementById("confirmPassword");
const error = document.getElementById("form-error");

function showError(message) {
    error.textContent = message;
    registerForm.classList.remove("is-shaking");
    void registerForm.offsetWidth; // restart the shake
    registerForm.classList.add("is-shaking");
}

registerForm.addEventListener("input", () => {
    error.textContent = "";
    confirmPasswordInput.setCustomValidity("");
});

registerForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(registerForm));

    if (data.password !== data.confirmPassword) {
        showError("The two passwords don’t match.");
        confirmPasswordInput.focus();
        return;
    }

    if (data.password.length < 8) {
        showError("Use at least 8 characters for the password.");
        document.getElementById("password").focus();
        return;
    }

    const button = registerForm.querySelector(".input-submit");
    button.disabled = true; // a second press would ask for the same username twice
    try {
        const code = await cloudRegister(data);
        const next = () => { location.href = "/login.html?registered=1"; };
        if (code) showCode(registerForm, { code, username: data.username, onDone: next });
        else next();
    } catch (e) {
        button.disabled = false;
        showError(e.message);
    }
});
