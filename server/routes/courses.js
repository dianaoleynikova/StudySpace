const express = require('express');
const pool = require('../db');
const { authRequired, requireRole } = require('../middleware/auth');

const router = express.Router();

// Усі маршрути дисциплін доступні лише після входу
router.use(authRequired);

// Перевіряє, що дисципліна існує і належить цьому викладачу
async function findOwnCourse(courseId, teacherId) {
  const result = await pool.query(
    'SELECT * FROM courses WHERE id = $1 AND teacher_id = $2',
    [courseId, teacherId]
  );
  return result.rows[0]; // undefined, якщо не знайдено
}

// GET /api/courses — список дисциплін (різний для викладача і студента)
router.get('/', async (req, res) => {
  try {
    let result;

    if (req.user.role === 'teacher') {
      // Викладач бачить свої дисципліни разом із прив'язаними групами
      result = await pool.query(
        `SELECT c.*,
           COALESCE((
             SELECT json_agg(json_build_object('id', g.id, 'name', g.name) ORDER BY g.name)
             FROM course_groups cg JOIN groups g ON g.id = cg.group_id
             WHERE cg.course_id = c.id
           ), '[]') AS groups,
           (SELECT COUNT(*)::int FROM assignments a WHERE a.course_id = c.id) AS assignments_count
         FROM courses c
         WHERE c.teacher_id = $1
         ORDER BY c.created_at DESC`,
        [req.user.id]
      );
    } else {
      // Студент бачить дисципліни, до яких прив'язана його група
      result = await pool.query(
        `SELECT c.*, u.full_name AS teacher_name,
           (SELECT COUNT(*)::int FROM assignments a WHERE a.course_id = c.id) AS assignments_count
         FROM courses c
         JOIN course_groups cg ON cg.course_id = c.id
         JOIN users u ON u.id = c.teacher_id
         WHERE cg.group_id = (SELECT group_id FROM users WHERE id = $1)
         ORDER BY c.title`,
        [req.user.id]
      );
    }

    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/courses — створити дисципліну (лише викладач)
router.post('/', requireRole('teacher'), async (req, res) => {
  const { title, description } = req.body;

  if (!title || !title.trim()) {
    return res.status(400).json({ message: 'Вкажіть назву дисципліни' });
  }

  try {
    const result = await pool.query(
      `INSERT INTO courses (title, description, teacher_id)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [title.trim(), description || null, req.user.id]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// PUT /api/courses/:id — змінити назву або опис
router.put('/:id', requireRole('teacher'), async (req, res) => {
  const { title, description } = req.body;

  if (!title || !title.trim()) {
    return res.status(400).json({ message: 'Вкажіть назву дисципліни' });
  }

  try {
    const result = await pool.query(
      `UPDATE courses SET title = $1, description = $2
       WHERE id = $3 AND teacher_id = $4
       RETURNING *`,
      [title.trim(), description || null, req.params.id, req.user.id]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ message: 'Дисципліну не знайдено' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// DELETE /api/courses/:id — видалити дисципліну (разом з її завданнями)
router.delete('/:id', requireRole('teacher'), async (req, res) => {
  try {
    const result = await pool.query(
      'DELETE FROM courses WHERE id = $1 AND teacher_id = $2',
      [req.params.id, req.user.id]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ message: 'Дисципліну не знайдено' });
    }
    res.json({ message: 'Дисципліну видалено' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/courses/:id/groups — прив'язати групу до дисципліни
router.post('/:id/groups', requireRole('teacher'), async (req, res) => {
  const { groupName } = req.body;
  if (!groupName || !groupName.trim()) {
    return res.status(400).json({ message: 'Вкажіть назву групи' });
  }

  try {
    const course = await findOwnCourse(req.params.id, req.user.id);
    if (!course) {
      return res.status(404).json({ message: 'Дисципліну не знайдено' });
    }

    // Знаходимо групу або створюємо, якщо її ще немає
    const group = await pool.query(
      `INSERT INTO groups (name) VALUES ($1)
       ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
       RETURNING id, name`,
      [groupName.trim().toUpperCase()]
    );

    // ON CONFLICT DO NOTHING — якщо група вже прив'язана, нічого не робимо
    await pool.query(
      `INSERT INTO course_groups (course_id, group_id) VALUES ($1, $2)
       ON CONFLICT DO NOTHING`,
      [course.id, group.rows[0].id]
    );

    res.status(201).json(group.rows[0]);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// DELETE /api/courses/:id/groups/:groupId — відв'язати групу
router.delete('/:id/groups/:groupId', requireRole('teacher'), async (req, res) => {
  try {
    const course = await findOwnCourse(req.params.id, req.user.id);
    if (!course) {
      return res.status(404).json({ message: 'Дисципліну не знайдено' });
    }

    await pool.query(
      'DELETE FROM course_groups WHERE course_id = $1 AND group_id = $2',
      [course.id, req.params.groupId]
    );
    res.json({ message: 'Групу відв’язано' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
