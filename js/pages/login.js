import { mountPosterWall } from "../ui/poster-wall.js";
import { cloudLogin } from "../sync.js";
import { showCloudLinks } from "../cloud.js";

mountPosterWall(document.querySelector(".poster-wall"));

showCloudLinks(document);

const loginForm = document.getElementById("login-form");
const error = document.getElementById("form-error");

function showError(message) {
    error.textContent = message;
    loginForm.classList.remove("is-shaking");
    void loginForm.offsetWidth; // restart the shake
    loginForm.classList.add("is-shaking");
}

loginForm.addEventListener("input", () => { error.textContent = ""; });

loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(loginForm));
    const remember = document.getElementById("remember").checked;

    if (await cloudLogin(data.username, data.password, remember)) {
        // Only same-site paths, so a crafted link can't send people elsewhere.
        const next = new URLSearchParams(location.search).get("next") || "";
        location.href = /^\/(?!\/)/.test(next) ? next : "/";
    } else {
        showError("That username and password don’t match.");
    }
});

if (new URLSearchParams(location.search).has("registered")) {
    error.textContent = "Account created. Sign in to start watching.";
    error.classList.add("is-success");
    loginForm.addEventListener("input", () => error.classList.remove("is-success"), { once: true });
}
