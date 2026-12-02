// =====================================================
// common.js — спільні функції для всіх сторінок
// =====================================================

// ---------- Безпека: екранування тексту ----------
// Будь-який текст від користувача вставляємо в HTML лише через цю функцію,
// інакше хтось може «підсунути» свій <script> (XSS-атака).
function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// ---------- Дати ----------

// '2026-12-07T21:59:00Z' -> '07.12.2026, 23:59'
function formatDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('uk-UA', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// ISO-дата -> значення для <input type="datetime-local"> (місцевий час)
function toInputDateTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// Значення з <input type="datetime-local"> -> ISO-рядок для сервера
function fromInputDateTime(value) {
  return value ? new Date(value).toISOString() : null;
}

function isPast(iso) {
  return iso && new Date(iso) < new Date();
}

// ---------- Статуси та пріоритети ----------

const STATUS_INFO = {
  // завдання від викладача
  pending: { label: 'Очікує здачі', color: 'primary' },
  overdue: { label: 'Прострочено', color: 'danger' },
  submitted: { label: 'На перевірці', color: 'warning' },
  graded: { label: 'Оцінено', color: 'success' },
  // особисті завдання
  todo: { label: 'Не розпочато', color: 'secondary' },
  in_progress: { label: 'В роботі', color: 'info' },
  done: { label: 'Виконано', color: 'success' },
};

const PRIORITY_INFO = {
  low: { label: 'Низький', color: 'secondary' },
  medium: { label: 'Середній', color: 'warning' },
  high: { label: 'Високий', color: 'danger' },
};

function statusBadge(status) {
  const info = STATUS_INFO[status] || { label: status, color: 'secondary' };
  return `<span class="badge text-bg-${info.color}">${info.label}</span>`;
}

function priorityBadge(priority) {
  const info = PRIORITY_INFO[priority] || PRIORITY_INFO.medium;
  return `<span class="badge rounded-pill border border-${info.color} text-${info.color}">
            <i class="bi bi-flag-fill"></i> ${info.label}</span>`;
}

// ---------- Повідомлення (toast) ----------

function showMessage(text, type = 'success') {
  let box = document.getElementById('toastBox');
  if (!box) {
    box = document.createElement('div');
    box.id = 'toastBox';
    box.className = 'toast-container position-fixed bottom-0 end-0 p-3';
    document.body.appendChild(box);
  }

  const el = document.createElement('div');
  el.className = `toast align-items-center text-bg-${type} border-0`;
  el.innerHTML = `
    <div class="d-flex">
      <div class="toast-body">${escapeHtml(text)}</div>
      <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast"></button>
    </div>`;
  box.appendChild(el);

  const toast = new bootstrap.Toast(el, { delay: 3000 });
  toast.show();
  el.addEventListener('hidden.bs.toast', () => el.remove());
}

function showError(err) {
  showMessage(err.message || String(err), 'danger');
}

// ---------- Захист сторінок і навігація ----------

// Пускає на сторінку лише авторизованих (і, за потреби, лише певну роль)
function requireAuth(role) {
  const user = getUser();
  if (!getToken() || !user) {
    location.href = 'index.html';
    throw new Error('Не авторизовано');
  }
  if (role && user.role !== role) {
    location.href = homePage(user);
    throw new Error('Немає доступу');
  }
  return user;
}

// Головна сторінка залежить від ролі
function homePage(user) {
  return user.role === 'teacher' ? 'courses.html' : 'tasks.html';
}

// Малює верхнє меню. active — назва файлу поточної сторінки
function renderNavbar(active) {
  const user = getUser();

  const links =
    user.role === 'teacher'
      ? [
          ['courses.html', 'bi-journal-bookmark', 'Дисципліни'],
          ['assignments.html', 'bi-list-check', 'Завдання'],
          ['calendar.html', 'bi-calendar3', 'Календар'],
          ['profile.html', 'bi-person-circle', 'Кабінет'],
        ]
      : [
          ['tasks.html', 'bi-list-check', 'Мої завдання'],
          ['courses.html', 'bi-journal-bookmark', 'Дисципліни'],
          ['calendar.html', 'bi-calendar3', 'Календар'],
          ['profile.html', 'bi-person-circle', 'Кабінет'],
        ];

  const items = links
    .map(
      ([href, icon, text]) => `
      <li class="nav-item">
        <a class="nav-link ${href === active ? 'active' : ''}" href="${href}">
          <i class="bi ${icon}"></i> ${text}
        </a>
      </li>`
    )
    .join('');

  const roleLabel = user.role === 'teacher' ? 'Викладач' : 'Студент';

  document.getElementById('navbar').innerHTML = `
    <nav class="navbar navbar-expand-lg navbar-dark bg-primary shadow-sm">
      <div class="container">
        <a class="navbar-brand fw-bold" href="${homePage(user)}">
          <i class="bi bi-mortarboard-fill"></i> StudySpace
        </a>
        <button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#mainNav">
          <span class="navbar-toggler-icon"></span>
        </button>
        <div class="collapse navbar-collapse" id="mainNav">
          <ul class="navbar-nav me-auto">${items}</ul>
          <div class="d-flex align-items-center gap-2 text-white">
            <span class="small">${escapeHtml(user.full_name)}
              <span class="badge bg-light text-primary ms-1">${roleLabel}</span>
            </span>
            <button id="logoutBtn" class="btn btn-sm btn-outline-light">
              <i class="bi bi-box-arrow-right"></i> Вийти
            </button>
          </div>
        </div>
      </div>
    </nav>`;

  document.getElementById('logoutBtn').addEventListener('click', () => {
    clearSession();
    location.href = 'index.html';
  });
}

// Порожній стан для списків
function emptyState(text, icon = 'bi-inbox') {
  return `
    <div class="text-center text-muted py-5">
      <i class="bi ${icon} display-5 d-block mb-2"></i>
      ${escapeHtml(text)}
    </div>`;
}
