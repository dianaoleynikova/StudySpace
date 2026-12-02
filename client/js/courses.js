// =====================================================
// courses.js — сторінка «Дисципліни»
// Викладач: створює дисципліни, прив'язує групи.
// Студент: бачить дисципліни своєї групи.
// =====================================================

const user = requireAuth();
renderNavbar('courses.html');

const isTeacher = user.role === 'teacher';
let courses = [];
let editingCourseId = null;

const courseModal = new bootstrap.Modal('#courseModal');

if (isTeacher) {
  document.getElementById('newCourseBtn').classList.remove('d-none');
}

// ---------- Завантаження ----------

async function loadCourses() {
  try {
    courses = await api('/api/courses');
    render();
  } catch (err) {
    document.getElementById('courseList').innerHTML = emptyState(err.message, 'bi-exclamation-triangle');
  }
}

function render() {
  const list = document.getElementById('courseList');

  if (courses.length === 0) {
    list.innerHTML = isTeacher
      ? emptyState('У вас ще немає дисциплін. Створіть першу!', 'bi-journal-plus')
      : emptyState('Вашу групу ще не додано до жодної дисципліни', 'bi-journal');
    return;
  }

  list.innerHTML = courses.map(isTeacher ? teacherCard : studentCard).join('');
}

// ---------- Картка для студента ----------

function studentCard(c) {
  return `
    <div class="col-12 col-md-6 col-lg-4">
      <div class="card h-100">
        <div class="card-body">
          <h5 class="card-title fw-semibold">${escapeHtml(c.title)}</h5>
          <p class="small text-muted mb-2"><i class="bi bi-person"></i> ${escapeHtml(c.teacher_name)}</p>
          <p class="card-text small">${escapeHtml(c.description || '')}</p>
        </div>
        <div class="card-footer bg-transparent d-flex justify-content-between align-items-center">
          <span class="small text-muted"><i class="bi bi-list-check"></i> Завдань: ${c.assignments_count}</span>
          <a class="btn btn-sm btn-primary" href="tasks.html?course=${c.id}">Завдання</a>
        </div>
      </div>
    </div>`;
}

// ---------- Картка для викладача ----------

function teacherCard(c) {
  const groups = c.groups.length
    ? c.groups
        .map(
          (g) => `
          <span class="badge rounded-pill text-bg-primary me-1 mb-1">
            ${escapeHtml(g.name)}
            <i class="bi bi-x-lg ms-1" role="button" title="Відв'язати групу"
               data-action="remove-group" data-course="${c.id}" data-group="${g.id}"></i>
          </span>`
        )
        .join('')
    : '<span class="small text-muted">Групи ще не додано — студенти не бачать цю дисципліну</span>';

  return `
    <div class="col-12 col-md-6 col-lg-4">
      <div class="card h-100">
        <div class="card-body">
          <div class="d-flex justify-content-between align-items-start">
            <h5 class="card-title fw-semibold">${escapeHtml(c.title)}</h5>
            <div class="dropdown">
              <button class="btn btn-sm btn-light" data-bs-toggle="dropdown"><i class="bi bi-three-dots-vertical"></i></button>
              <ul class="dropdown-menu dropdown-menu-end">
                <li><button class="dropdown-item" data-action="edit" data-course="${c.id}">
                  <i class="bi bi-pencil"></i> Редагувати</button></li>
                <li><button class="dropdown-item text-danger" data-action="delete" data-course="${c.id}">
                  <i class="bi bi-trash"></i> Видалити</button></li>
              </ul>
            </div>
          </div>
          <p class="card-text small">${escapeHtml(c.description || '')}</p>

          <div class="small fw-semibold mb-1">Групи:</div>
          <div class="mb-2">${groups}</div>

          <form class="input-group input-group-sm" data-action="add-group" data-course="${c.id}">
            <input class="form-control" name="groupName" placeholder="Напр. ІМ-44" required maxlength="20">
            <button class="btn btn-outline-primary" type="submit"><i class="bi bi-plus-lg"></i> Група</button>
          </form>
        </div>
        <div class="card-footer bg-transparent d-flex justify-content-between align-items-center">
          <a class="small" href="assignments.html?course=${c.id}">
            <i class="bi bi-list-check"></i> Завдань: ${c.assignments_count}</a>
          <a class="btn btn-sm btn-primary" href="assignments.html?course=${c.id}&new=1">
            <i class="bi bi-plus-lg"></i> Завдання</a>
        </div>
      </div>
    </div>`;
}

// ---------- Дії викладача ----------

const courseList = document.getElementById('courseList');

courseList.addEventListener('click', async (event) => {
  const target = event.target.closest('[data-action]');
  if (!target || target.tagName === 'FORM') return;

  const courseId = Number(target.dataset.course);
  const action = target.dataset.action;

  try {
    if (action === 'edit') {
      openCourseModal(courses.find((c) => c.id === courseId));
    } else if (action === 'delete') {
      if (!confirm('Видалити дисципліну разом з усіма її завданнями та роботами студентів?')) return;
      await api(`/api/courses/${courseId}`, { method: 'DELETE' });
      showMessage('Дисципліну видалено');
      await loadCourses();
    } else if (action === 'remove-group') {
      await api(`/api/courses/${courseId}/groups/${target.dataset.group}`, { method: 'DELETE' });
      await loadCourses();
    }
  } catch (err) {
    showError(err);
  }
});

// Додавання групи — це відправка маленької форми всередині картки
courseList.addEventListener('submit', async (event) => {
  const form = event.target.closest('form[data-action="add-group"]');
  if (!form) return;
  event.preventDefault();

  try {
    await api(`/api/courses/${form.dataset.course}/groups`, {
      method: 'POST',
      body: { groupName: form.groupName.value },
    });
    showMessage('Групу додано');
    await loadCourses();
  } catch (err) {
    showError(err);
  }
});

function openCourseModal(course) {
  editingCourseId = course ? course.id : null;
  document.getElementById('courseModalTitle').textContent = course ? 'Редагувати дисципліну' : 'Нова дисципліна';
  document.getElementById('courseTitle').value = course?.title || '';
  document.getElementById('courseDescription').value = course?.description || '';
  courseModal.show();
}

document.getElementById('newCourseBtn').addEventListener('click', () => openCourseModal(null));

document.getElementById('courseForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const body = {
    title: document.getElementById('courseTitle').value,
    description: document.getElementById('courseDescription').value,
  };

  try {
    if (editingCourseId) {
      await api(`/api/courses/${editingCourseId}`, { method: 'PUT', body });
      showMessage('Зміни збережено');
    } else {
      await api('/api/courses', { method: 'POST', body });
      showMessage('Дисципліну створено. Тепер додайте до неї групи.');
    }
    courseModal.hide();
    await loadCourses();
  } catch (err) {
    showError(err);
  }
});

loadCourses();
