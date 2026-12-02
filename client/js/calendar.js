// =====================================================
// calendar.js — календар дедлайнів
// Студент бачить завдання викладачів і особисті завдання,
// викладач — дедлайни своїх завдань
// =====================================================

const user = requireAuth();
renderNavbar('calendar.html');

const isTeacher = user.role === 'teacher';
const WEEK_DAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'];

// Кольори подій
const COLORS = {
  pending: '#0d6efd',
  overdue: '#dc3545',
  submitted: '#fd7e14',
  graded: '#198754',
  personal: '#6f42c1',
  personalDone: '#adb5bd',
  teacher: '#0d6efd',
};

let events = []; // { date: Date, title, subtitle, color, link }
let current = new Date(); // місяць, який показуємо
current.setDate(1);
let selectedKey = dateKey(new Date());

// 'YYYY-MM-DD' у місцевому часі — щоб порівнювати дні
function dateKey(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// ---------- Завантаження подій ----------

async function loadEvents() {
  try {
    if (isTeacher) {
      const assignments = await api('/api/assignments');
      events = assignments.map((a) => ({
        date: new Date(a.deadline),
        title: a.title,
        subtitle: `${a.course_title} · здали ${a.submitted_count}/${a.students_count}`,
        color: COLORS.teacher,
        link: `review.html?id=${a.id}`,
      }));
      renderLegend([['Дедлайн завдання', COLORS.teacher]]);
    } else {
      const [assignments, tasks] = await Promise.all([api('/api/assignments'), api('/api/tasks')]);
      events = [
        ...assignments.map((a) => ({
          date: new Date(a.deadline),
          title: a.title,
          subtitle: `${a.course_title} · ${STATUS_INFO[a.status].label}`,
          color: COLORS[a.status],
          link: 'tasks.html',
        })),
        ...tasks
          .filter((t) => t.deadline) // без дедлайну в календар не потрапляють
          .map((t) => ({
            date: new Date(t.deadline),
            title: t.title,
            subtitle: `${t.subject || 'Особисте'} · ${STATUS_INFO[t.status].label}`,
            color: t.status === 'done' ? COLORS.personalDone : COLORS.personal,
            link: 'tasks.html',
          })),
      ];
      renderLegend([
        ['Очікує здачі', COLORS.pending],
        ['На перевірці', COLORS.submitted],
        ['Оцінено', COLORS.graded],
        ['Прострочено', COLORS.overdue],
        ['Особисте', COLORS.personal],
      ]);
    }
    events.sort((a, b) => a.date - b.date);
    render();
  } catch (err) {
    document.getElementById('calendarGrid').innerHTML = emptyState(err.message, 'bi-exclamation-triangle');
  }
}

function renderLegend(items) {
  document.getElementById('legend').innerHTML = items
    .map(([label, color]) => `<span><i class="bi bi-circle-fill" style="color:${color}"></i> ${label}</span>`)
    .join('');
}

// ---------- Малювання місяця ----------

function render() {
  document.getElementById('monthTitle').textContent = current.toLocaleDateString('uk-UA', {
    month: 'long',
    year: 'numeric',
  });

  document.getElementById('calendarHead').innerHTML = WEEK_DAYS
    .map((d) => `<div class="calendar-head">${d}</div>`)
    .join('');

  // Перший день сітки — понеділок тижня, в якому починається місяць
  const start = new Date(current);
  const shift = (start.getDay() + 6) % 7; // getDay(): 0 — неділя, тому зсуваємо
  start.setDate(start.getDate() - shift);

  const todayKey = dateKey(new Date());
  let html = '';

  // 6 тижнів по 7 днів — вистачає для будь-якого місяця
  for (let i = 0; i < 42; i++) {
    const day = new Date(start);
    day.setDate(start.getDate() + i);
    const key = dateKey(day);
    const dayEvents = events.filter((e) => dateKey(e.date) === key);

    const classes = ['calendar-day'];
    if (day.getMonth() !== current.getMonth()) classes.push('other-month');
    if (key === todayKey) classes.push('today');
    if (key === selectedKey) classes.push('selected');

    const shown = dayEvents
      .slice(0, 3)
      .map(
        (e) => `<span class="calendar-event" style="background:${e.color}" title="${escapeHtml(e.title)}">
                  ${escapeHtml(e.title)}</span>`
      )
      .join('');
    const more = dayEvents.length > 3 ? `<span class="small text-muted">+${dayEvents.length - 3}</span>` : '';

    html += `<div class="${classes.join(' ')}" data-key="${key}">
               <span class="day-number">${day.getDate()}</span>${shown}${more}
             </div>`;
  }

  document.getElementById('calendarGrid').innerHTML = html;
  renderDay();
}

// Список подій вибраного дня під календарем
function renderDay() {
  const [y, m, d] = selectedKey.split('-').map(Number);
  document.getElementById('dayTitle').textContent = new Date(y, m - 1, d).toLocaleDateString('uk-UA', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  const dayEvents = events.filter((e) => dateKey(e.date) === selectedKey);
  document.getElementById('dayEvents').innerHTML = dayEvents.length
    ? dayEvents
        .map(
          (e) => `
          <a class="list-group-item list-group-item-action d-flex gap-2 align-items-center" href="${e.link}">
            <i class="bi bi-circle-fill" style="color:${e.color}"></i>
            <div class="flex-grow-1">
              <div class="fw-semibold">${escapeHtml(e.title)}</div>
              <div class="small text-muted">${escapeHtml(e.subtitle)}</div>
            </div>
            <span class="small text-muted">${e.date.toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' })}</span>
          </a>`
        )
        .join('')
    : '<li class="list-group-item text-muted">Дедлайнів немає</li>';
}

// ---------- Керування ----------

document.getElementById('calendarGrid').addEventListener('click', (event) => {
  const cell = event.target.closest('[data-key]');
  if (!cell) return;
  selectedKey = cell.dataset.key;
  render();
});

document.getElementById('prevMonth').addEventListener('click', () => {
  current.setMonth(current.getMonth() - 1);
  render();
});

document.getElementById('nextMonth').addEventListener('click', () => {
  current.setMonth(current.getMonth() + 1);
  render();
});

document.getElementById('todayBtn').addEventListener('click', () => {
  current = new Date();
  current.setDate(1);
  selectedKey = dateKey(new Date());
  render();
});

loadEvents();
