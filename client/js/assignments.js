// =====================================================
// assignments.js — завдання дисциплін (викладач)
// Створення, редагування, видалення та перехід до перевірки
// =====================================================

requireAuth('teacher');
renderNavbar('assignments.html');

let assignments = [];
let courses = [];
let editingId = null;

const modal = new bootstrap.Modal('#assignmentModal');
const params = new URLSearchParams(location.search);

// ---------- Завантаження ----------

async function loadData() {
  try {
    [assignments, courses] = await Promise.all([api('/api/assignments'), api('/api/courses')]);
    fillCourseSelects();
    render();
  } catch (err) {
    document.getElementById('assignmentList').innerHTML = emptyState(err.message, 'bi-exclamation-triangle');
  }
}

function fillCourseSelects() {
  const options = courses
    .map((c) => `<option value="${c.id}">${escapeHtml(c.title)}</option>`)
    .join('');

  const filter = document.getElementById('courseFilter');
  const current = filter.value;
  filter.innerHTML = '<option value="all">Усі дисципліни</option>' + options;
  filter.value = courses.some((c) => String(c.id) === current) ? current : 'all';

  document.getElementById('aCourse').innerHTML = options;
}

// ---------- Відображення ----------

function getFiltered() {
  const search = document.getElementById('searchInput').value.trim().toLowerCase();
  const course = document.getElementById('courseFilter').value;
  const state = document.getElementById('stateFilter').value;

  return assignments.filter((a) => {
    if (search && !a.title.toLowerCase().includes(search)) return false;
    if (course !== 'all' && String(a.course_id) !== course) return false;
    if (state === 'review' && a.submitted_count - a.graded_count === 0) return false;
    if (state === 'open' && isPast(a.deadline)) return false;
    if (state === 'closed' && !isPast(a.deadline)) return false;
    return true;
  });
}

function renderItem(a) {
  const toReview = a.submitted_count - a.graded_count;
  const percent = a.students_count ? Math.round((a.submitted_count / a.students_count) * 100) : 0;

  return `
    <div class="card task-item kind-assignment mb-2">
      <div class="card-body py-3">
        <div class="d-flex flex-wrap justify-content-between gap-2">
          <div>
            <div class="d-flex flex-wrap gap-2 align-items-center">
              <span class="fw-semibold">${escapeHtml(a.title)}</span>
              ${toReview > 0 ? `<span class="badge text-bg-warning">На перевірку: ${toReview}</span>` : ''}
              ${isPast(a.deadline) ? '<span class="badge text-bg-secondary">Дедлайн минув</span>' : ''}
            </div>
            <div class="small text-muted mt-1 d-flex flex-wrap gap-3">
              <span><i class="bi bi-book"></i> ${escapeHtml(a.course_title)}</span>
              <span><i class="bi bi-clock"></i> ${formatDate(a.deadline)}</span>
              <span><i class="bi bi-trophy"></i> макс. ${a.max_score}</span>
            </div>
          </div>
          <div class="d-flex gap-1 align-items-start">
            <a class="btn btn-sm btn-primary" href="review.html?id=${a.id}">
              <i class="bi bi-check2-square"></i> Перевірити</a>
            <button class="btn btn-sm btn-outline-secondary" data-action="edit" data-id="${a.id}" title="Редагувати">
              <i class="bi bi-pencil"></i></button>
            <button class="btn btn-sm btn-outline-danger" data-action="delete" data-id="${a.id}" title="Видалити">
              <i class="bi bi-trash"></i></button>
          </div>
        </div>

        <div class="mt-2">
          <div class="d-flex justify-content-between small text-muted">
            <span>Здали ${a.submitted_count} з ${a.students_count} · перевірено ${a.graded_count}</span>
            <span>${percent}%</span>
          </div>
          <div class="progress" style="height: 6px">
            <div class="progress-bar bg-success" style="width: ${percent}%"></div>
          </div>
        </div>
      </div>
    </div>`;
}

function render() {
  const list = document.getElementById('assignmentList');

  if (courses.length === 0) {
    list.innerHTML = emptyState('Спершу створіть дисципліну на сторінці «Дисципліни»', 'bi-journal-plus');
    document.getElementById('newAssignmentBtn').disabled = true;
    return;
  }

  const filtered = getFiltered();
  list.innerHTML = filtered.length
    ? filtered.map(renderItem).join('')
    : emptyState('Завдань не знайдено', 'bi-list-check');
}

['searchInput', 'courseFilter', 'stateFilter'].forEach((id) => {
  document.getElementById(id).addEventListener('input', render);
});

// ---------- Створення / редагування ----------

function openModal(assignment, courseId) {
  editingId = assignment ? assignment.id : null;
  document.getElementById('assignmentModalTitle').textContent = assignment ? 'Редагувати завдання' : 'Нове завдання';

  const courseSelect = document.getElementById('aCourse');
  courseSelect.value = assignment ? assignment.course_id : courseId || courses[0]?.id;
  courseSelect.disabled = Boolean(assignment); // дисципліну завдання не змінюємо

  document.getElementById('aTitle').value = assignment?.title || '';
  document.getElementById('aDescription').value = assignment?.description || '';
  document.getElementById('aDeadline').value = toInputDateTime(assignment?.deadline);
  document.getElementById('aMaxScore').value = assignment?.max_score || 100;
  modal.show();
}

document.getElementById('newAssignmentBtn').addEventListener('click', () => {
  const course = document.getElementById('courseFilter').value;
  openModal(null, course !== 'all' ? course : null);
});

document.getElementById('assignmentForm').addEventListener('submit', async (event) => {
  event.preventDefault();

  const body = {
    courseId: Number(document.getElementById('aCourse').value),
    title: document.getElementById('aTitle').value,
    description: document.getElementById('aDescription').value,
    deadline: fromInputDateTime(document.getElementById('aDeadline').value),
    maxScore: Number(document.getElementById('aMaxScore').value),
  };

  try {
    if (editingId) {
      await api(`/api/assignments/${editingId}`, { method: 'PUT', body });
      showMessage('Зміни збережено');
    } else {
      await api('/api/assignments', { method: 'POST', body });
      showMessage('Завдання опубліковано');
    }
    modal.hide();
    await loadData();
  } catch (err) {
    showError(err);
  }
});

// ---------- Редагування і видалення зі списку ----------

document.getElementById('assignmentList').addEventListener('click', async (event) => {
  const target = event.target.closest('[data-action]');
  if (!target) return;
  const id = Number(target.dataset.id);

  try {
    if (target.dataset.action === 'edit') {
      openModal(assignments.find((a) => a.id === id));
    } else if (target.dataset.action === 'delete') {
      if (!confirm('Видалити завдання разом з усіма зданими роботами?')) return;
      await api(`/api/assignments/${id}`, { method: 'DELETE' });
      showMessage('Завдання видалено');
      await loadData();
    }
  } catch (err) {
    showError(err);
  }
});

// ---------- Старт ----------
// Перехід зі сторінки «Дисципліни»: ?course=5 (фільтр) і &new=1 (одразу відкрити форму)
loadData().then(() => {
  const course = params.get('course');
  if (course && courses.some((c) => String(c.id) === course)) {
    document.getElementById('courseFilter').value = course;
    render();
  }
  if (params.get('new') && courses.length) openModal(null, course);
  history.replaceState(null, '', 'assignments.html');
});
