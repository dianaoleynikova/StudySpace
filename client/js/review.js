// =====================================================
// review.js — перевірка робіт студентів (викладач)
// Адреса сторінки: review.html?id=<id завдання>
// =====================================================

requireAuth('teacher');
renderNavbar('assignments.html');

const assignmentId = new URLSearchParams(location.search).get('id');
let assignment = null;
let students = [];
let gradingSubmissionId = null;

const gradeModal = new bootstrap.Modal('#gradeModal');

// Стан роботи конкретного студента
function studentState(s) {
  if (!s.submission_id) return 'missing';
  return s.status; // submitted / graded
}

function stateBadge(s) {
  const state = studentState(s);
  const late = s.is_late ? ' <span class="badge text-bg-danger">із запізненням</span>' : '';
  if (state === 'missing') {
    return isPast(assignment.deadline)
      ? '<span class="badge text-bg-danger">Не здано</span>'
      : '<span class="badge text-bg-secondary">Ще не здано</span>';
  }
  if (state === 'graded') return '<span class="badge text-bg-success">Оцінено</span>' + late;
  return '<span class="badge text-bg-warning">На перевірці</span>' + late;
}

// ---------- Завантаження ----------

async function loadData() {
  if (!assignmentId) {
    location.href = 'assignments.html';
    return;
  }
  try {
    const data = await api(`/api/assignments/${assignmentId}/submissions`);
    assignment = data.assignment;
    students = data.students;
    renderHeader();
    renderSummary();
    renderRows();
  } catch (err) {
    document.getElementById('assignmentHeader').innerHTML = emptyState(err.message, 'bi-exclamation-triangle');
    document.getElementById('studentRows').innerHTML = '';
  }
}

function renderHeader() {
  document.title = `${assignment.title} — перевірка`;
  document.getElementById('assignmentHeader').innerHTML = `
    <h1 class="h3 page-title mb-1">${escapeHtml(assignment.title)}</h1>
    <div class="small text-muted d-flex flex-wrap gap-3">
      <span><i class="bi bi-book"></i> ${escapeHtml(assignment.course_title)}</span>
      <span><i class="bi bi-clock"></i> Дедлайн: ${formatDate(assignment.deadline)}</span>
      <span><i class="bi bi-trophy"></i> Макс. оцінка: ${assignment.max_score}</span>
    </div>`;
}

function renderSummary() {
  const count = (state) => students.filter((s) => studentState(s) === state).length;
  const cards = [
    ['Студентів', students.length, 'primary', 'bi-people'],
    ['На перевірку', count('submitted'), 'warning', 'bi-hourglass-split'],
    ['Оцінено', count('graded'), 'success', 'bi-check2-circle'],
    ['Не здали', count('missing'), 'danger', 'bi-x-circle'],
  ];

  document.getElementById('summary').innerHTML = cards
    .map(
      ([label, value, color, icon]) => `
      <div class="col-6 col-md-3">
        <div class="card stat-card">
          <div class="card-body d-flex justify-content-between align-items-center">
            <div>
              <div class="stat-value text-${color}">${value}</div>
              <div class="small text-muted">${label}</div>
            </div>
            <i class="bi ${icon} stat-icon text-${color}"></i>
          </div>
        </div>
      </div>`
    )
    .join('');
}

function renderRows() {
  const filter = document.getElementById('stateFilter').value;
  const rows = students.filter((s) => filter === 'all' || studentState(s) === filter);
  const tbody = document.getElementById('studentRows');

  if (students.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="text-center text-muted py-4">
      До дисципліни не прив'язано жодної групи зі студентами</td></tr>`;
    return;
  }
  if (rows.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted py-4">Немає студентів з таким статусом</td></tr>';
    return;
  }

  tbody.innerHTML = rows
    .map(
      (s) => `
      <tr>
        <td class="fw-semibold">${escapeHtml(s.full_name)}</td>
        <td>${escapeHtml(s.group_name)}</td>
        <td>${stateBadge(s)}</td>
        <td class="small">${s.submitted_at ? formatDate(s.submitted_at) : '—'}</td>
        <td>${s.status === 'graded' ? `<b>${s.score}</b> / ${assignment.max_score}` : '—'}</td>
        <td class="text-end">
          ${
            s.submission_id
              ? `<button class="btn btn-sm ${s.status === 'graded' ? 'btn-outline-primary' : 'btn-primary'}"
                   data-submission="${s.submission_id}">
                   ${s.status === 'graded' ? 'Змінити' : 'Оцінити'}</button>`
              : ''
          }
        </td>
      </tr>`
    )
    .join('');
}

document.getElementById('stateFilter').addEventListener('input', renderRows);

// ---------- Оцінювання ----------

document.getElementById('studentRows').addEventListener('click', (event) => {
  const button = event.target.closest('[data-submission]');
  if (!button) return;

  const s = students.find((st) => st.submission_id === Number(button.dataset.submission));
  gradingSubmissionId = s.submission_id;

  document.getElementById('gradeTitle').textContent = `Робота: ${s.full_name}`;
  document.getElementById('submissionContent').innerHTML = `
    <div class="small text-muted mb-2">
      Здано ${formatDate(s.submitted_at)}
      ${s.is_late ? '<span class="badge text-bg-danger ms-1">із запізненням</span>' : ''}
    </div>
    ${
      s.answer_text
        ? `<div class="p-3 bg-light rounded mb-2" style="white-space: pre-line">${escapeHtml(s.answer_text)}</div>`
        : ''
    }
    ${
      s.link
        ? `<a href="${escapeHtml(s.link)}" target="_blank" rel="noopener noreferrer">
             <i class="bi bi-link-45deg"></i> ${escapeHtml(s.link)}</a>`
        : ''
    }`;

  const scoreInput = document.getElementById('gradeScore');
  scoreInput.max = assignment.max_score;
  scoreInput.value = s.score ?? '';
  document.getElementById('gradeMax').textContent = `/ ${assignment.max_score}`;
  document.getElementById('gradeComment').value = s.teacher_comment || '';

  gradeModal.show();
});

document.getElementById('gradeForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    await api(`/api/assignments/submissions/${gradingSubmissionId}/grade`, {
      method: 'PUT',
      body: {
        score: Number(document.getElementById('gradeScore').value),
        comment: document.getElementById('gradeComment').value,
      },
    });
    gradeModal.hide();
    showMessage('Оцінку збережено');
    await loadData();
  } catch (err) {
    showError(err);
  }
});

loadData();
