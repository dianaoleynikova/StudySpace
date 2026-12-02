# StudySpace

Платформа для планування навчання з ролями «студент» і «викладач».

## Запуск

1. Запустіть Postgres.app.
2. У терміналі:
   cd ~/Desktop/StudySpace/server
   node index.js
3. Відкрийте в браузері http://localhost:3000

Базу даних створює скрипт server/db/schema.sql (увага: він видаляє старі таблиці):
   psql -d studyspace -f ~/Desktop/StudySpace/server/db/schema.sql

## Структура

server/            бекенд (Node.js, Express, PostgreSQL)
  index.js         запуск сервера, підключення маршрутів, роздача фронтенду
  db.js            підключення до бази
  middleware/      перевірка токена і ролі
  routes/          auth, courses, assignments, tasks, stats
  db/schema.sql    структура бази даних
client/            фронтенд (HTML, CSS, Bootstrap, JavaScript)
  index.html       вхід і реєстрація
  tasks.html       завдання студента (список, фільтри, здача робіт)
  courses.html     дисципліни (викладач керує, студент переглядає)
  assignments.html завдання викладача
  review.html      перевірка робіт і оцінювання
  calendar.html    календар дедлайнів
  profile.html     особистий кабінет зі статистикою
