// =====================================================
// api.js — спілкування фронтенду з сервером
// =====================================================

// Якщо сторінку відкрито через сам сервер (порт 3000) — запити йдуть на ту ж адресу.
// Якщо через Live Server (порт 5500) — явно вказуємо адресу сервера.
const API_URL = location.port === '3000' ? '' : 'http://localhost:3000';

// ---------- Збереження сесії в браузері ----------

function getToken() {
  return localStorage.getItem('token');
}

function getUser() {
  try {
    return JSON.parse(localStorage.getItem('user'));
  } catch {
    return null;
  }
}

function saveSession(token, user) {
  localStorage.setItem('token', token);
  localStorage.setItem('user', JSON.stringify(user));
}

function clearSession() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
}

// ---------- Універсальна функція запиту ----------
// Приклад: await api('/api/tasks', { method: 'POST', body: { title: 'Нове' } })
async function api(path, { method = 'GET', body } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const token = getToken();
  if (token) headers.Authorization = 'Bearer ' + token;

  let res;
  try {
    res = await fetch(API_URL + path, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('Сервер недоступний. Перевірте, чи він запущений.');
  }

  // Відповідь сервера завжди JSON; якщо ні — беремо порожній об'єкт
  const data = await res.json().catch(() => ({}));

  // Токен прострочений або недійсний — повертаємо на сторінку входу
  if (res.status === 401 && token) {
    clearSession();
    location.href = 'index.html';
  }

  if (!res.ok) {
    throw new Error(data.message || 'Помилка ' + res.status);
  }
  return data;
}
