const path = require('path');
const express = require('express');
const cors = require('cors');
require('dotenv').config();
const pool = require('./db');

const app = express();
app.use(cors());
app.use(express.json());

// ---------- API ----------
app.use('/api/auth', require('./routes/auth'));               // реєстрація, вхід, профіль
app.use('/api/courses', require('./routes/courses'));         // дисципліни та групи
app.use('/api/assignments', require('./routes/assignments')); // завдання, здача, перевірка
app.use('/api/tasks', require('./routes/tasks'));             // особисті завдання
app.use('/api/stats', require('./routes/stats'));             // статистика

// Перевірка, що сервер і база працюють
app.get('/api/health', async (req, res) => {
  try {
    const result = await pool.query('SELECT now()');
    res.json({ status: 'ok', dbTime: result.rows[0].now });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// ---------- Фронтенд ----------
// Сервер віддає файли з папки client, тому сайт відкривається на http://localhost:3000
app.use(express.static(path.join(__dirname, '..', 'client')));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Сервер запущено: http://localhost:${PORT}`));
