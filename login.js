const loginForm = document.getElementById('login-form');

loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    const data = Object.fromEntries(new FormData(loginForm));
    const remember = document.getElementById('remember').checked;

    if (await Auth.login(data.username, data.password, remember)) {
        window.location.href = '/';
    } else {
        alert('Invalid username or password.');
    }
});
