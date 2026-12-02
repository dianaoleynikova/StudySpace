const jwt = require('jsonwebtoken');

// Перевіряє, що користувач увійшов (є дійсний токен)
function authRequired(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({ message: 'Потрібна авторизація' });
  }

  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET); // { id, role }
    next();
  } catch {
    res.status(401).json({ message: 'Недійсний або прострочений токен' });
  }
}

// Пропускає лише користувачів із вказаними ролями
function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ message: 'Недостатньо прав' });
    }
    next();
  };
}

module.exports = { authRequired, requireRole };
