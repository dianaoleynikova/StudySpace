// =====================================================
// login.js — сторінка входу та реєстрації
// =====================================================

// Якщо вже увійшли — одразу на головну сторінку
const savedUser = getUser();
if (getToken() && savedUser) {
  location.href = homePage(savedUser);
}

const errorBox = document.getElementById('authError');
const groupField = document.getElementById('groupField');

function showAuthError(text) {
  errorBox.textContent = text;
  errorBox.classList.remove('d-none');
}

function hideAuthError() {
  errorBox.classList.add('d-none');
}

// Поле «Група» потрібне лише студенту
document.querySelectorAll('input[name="role"]').forEach((radio) => {
  radio.addEventListener('change', () => {
    const isStudent = document.getElementById('roleStudent').checked;
    groupField.classList.toggle('d-none', !isStudent);
  });
});

// Під час перемикання вкладок ховаємо стару помилку
document.querySelectorAll('[data-bs-toggle="pill"]').forEach((tab) => {
  tab.addEventListener('shown.bs.tab', hideAuthError);
});

// ---------- Вхід ----------
document.getElementById('loginForm').addEventListener('submit', async (event) => {
  event.preventDefault(); // не перезавантажувати сторінку
  hideAuthError();

  const email = document.getElementById('loginEmail').value;
  const password = document.getElementById('loginPassword').value;

  try {
    const data = await api('/api/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    saveSession(data.token, data.user);
    location.href = homePage(data.user);
  } catch (err) {
    showAuthError(err.message);
  }
});

// ---------- Реєстрація ----------
document.getElementById('registerForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  hideAuthError();

  const role = document.querySelector('input[name="role"]:checked').value;
  const body = {
    role,
    fullName: document.getElementById('regName').value,
    email: document.getElementById('regEmail').value,
    password: document.getElementById('regPassword').value,
    groupName: role === 'student' ? document.getElementById('regGroup').value : undefined,
  };

  try {
    const data = await api('/api/auth/register', { method: 'POST', body });
    saveSession(data.token, data.user);
    location.href = homePage(data.user);
  } catch (err) {
    showAuthError(err.message);
  }
});
