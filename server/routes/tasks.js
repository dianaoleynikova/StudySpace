const express = require('express');
const pool = require('../db');
const { authRequired } = require('../middleware/auth');

const router = express.Router();
router.use(authRequired);

const PRIORITIES = ['low', 'medium', 'high'];
const STATUSES = ['todo', 'in_progress', 'done'];

// Перевіряє дані особистого завдання. Повертає текст помилки або null.
function validateTask({ title, priority, status, deadline }) {
  if (!title || !title.trim()) return 'Вкажіть назву завдання';
  if (priority && !PRIORITIES.includes(priority)) return 'Невідомий пріоритет';
  if (status && !STATUSES.includes(status)) return 'Невідомий статус';
  if (deadline && isNaN(new Date(deadline))) return 'Некоректний дедлайн';
  return null;
}

// GET /api/tasks — мої особисті завдання
router.get('/', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT * FROM personal_tasks
       WHERE user_id = $1
       ORDER BY status = 'done', deadline NULLS LAST, created_at DESC`,
      [req.user.id]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/tasks — створити особисте завдання
router.post('/', async (req, res) => {
  const { title, subject, description, deadline, priority, status } = req.body;

  const error = validateTask(req.body);
  if (error) return res.status(400).json({ message: error });

  try {
    const result = await pool.query(
      `INSERT INTO personal_tasks (user_id, title, subject, description, deadline, priority, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        req.user.id,
        title.trim(),
        subject?.trim() || null,
        description || null,
        deadline || null,
        priority || 'medium',
        status || 'todo',
      ]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// PUT /api/tasks/:id — редагувати завдання повністю
router.put('/:id', async (req, res) => {
  const { title, subject, description, deadline, priority, status } = req.body;

  const error = validateTask(req.body);
  if (error) return res.status(400).json({ message: error });

  try {
    // user_id у WHERE — щоб не можна було змінити чуже завдання
    const result = await pool.query(
      `UPDATE personal_tasks
       SET title = $1, subject = $2, description = $3, deadline = $4, priority = $5, status = $6
       WHERE id = $7 AND user_id = $8
       RETURNING *`,
      [
        title.trim(),
        subject?.trim() || null,
        description || null,
        deadline || null,
        priority || 'medium',
        status || 'todo',
        req.params.id,
        req.user.id,
      ]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ message: 'Завдання не знайдено' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// PATCH /api/tasks/:id/status — змінити лише статус (наприклад, «виконано»)
router.patch('/:id/status', async (req, res) => {
  const { status } = req.body;
  if (!STATUSES.includes(status)) {
    return res.status(400).json({ message: 'Невідомий статус' });
  }

  try {
    const result = await pool.query(
      `UPDATE personal_tasks SET status = $1
       WHERE id = $2 AND user_id = $3
       RETURNING *`,
      [status, req.params.id, req.user.id]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ message: 'Завдання не знайдено' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// DELETE /api/tasks/:id — видалити завдання
router.delete('/:id', async (req, res) => {
  try {
    const result = await pool.query(
      'DELETE FROM personal_tasks WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user.id]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ message: 'Завдання не знайдено' });
    }
    res.json({ message: 'Завдання видалено' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
