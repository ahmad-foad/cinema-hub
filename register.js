const registerForm = document.getElementById('register-form');
const confirmPasswordInput = document.getElementById('confirmPassword');

confirmPasswordInput.addEventListener('input', () => {
  confirmPasswordInput.setCustomValidity('');
});

registerForm.addEventListener('submit', async (event) => {
  event.preventDefault();

  const data = Object.fromEntries(new FormData(registerForm));

  if (data.password !== data.confirmPassword) {
    confirmPasswordInput.setCustomValidity('Passwords do not match');
    confirmPasswordInput.reportValidity();
    return;
  }

  try {
    await Auth.register(data);
    alert('User registered successfully!');
    window.location.href = '/login.html';
  } catch (error) {
    alert(error.message);
  }
});
