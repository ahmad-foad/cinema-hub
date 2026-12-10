import { movies, series } from "./data.js"

const user = Auth.currentUser();

document.getElementById("full-user-name").textContent = `${user.firstName} ${user.lastName}`;
document.getElementById("username").textContent = `@${user.username}`;

document.getElementById("logout-button").addEventListener("click", () => {
    Auth.logout();
    window.location.href = "/login.html";
});

const historyContainerElement = document.getElementById("history-container");

const historyCards = Auth.getHistory()
    .map((history) => {
        const list = history.type === 'series' ? series : movies;
        const selectedItem = list.find(item => item.id == history.id);
        if (!selectedItem) return "";

        return `
                        <div class="col-md-3 mb-4">
                            <div class="card">
                                <img src="${selectedItem.image}" class="card-img-top"
                                    alt="${selectedItem.title}">
                                <div class="card-body">
                                    <h5 class="card-title">${selectedItem.title}</h5>
                                    <a href="movie.html?id=${history.id}&type=${history.type}" class="btn btn-primary">See Online</a>
                                </div>
                            </div>
                        </div>
            `;
    })
    .reverse();

historyContainerElement.innerHTML = historyCards.join("\n") || "<p>You haven't watched anything yet.</p>";
