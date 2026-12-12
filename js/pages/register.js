import { mountPosterWall } from "../ui/poster-wall.js";
import { cloudRegister } from "../sync.js";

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

    try {
        await cloudRegister(data);
        location.href = "/login.html?registered=1";
    } catch (e) {
        showError(e.message);
    }
});
