// =====================================================
// profile.js — особистий кабінет зі статистикою
// =====================================================

requireAuth();
renderNavbar('profile.html');

// Картка з одним числом
function statCard(label, value, color, icon) {
  return `
    <div class="col-6 col-md-3">
      <div class="card stat-card h-100">
        <div class="card-body d-flex justify-content-between align-items-center">
          <div>
            <div class="stat-value text-${color}">${value}</div>
            <div class="small text-muted">${label}</div>
          </div>
          <i class="bi ${icon} stat-icon text-${color}"></i>
        </div>
      </div>
    </div>`;
}

// Смуга прогресу
function progress(value, total, color = 'success') {
  const percent = total ? Math.round((value / total) * 100) : 0;
  return `
    <div class="d-flex align-items-center gap-2">
      <div class="progress flex-grow-1" style="height: 8px">
        <div class="progress-bar bg-${color}" style="width: ${percent}%"></div>
      </div>
      <span class="small text-muted" style="min-width: 3rem">${percent}%</span>
    </div>`;
}

function percentText(value) {
  return value === null || value === undefined ? '—' : `${value}%`;
}

// ---------- Профіль ----------

function renderProfile(me) {
  const isTeacher = me.role === 'teacher';
  document.getElementById('profileCard').innerHTML = `
    <i class="bi ${isTeacher ? 'bi-person-video3' : 'bi-person-circle'} display-3 text-primary"></i>
    <h2 class="h5 fw-semibold mt-2 mb-1">${escapeHtml(me.full_name)}</h2>
    <span class="badge text-bg-primary mb-3">${isTeacher ? 'Викладач' : 'Студент'}</span>
    <ul class="list-unstyled text-start small mb-0">
      <li class="mb-1"><i class="bi bi-envelope"></i> ${escapeHtml(me.email)}</li>
      ${me.group_name ? `<li class="mb-1"><i class="bi bi-people"></i> Група ${escapeHtml(me.group_name)}</li>` : ''}
      <li><i class="bi bi-calendar-check"></i> З нами з ${new Date(me.created_at).toLocaleDateString('uk-UA')}</li>
    </ul>`;
}

// ---------- Статистика студента ----------

function renderStudent(stats) {
  const a = stats.assignments;
  const t = stats.personalTasks;

  document.getElementById('statCards').innerHTML =
    statCard('Середній бал', percentText(a.avg_percent), 'primary', 'bi-graph-up') +
    statCard('Здано робіт', `${a.submitted}/${a.total}`, 'success', 'bi-send-check') +
    statCard('Очікують здачі', a.pending, 'warning', 'bi-hourglass-split') +
    statCard('Прострочено', a.overdue + t.overdue, 'danger', 'bi-exclamation-octagon');

  const rows = stats.byCourse.length
    ? stats.byCourse
        .map(
          (c) => `
          <tr>
            <td>${escapeHtml(c.course_title)}</td>
            <td style="min-width: 160px">${progress(c.submitted, c.total)}</td>
            <td class="text-center">${c.graded}</td>
            <td class="text-center fw-semibold">${percentText(c.avg_percent)}</td>
          </tr>`
        )
        .join('')
    : '<tr><td colspan="4" class="text-center text-muted py-3">Дисциплін поки немає</td></tr>';

  document.getElementById('details').innerHTML = `
    <div class="col-12 col-lg-8">
      <div class="card h-100">
        <div class="card-header bg-white fw-semibold">Прогрес за дисциплінами</div>
        <div class="table-responsive">
          <table class="table align-middle mb-0">
            <thead class="table-light">
              <tr><th>Дисципліна</th><th>Здано</th><th class="text-center">Оцінено</th><th class="text-center">Середній бал</th></tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>
    </div>

    <div class="col-12 col-lg-4">
      <div class="card h-100">
        <div class="card-header bg-white fw-semibold">Особисті завдання</div>
        <div class="card-body">
          <p class="mb-1">Виконано ${t.done} з ${t.total}</p>
          ${progress(t.done, t.total, 'primary')}
          <ul class="list-unstyled small mt-3 mb-0">
            <li><i class="bi bi-circle text-secondary"></i> Не розпочато: ${t.total - t.done - t.in_progress}</li>
            <li><i class="bi bi-play-circle text-info"></i> В роботі: ${t.in_progress}</li>
            <li><i class="bi bi-exclamation-circle text-danger"></i> Прострочено: ${t.overdue}</li>
          </ul>
        </div>
      </div>
    </div>`;
}

// ---------- Статистика викладача ----------

function renderTeacher(stats) {
  const s = stats.summary;

  document.getElementById('statCards').innerHTML =
    statCard('Дисциплін', s.courses, 'primary', 'bi-journal-bookmark') +
    statCard('Завдань', s.assignments, 'info', 'bi-list-check') +
    statCard('На перевірку', s.to_review, 'warning', 'bi-hourglass-split') +
    statCard('Середній бал', percentText(s.avg_percent), 'success', 'bi-graph-up');

  const rows = stats.byCourse.length
    ? stats.byCourse
        .map((c) => {
          const expected = c.students * c.assignments; // скільки робіт мало б бути
          return `
          <tr>
            <td class="fw-semibold">${escapeHtml(c.course_title)}</td>
            <td>${escapeHtml(c.groups)}</td>
            <td class="text-center">${c.students}</td>
            <td class="text-center">${c.assignments}</td>
            <td style="min-width: 160px">${progress(c.submitted, expected)}</td>
            <td class="text-center">${c.graded} / ${c.submitted}</td>
            <td class="text-center fw-semibold">${percentText(c.avg_percent)}</td>
          </tr>`;
        })
        .join('')
    : '<tr><td colspan="7" class="text-center text-muted py-3">Дисциплін поки немає</td></tr>';

  document.getElementById('details').innerHTML = `
    <div class="col-12">
      <div class="card">
        <div class="card-header bg-white fw-semibold">Статистика за дисциплінами</div>
        <div class="table-responsive">
          <table class="table align-middle mb-0">
            <thead class="table-light">
              <tr>
                <th>Дисципліна</th><th>Групи</th><th class="text-center">Студентів</th>
                <th class="text-center">Завдань</th><th>Здано робіт</th>
                <th class="text-center">Перевірено</th><th class="text-center">Середній бал</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>
    </div>`;
}

// ---------- Старт ----------

async function loadProfile() {
  try {
    const [me, stats] = await Promise.all([api('/api/auth/me'), api('/api/stats/me')]);
    renderProfile(me);
    if (stats.role === 'teacher') renderTeacher(stats);
    else renderStudent(stats);
  } catch (err) {
    document.getElementById('profileCard').innerHTML = emptyState(err.message, 'bi-exclamation-triangle');
  }
}

loadProfile();
