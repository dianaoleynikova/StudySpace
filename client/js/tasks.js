// =====================================================
// tasks.js — «Мої завдання» (студент)
// Показує разом завдання від викладачів і особисті завдання
// =====================================================

requireAuth('student');
renderNavbar('tasks.html');

let items = []; // усі завдання в одному форматі
let editingTaskId = null; // id особистого завдання, яке редагуємо (null — нове)
let openedAssignmentId = null; // id завдання викладача, відкритого у вікні

const taskModal = new bootstrap.Modal('#taskModal');
const assignmentModal = new bootstrap.Modal('#assignmentModal');

// ---------- Завантаження даних ----------

async function loadData() {
  try {
    // Два запити паралельно — так швидше
    const [assignments, tasks] = await Promise.all([api('/api/assignments'), api('/api/tasks')]);

    // Приводимо обидва типи до спільного формату
    items = [
      ...assignments.map((a) => ({
        kind: 'assignment',
        id: a.id,
        courseId: a.course_id,
        title: a.title,
        subject: a.course_title,
        deadline: a.deadline,
        status: a.status, // pending / overdue / submitted / graded
        score: a.score,
        maxScore: a.max_score,
        finished: a.status === 'submitted' || a.status === 'graded',
        overdue: a.status === 'overdue',
      })),
      ...tasks.map((t) => ({
        kind: 'personal',
        id: t.id,
        title: t.title,
        subject: t.subject,
        description: t.description,
        deadline: t.deadline,
        status: t.status, // todo / in_progress / done
        priority: t.priority,
        finished: t.status === 'done',
        overdue: t.status !== 'done' && isPast(t.deadline),
      })),
    ];

    // Спершу незавершені, далі — за дедлайном (без дедлайну — в кінці)
    items.sort((a, b) => {
      if (a.finished !== b.finished) return a.finished ? 1 : -1;
      if (!a.deadline) return 1;
      if (!b.deadline) return -1;
      return new Date(a.deadline) - new Date(b.deadline);
    });

    fillSubjects();
    applyCourseFromUrl();
    render();
  } catch (err) {
    document.getElementById('taskList').innerHTML = emptyState(err.message, 'bi-exclamation-triangle');
  }
}

// Список предметів для фільтра та для підказок у формі
function fillSubjects() {
  const subjects = [...new Set(items.map((i) => i.subject).filter(Boolean))].sort();
  const select = document.getElementById('subjectFilter');
  const current = select.value;

  select.innerHTML =
    '<option value="all">Усі предмети</option>' +
    subjects.map((s) => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('');
  if (subjects.includes(current)) select.value = current;

  document.getElementById('subjectList').innerHTML = subjects
    .map((s) => `<option value="${escapeHtml(s)}">`)
    .join('');
}

// Перехід зі сторінки «Дисципліни»: tasks.html?course=5
function applyCourseFromUrl() {
  const courseId = Number(new URLSearchParams(location.search).get('course'));
  if (!courseId) return;
  const item = items.find((i) => i.courseId === courseId);
  if (item) document.getElementById('subjectFilter').value = item.subject;
  history.replaceState(null, '', 'tasks.html'); // прибираємо параметр з адреси
}

// ---------- Фільтрація та відображення ----------

function getFiltered() {
  const search = document.getElementById('searchInput').value.trim().toLowerCase();
  const type = document.getElementById('typeFilter').value;
  const subject = document.getElementById('subjectFilter').value;
  const status = document.getElementById('statusFilter').value;

  return items.filter((item) => {
    if (search && !item.title.toLowerCase().includes(search)) return false;
    if (type !== 'all' && item.kind !== type) return false;
    if (subject !== 'all' && item.subject !== subject) return false;
    if (status === 'active' && item.finished) return false;
    if (status === 'overdue' && !item.overdue) return false;
    if (!['all', 'active', 'overdue'].includes(status) && item.status !== status) return false;
    return true;
  });
}

function renderItem(item) {
  const isPersonal = item.kind === 'personal';

  const deadline = item.deadline
    ? `<span class="${item.overdue ? 'deadline-overdue' : ''}">
         <i class="bi bi-clock"></i> ${formatDate(item.deadline)}${item.overdue ? ' (прострочено)' : ''}
       </span>`
    : '<span><i class="bi bi-clock"></i> без дедлайну</span>';

  const subject = item.subject
    ? `<span><i class="bi bi-book"></i> ${escapeHtml(item.subject)}</span>`
    : '';

  const score =
    item.status === 'graded'
      ? `<span class="fw-semibold text-success"><i class="bi bi-star-fill"></i> ${item.score} / ${item.maxScore}</span>`
      : '';

  // Ліва частина: чекбокс для особистих, іконка для завдань викладачів
  const left = isPersonal
    ? `<input class="form-check-input fs-5 mt-0" type="checkbox" title="Позначити виконаним"
         data-action="toggle" data-id="${item.id}" ${item.finished ? 'checked' : ''}>`
    : '<i class="bi bi-journal-text fs-4 text-primary"></i>';

  const buttons = isPersonal
    ? `<button class="btn btn-sm btn-outline-secondary" data-action="edit" data-id="${item.id}" title="Редагувати">
         <i class="bi bi-pencil"></i></button>
       <button class="btn btn-sm btn-outline-danger" data-action="delete" data-id="${item.id}" title="Видалити">
         <i class="bi bi-trash"></i></button>`
    : `<button class="btn btn-sm btn-primary" data-action="open" data-id="${item.id}">
         ${item.finished ? 'Переглянути' : 'Здати'}</button>`;

  return `
    <div class="card task-item kind-${item.kind} mb-2 ${item.finished ? 'is-done' : ''}">
      <div class="card-body py-3 d-flex gap-3 align-items-center">
        ${left}
        <div class="flex-grow-1">
          <div class="d-flex flex-wrap gap-2 align-items-center">
            <span class="task-title fw-semibold">${escapeHtml(item.title)}</span>
            ${statusBadge(item.status)}
            ${isPersonal ? priorityBadge(item.priority) : '<span class="badge text-bg-light">від викладача</span>'}
          </div>
          <div class="small text-muted mt-1 d-flex flex-wrap gap-3">
            ${subject} ${deadline} ${score}
          </div>
        </div>
        <div class="d-flex gap-1">${buttons}</div>
      </div>
    </div>`;
}

function render() {
  const list = getFiltered();
  document.getElementById('resultCount').textContent = `Знайдено: ${list.length}`;
  document.getElementById('taskList').innerHTML = list.length
    ? list.map(renderItem).join('')
    : emptyState('Завдань не знайдено', 'bi-check2-circle');
}

['searchInput', 'typeFilter', 'subjectFilter', 'statusFilter'].forEach((id) => {
  document.getElementById(id).addEventListener('input', render);
});

// ---------- Дії зі списком (один обробник на весь список) ----------

document.getElementById('taskList').addEventListener('click', async (event) => {
  const target = event.target.closest('[data-action]');
  if (!target) return;

  const id = Number(target.dataset.id);
  const action = target.dataset.action;

  try {
    if (action === 'toggle') {
      await api(`/api/tasks/${id}/status`, {
        method: 'PATCH',
        body: { status: target.checked ? 'done' : 'todo' },
      });
      await loadData();
    } else if (action === 'edit') {
      openTaskModal(items.find((i) => i.kind === 'personal' && i.id === id));
    } else if (action === 'delete') {
      if (!confirm('Видалити це завдання?')) return;
      await api(`/api/tasks/${id}`, { method: 'DELETE' });
      showMessage('Завдання видалено');
      await loadData();
    } else if (action === 'open') {
      await openAssignment(id);
    }
  } catch (err) {
    showError(err);
  }
});

// ---------- Особисті завдання: створення і редагування ----------

function openTaskModal(task) {
  editingTaskId = task ? task.id : null;
  document.getElementById('taskModalTitle').textContent = task ? 'Редагувати завдання' : 'Нове завдання';
  document.getElementById('taskTitle').value = task?.title || '';
  document.getElementById('taskSubject').value = task?.subject || '';
  document.getElementById('taskDescription').value = task?.description || '';
  document.getElementById('taskDeadline').value = toInputDateTime(task?.deadline);
  document.getElementById('taskPriority').value = task?.priority || 'medium';
  document.getElementById('taskStatus').value = task?.status || 'todo';
  taskModal.show();
}

document.getElementById('newTaskBtn').addEventListener('click', () => openTaskModal(null));

document.getElementById('taskForm').addEventListener('submit', async (event) => {
  event.preventDefault();

  const body = {
    title: document.getElementById('taskTitle').value,
    subject: document.getElementById('taskSubject').value,
    description: document.getElementById('taskDescription').value,
    deadline: fromInputDateTime(document.getElementById('taskDeadline').value),
    priority: document.getElementById('taskPriority').value,
    status: document.getElementById('taskStatus').value,
  };

  try {
    if (editingTaskId) {
      await api(`/api/tasks/${editingTaskId}`, { method: 'PUT', body });
      showMessage('Зміни збережено');
    } else {
      await api('/api/tasks', { method: 'POST', body });
      showMessage('Завдання створено');
    }
    taskModal.hide();
    await loadData();
  } catch (err) {
    showError(err);
  }
});

// ---------- Завдання викладача: перегляд і здача ----------

async function openAssignment(id) {
  const a = await api(`/api/assignments/${id}`);
  const sub = a.submission;
  openedAssignmentId = id;

  document.getElementById('assignmentTitle').textContent = a.title;

  let result = '';
  if (sub && sub.status === 'graded') {
    result = `
      <div class="alert alert-success">
        <div class="fw-semibold"><i class="bi bi-star-fill"></i> Оцінка: ${sub.score} / ${a.max_score}</div>
        ${sub.teacher_comment ? `<div class="mt-1">Коментар викладача: ${escapeHtml(sub.teacher_comment)}</div>` : ''}
      </div>`;
  } else if (sub) {
    result = `<div class="alert alert-warning mb-0">
      <i class="bi bi-hourglass-split"></i> Роботу здано ${formatDate(sub.submitted_at)}, очікує перевірки.
      Поки її не оцінили, можна надіслати оновлену версію.</div>`;
  }

  document.getElementById('assignmentInfo').innerHTML = `
    <div class="d-flex flex-wrap gap-3 small text-muted mb-2">
      <span><i class="bi bi-book"></i> ${escapeHtml(a.course_title)}</span>
      <span><i class="bi bi-person"></i> ${escapeHtml(a.teacher_name)}</span>
      <span class="${isPast(a.deadline) && !sub ? 'deadline-overdue' : ''}">
        <i class="bi bi-clock"></i> Дедлайн: ${formatDate(a.deadline)}</span>
      <span><i class="bi bi-trophy"></i> Макс. оцінка: ${a.max_score}</span>
    </div>
    <p style="white-space: pre-line">${escapeHtml(a.description || 'Опис відсутній')}</p>
    ${result}`;

  // Форма здачі: заповнюємо попередньою відповіддю; після оцінювання — ховаємо
  const form = document.getElementById('submitForm');
  form.classList.toggle('d-none', sub?.status === 'graded');
  document.getElementById('answerText').value = sub?.answer_text || '';
  document.getElementById('answerLink').value = sub?.link || '';
  document.getElementById('submitBtn').innerHTML = sub
    ? '<i class="bi bi-arrow-repeat"></i> Оновити роботу'
    : '<i class="bi bi-send"></i> Здати роботу';

  assignmentModal.show();
}

document.getElementById('submitForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    await api(`/api/assignments/${openedAssignmentId}/submit`, {
      method: 'POST',
      body: {
        answerText: document.getElementById('answerText').value,
        link: document.getElementById('answerLink').value,
      },
    });
    assignmentModal.hide();
    showMessage('Роботу надіслано на перевірку');
    await loadData();
  } catch (err) {
    showError(err);
  }
});

loadData();
