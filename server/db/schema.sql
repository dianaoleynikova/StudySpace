DROP TABLE IF EXISTS personal_tasks, submissions, assignments,
  course_groups, courses, users, groups CASCADE;

CREATE TABLE groups (
  id   SERIAL PRIMARY KEY,
  name VARCHAR(20) NOT NULL UNIQUE
);

CREATE TABLE users (
  id            SERIAL PRIMARY KEY,
  full_name     VARCHAR(100) NOT NULL,
  email         VARCHAR(100) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          VARCHAR(10) NOT NULL CHECK (role IN ('student', 'teacher')),
  group_id      INT REFERENCES groups(id) ON DELETE SET NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE courses (
  id          SERIAL PRIMARY KEY,
  title       VARCHAR(150) NOT NULL,
  description TEXT,
  teacher_id  INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE course_groups (
  course_id INT REFERENCES courses(id) ON DELETE CASCADE,
  group_id  INT REFERENCES groups(id)  ON DELETE CASCADE,
  PRIMARY KEY (course_id, group_id)
);

CREATE TABLE assignments (
  id          SERIAL PRIMARY KEY,
  course_id   INT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  title       VARCHAR(150) NOT NULL,
  description TEXT,
  deadline    TIMESTAMPTZ NOT NULL,
  max_score   INT NOT NULL DEFAULT 100 CHECK (max_score > 0),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE submissions (
  id              SERIAL PRIMARY KEY,
  assignment_id   INT NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  student_id      INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  answer_text     TEXT,
  link            TEXT,
  submitted_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  status          VARCHAR(10) NOT NULL DEFAULT 'submitted'
                  CHECK (status IN ('submitted', 'graded')),
  score           INT CHECK (score >= 0),
  teacher_comment TEXT,
  graded_at       TIMESTAMPTZ,
  UNIQUE (assignment_id, student_id)
);

CREATE TABLE personal_tasks (
  id          SERIAL PRIMARY KEY,
  user_id     INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title       VARCHAR(150) NOT NULL,
  subject     VARCHAR(100),
  description TEXT,
  deadline    TIMESTAMPTZ,
  priority    VARCHAR(10) NOT NULL DEFAULT 'medium'
              CHECK (priority IN ('low', 'medium', 'high')),
  status      VARCHAR(15) NOT NULL DEFAULT 'todo'
              CHECK (status IN ('todo', 'in_progress', 'done')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX ON assignments (course_id);
CREATE INDEX ON submissions (student_id);
CREATE INDEX ON personal_tasks (user_id);
