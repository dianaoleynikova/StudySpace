const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../db');
const { authRequired } = require('../middleware/auth');

const router = express.Router();

function makeToken(user) {
  return jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET, {
    expiresIn: '7d',
  });
}

// POST /api/auth/register — реєстрація
router.post('/register', async (req, res) => {
  const { fullName, email, password, role, groupName } = req.body;

  if (!fullName || !email || !password || !role) {
    return res.status(400).json({ message: "Заповніть усі обов'язкові поля" });
  }
  if (!['student', 'teacher'].includes(role)) {
    return res.status(400).json({ message: 'Невідома роль' });
  }
  if (password.length < 6) {
    return res.status(400).json({ message: 'Пароль має містити щонайменше 6 символів' });
  }
  if (role === 'student' && !groupName) {
    return res.status(400).json({ message: 'Студент має вказати групу' });
  }

  try {
    const normEmail = email.trim().toLowerCase();

    const exists = await pool.query('SELECT id FROM users WHERE email = $1', [normEmail]);
    if (exists.rowCount > 0) {
      return res.status(409).json({ message: 'Користувач з таким email вже існує' });
    }

    // Для студента знаходимо групу або створюємо нову
    let groupId = null;
    if (role === 'student') {
      const group = await pool.query(
        `INSERT INTO groups (name) VALUES ($1)
         ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
         RETURNING id`,
        [groupName.trim().toUpperCase()]
      );
      groupId = group.rows[0].id;
    }

    const hash = await bcrypt.hash(password, 10);

    const result = await pool.query(
      `INSERT INTO users (full_name, email, password_hash, role, group_id)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, full_name, email, role, group_id`,
      [fullName.trim(), normEmail, hash, role, groupId]
    );

    const user = result.rows[0];
    res.status(201).json({ token: makeToken(user), user });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/auth/login — вхід
router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ message: 'Введіть email і пароль' });
  }

  try {
    const result = await pool.query('SELECT * FROM users WHERE email = $1', [
      email.trim().toLowerCase(),
    ]);
    const user = result.rows[0];

    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ message: 'Невірний email або пароль' });
    }

    delete user.password_hash;
    res.json({ token: makeToken(user), user });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/auth/me — дані поточного користувача
router.get('/me', authRequired, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT u.id, u.full_name, u.email, u.role, u.created_at, g.name AS group_name
       FROM users u
       LEFT JOIN groups g ON g.id = u.group_id
       WHERE u.id = $1`,
      [req.user.id]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ message: 'Користувача не знайдено' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
