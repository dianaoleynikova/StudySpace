const express = require('express');
const pool = require('../db');
const { authRequired, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(authRequired);

// ---------- Допоміжні функції ----------

// Перевіряє дані завдання з форми. Повертає текст помилки або null.
function validateAssignment({ title, deadline, maxScore }) {
  if (!title || !title.trim()) return 'Вкажіть назву завдання';
  if (!deadline || isNaN(new Date(deadline))) return 'Вкажіть коректний дедлайн';
  const score = Number(maxScore ?? 100);
  if (!Number.isInteger(score) || score <= 0) return 'Максимальна оцінка має бути цілим числом більше 0';
  return null;
}

// Завдання викладача (лише якщо воно з його дисципліни)
async function findTeacherAssignment(assignmentId, teacherId) {
  const result = await pool.query(
    `SELECT a.*, c.title AS course_title
     FROM assignments a JOIN courses c ON c.id = a.course_id
     WHERE a.id = $1 AND c.teacher_id = $2`,
    [assignmentId, teacherId]
  );
  return result.rows[0];
}

// Завдання, доступне студенту (дисципліна прив'язана до його групи)
async function findStudentAssignment(assignmentId, studentId) {
  const result = await pool.query(
    `SELECT a.*, c.title AS course_title, u.full_name AS teacher_name
     FROM assignments a
     JOIN courses c ON c.id = a.course_id
     JOIN users u ON u.id = c.teacher_id
     JOIN course_groups cg ON cg.course_id = c.id
     WHERE a.id = $1
       AND cg.group_id = (SELECT group_id FROM users WHERE id = $2)`,
    [assignmentId, studentId]
  );
  return result.rows[0];
}

// ---------- Перевірка робіт (викладач) ----------

// PUT /api/assignments/submissions/:id/grade — оцінити роботу
router.put('/submissions/:id/grade', requireRole('teacher'), async (req, res) => {
  const { score, comment } = req.body;

  try {
    // Знаходимо роботу і перевіряємо, що вона з дисципліни цього викладача
    const found = await pool.query(
      `SELECT s.id, a.max_score
       FROM submissions s
       JOIN assignments a ON a.id = s.assignment_id
       JOIN courses c ON c.id = a.course_id
       WHERE s.id = $1 AND c.teacher_id = $2`,
      [req.params.id, req.user.id]
    );
    const submission = found.rows[0];
    if (!submission) {
      return res.status(404).json({ message: 'Роботу не знайдено' });
    }

    const value = Number(score);
    if (!Number.isInteger(value) || value < 0 || value > submission.max_score) {
      return res
        .status(400)
        .json({ message: `Оцінка має бути цілим числом від 0 до ${submission.max_score}` });
    }

    const result = await pool.query(
      `UPDATE submissions
       SET score = $1, teacher_comment = $2, status = 'graded', graded_at = now()
       WHERE id = $3
       RETURNING *`,
      [value, comment || null, submission.id]
    );
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ---------- Список і перегляд завдань ----------

// GET /api/assignments — список завдань (різний для викладача і студента)
router.get('/', async (req, res) => {
  try {
    let result;

    if (req.user.role === 'teacher') {
      // Викладач: завдання з його дисциплін + скільки студентів здали та скільки перевірено
      result = await pool.query(
        `SELECT a.*, c.title AS course_title,
           (SELECT COUNT(*)::int FROM users u
              JOIN course_groups cg ON cg.group_id = u.group_id
              WHERE cg.course_id = a.course_id AND u.role = 'student') AS students_count,
           (SELECT COUNT(*)::int FROM submissions s
              WHERE s.assignment_id = a.id) AS submitted_count,
           (SELECT COUNT(*)::int FROM submissions s
              WHERE s.assignment_id = a.id AND s.status = 'graded') AS graded_count
         FROM assignments a
         JOIN courses c ON c.id = a.course_id
         WHERE c.teacher_id = $1
         ORDER BY a.deadline`,
        [req.user.id]
      );
    } else {
      // Студент: завдання з дисциплін його групи + статус його роботи
      result = await pool.query(
        `SELECT a.*, c.title AS course_title,
           s.id AS submission_id, s.score, s.teacher_comment, s.submitted_at,
           CASE
             WHEN s.status = 'graded' THEN 'graded'
             WHEN s.id IS NOT NULL    THEN 'submitted'
             WHEN a.deadline < now()  THEN 'overdue'
             ELSE 'pending'
           END AS status
         FROM assignments a
         JOIN courses c ON c.id = a.course_id
         JOIN course_groups cg ON cg.course_id = c.id
         LEFT JOIN submissions s ON s.assignment_id = a.id AND s.student_id = $1
         WHERE cg.group_id = (SELECT group_id FROM users WHERE id = $1)
         ORDER BY a.deadline`,
        [req.user.id]
      );
    }

    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/assignments/:id — одне завдання
router.get('/:id', async (req, res) => {
  try {
    if (req.user.role === 'teacher') {
      const assignment = await findTeacherAssignment(req.params.id, req.user.id);
      if (!assignment) return res.status(404).json({ message: 'Завдання не знайдено' });
      return res.json(assignment);
    }

    const assignment = await findStudentAssignment(req.params.id, req.user.id);
    if (!assignment) return res.status(404).json({ message: 'Завдання не знайдено' });

    // Студенту додаємо його власну роботу (якщо вже здавав)
    const sub = await pool.query(
      'SELECT * FROM submissions WHERE assignment_id = $1 AND student_id = $2',
      [assignment.id, req.user.id]
    );
    res.json({ ...assignment, submission: sub.rows[0] || null });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ---------- Керування завданнями (викладач) ----------

// POST /api/assignments — створити завдання
router.post('/', requireRole('teacher'), async (req, res) => {
  const { courseId, title, description, deadline, maxScore } = req.body;

  const error = validateAssignment(req.body);
  if (error) return res.status(400).json({ message: error });

  try {
    const course = await pool.query(
      'SELECT id FROM courses WHERE id = $1 AND teacher_id = $2',
      [courseId, req.user.id]
    );
    if (course.rowCount === 0) {
      return res.status(404).json({ message: 'Дисципліну не знайдено' });
    }

    const result = await pool.query(
      `INSERT INTO assignments (course_id, title, description, deadline, max_score)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [courseId, title.trim(), description || null, deadline, Number(maxScore ?? 100)]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// PUT /api/assignments/:id — редагувати завдання
router.put('/:id', requireRole('teacher'), async (req, res) => {
  const { title, description, deadline, maxScore } = req.body;

  const error = validateAssignment(req.body);
  if (error) return res.status(400).json({ message: error });

  try {
    const assignment = await findTeacherAssignment(req.params.id, req.user.id);
    if (!assignment) return res.status(404).json({ message: 'Завдання не знайдено' });

    const result = await pool.query(
      `UPDATE assignments
       SET title = $1, description = $2, deadline = $3, max_score = $4
       WHERE id = $5
       RETURNING *`,
      [title.trim(), description || null, deadline, Number(maxScore ?? 100), assignment.id]
    );
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// DELETE /api/assignments/:id — видалити завдання
router.delete('/:id', requireRole('teacher'), async (req, res) => {
  try {
    const assignment = await findTeacherAssignment(req.params.id, req.user.id);
    if (!assignment) return res.status(404).json({ message: 'Завдання не знайдено' });

    await pool.query('DELETE FROM assignments WHERE id = $1', [assignment.id]);
    res.json({ message: 'Завдання видалено' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/assignments/:id/submissions — усі студенти та їхні роботи
router.get('/:id/submissions', requireRole('teacher'), async (req, res) => {
  try {
    const assignment = await findTeacherAssignment(req.params.id, req.user.id);
    if (!assignment) return res.status(404).json({ message: 'Завдання не знайдено' });

    // Усі студенти прив'язаних груп; LEFT JOIN — щоб бачити і тих, хто не здав
    const result = await pool.query(
      `SELECT u.id AS student_id, u.full_name, g.name AS group_name,
         s.id AS submission_id, s.answer_text, s.link, s.submitted_at,
         s.status, s.score, s.teacher_comment, s.graded_at,
         (s.submitted_at > a.deadline) AS is_late
       FROM assignments a
       JOIN course_groups cg ON cg.course_id = a.course_id
       JOIN users u ON u.group_id = cg.group_id AND u.role = 'student'
       JOIN groups g ON g.id = u.group_id
       LEFT JOIN submissions s ON s.assignment_id = a.id AND s.student_id = u.id
       WHERE a.id = $1
       ORDER BY g.name, u.full_name`,
      [assignment.id]
    );

    res.json({ assignment, students: result.rows });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ---------- Здача роботи (студент) ----------

// POST /api/assignments/:id/submit — здати або оновити роботу
router.post('/:id/submit', requireRole('student'), async (req, res) => {
  const { answerText, link } = req.body;

  if ((!answerText || !answerText.trim()) && (!link || !link.trim())) {
    return res.status(400).json({ message: 'Додайте текст відповіді або посилання' });
  }
  if (link && link.trim() && !/^https?:\/\//i.test(link.trim())) {
    return res.status(400).json({ message: 'Посилання має починатися з http:// або https://' });
  }

  try {
    const assignment = await findStudentAssignment(req.params.id, req.user.id);
    if (!assignment) return res.status(404).json({ message: 'Завдання не знайдено' });

    // Якщо робота вже є — оновлюємо її, але лише поки її не оцінили
    const result = await pool.query(
      `INSERT INTO submissions (assignment_id, student_id, answer_text, link)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (assignment_id, student_id) DO UPDATE
         SET answer_text = EXCLUDED.answer_text,
             link = EXCLUDED.link,
             submitted_at = now()
         WHERE submissions.status <> 'graded'
       RETURNING *`,
      [assignment.id, req.user.id, answerText?.trim() || null, link?.trim() || null]
    );

    if (result.rowCount === 0) {
      return res.status(400).json({ message: 'Роботу вже оцінено, змінити її не можна' });
    }
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
