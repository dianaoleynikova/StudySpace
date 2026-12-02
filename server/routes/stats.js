const express = require('express');
const pool = require('../db');
const { authRequired } = require('../middleware/auth');

const router = express.Router();
router.use(authRequired);

// Завдання студента разом з його роботами — спільна частина кількох запитів
// (WITH ... AS — тимчасова «таблиця», яку можна використати далі в запиті)
const STUDENT_ASSIGNMENTS = `
  WITH my AS (
    SELECT a.id, a.course_id, a.deadline, a.max_score, c.title AS course_title,
           s.id AS submission_id, s.status, s.score
    FROM assignments a
    JOIN courses c ON c.id = a.course_id
    JOIN course_groups cg ON cg.course_id = c.id
    LEFT JOIN submissions s ON s.assignment_id = a.id AND s.student_id = $1
    WHERE cg.group_id = (SELECT group_id FROM users WHERE id = $1)
  )`;

async function studentStats(userId) {
  // Загальні показники за завданнями викладачів
  const summary = await pool.query(
    `${STUDENT_ASSIGNMENTS}
     SELECT COUNT(*)::int AS total,
       COUNT(submission_id)::int AS submitted,
       (COUNT(*) FILTER (WHERE status = 'graded'))::int AS graded,
       (COUNT(*) FILTER (WHERE submission_id IS NULL AND deadline < now()))::int AS overdue,
       (COUNT(*) FILTER (WHERE submission_id IS NULL AND deadline >= now()))::int AS pending,
       ROUND(AVG(score * 100.0 / max_score) FILTER (WHERE status = 'graded'), 1)::float AS avg_percent
     FROM my`,
    [userId]
  );

  // Ті самі показники окремо по кожній дисципліні
  const byCourse = await pool.query(
    `${STUDENT_ASSIGNMENTS}
     SELECT course_id, course_title,
       COUNT(*)::int AS total,
       COUNT(submission_id)::int AS submitted,
       (COUNT(*) FILTER (WHERE status = 'graded'))::int AS graded,
       ROUND(AVG(score * 100.0 / max_score) FILTER (WHERE status = 'graded'), 1)::float AS avg_percent
     FROM my
     GROUP BY course_id, course_title
     ORDER BY course_title`,
    [userId]
  );

  // Особисті завдання
  const tasks = await pool.query(
    `SELECT COUNT(*)::int AS total,
       (COUNT(*) FILTER (WHERE status = 'done'))::int AS done,
       (COUNT(*) FILTER (WHERE status = 'in_progress'))::int AS in_progress,
       (COUNT(*) FILTER (WHERE status <> 'done' AND deadline < now()))::int AS overdue
     FROM personal_tasks WHERE user_id = $1`,
    [userId]
  );

  return {
    role: 'student',
    assignments: summary.rows[0],
    byCourse: byCourse.rows,
    personalTasks: tasks.rows[0],
  };
}

async function teacherStats(userId) {
  const summary = await pool.query(
    `SELECT
       (SELECT COUNT(*)::int FROM courses WHERE teacher_id = $1) AS courses,
       (SELECT COUNT(*)::int FROM assignments a
          JOIN courses c ON c.id = a.course_id WHERE c.teacher_id = $1) AS assignments,
       (SELECT COUNT(*)::int FROM submissions s
          JOIN assignments a ON a.id = s.assignment_id
          JOIN courses c ON c.id = a.course_id
          WHERE c.teacher_id = $1 AND s.status = 'submitted') AS to_review,
       (SELECT ROUND(AVG(s.score * 100.0 / a.max_score), 1)::float FROM submissions s
          JOIN assignments a ON a.id = s.assignment_id
          JOIN courses c ON c.id = a.course_id
          WHERE c.teacher_id = $1 AND s.status = 'graded') AS avg_percent`,
    [userId]
  );

  // По кожній дисципліні: скільки студентів, завдань, зданих і перевірених робіт
  const byCourse = await pool.query(
    `SELECT c.id AS course_id, c.title AS course_title,
       COALESCE((SELECT string_agg(g.name, ', ' ORDER BY g.name)
                 FROM course_groups cg JOIN groups g ON g.id = cg.group_id
                 WHERE cg.course_id = c.id), '—') AS groups,
       (SELECT COUNT(*)::int FROM users u
          JOIN course_groups cg ON cg.group_id = u.group_id
          WHERE cg.course_id = c.id AND u.role = 'student') AS students,
       (SELECT COUNT(*)::int FROM assignments a WHERE a.course_id = c.id) AS assignments,
       (SELECT COUNT(*)::int FROM submissions s
          JOIN assignments a ON a.id = s.assignment_id WHERE a.course_id = c.id) AS submitted,
       (SELECT COUNT(*)::int FROM submissions s
          JOIN assignments a ON a.id = s.assignment_id
          WHERE a.course_id = c.id AND s.status = 'graded') AS graded,
       (SELECT ROUND(AVG(s.score * 100.0 / a.max_score), 1)::float FROM submissions s
          JOIN assignments a ON a.id = s.assignment_id
          WHERE a.course_id = c.id AND s.status = 'graded') AS avg_percent
     FROM courses c
     WHERE c.teacher_id = $1
     ORDER BY c.title`,
    [userId]
  );

  return { role: 'teacher', summary: summary.rows[0], byCourse: byCourse.rows };
}

// GET /api/stats/me — статистика для особистого кабінету
router.get('/me', async (req, res) => {
  try {
    const stats =
      req.user.role === 'teacher'
        ? await teacherStats(req.user.id)
        : await studentStats(req.user.id);
    res.json(stats);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
