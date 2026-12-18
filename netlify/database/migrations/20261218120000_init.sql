-- 관리자 계정, 로그인 세션, 과정별 시간 계획, 설정

CREATE TABLE admins (
  id            SERIAL PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  admin_id   INTEGER NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE courses (
  id          BIGINT PRIMARY KEY,
  name        TEXT NOT NULL,
  start_date  DATE,
  end_date    DATE,
  days        JSONB NOT NULL DEFAULT '[]'::jsonb,
  first_time  TEXT NOT NULL DEFAULT '09:00',
  class_min   INTEGER NOT NULL DEFAULT 50,
  break_min   INTEGER NOT NULL DEFAULT 10,
  lunch_s     TEXT,
  lunch_e     TEXT,
  periods     JSONB NOT NULL DEFAULT '[]'::jsonb,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE settings (
  key   TEXT PRIMARY KEY,
  value JSONB NOT NULL
);

-- 지난 과정 기본 데이터
INSERT INTO courses (id, name, start_date, end_date, days, first_time, class_min, break_min, lunch_s, lunch_e, periods, sort_order) VALUES
  (1, '한경', NULL, NULL, '[]'::jsonb, '09:00', 50, 10, '11:50', '13:00', '[{"s":"09:00","e":"09:50","bellS":true,"bellE":true},{"s":"10:00","e":"10:50","bellS":true,"bellE":true},{"s":"11:00","e":"11:50","bellS":true,"bellE":true},{"s":"13:00","e":"13:50","bellS":true,"bellE":true},{"s":"14:00","e":"14:50","bellS":true,"bellE":true},{"s":"15:00","e":"15:50","bellS":true,"bellE":true},{"s":"16:00","e":"16:50","bellS":true,"bellE":true},{"s":"17:00","e":"17:50","bellS":true,"bellE":true}]'::jsonb, 0),
  (2, '소상공인을 위한 AX 과정', NULL, NULL, '[]'::jsonb, '09:30', 50, 10, '12:20', '14:00', '[{"s":"09:30","e":"10:20","bellS":true,"bellE":true},{"s":"10:30","e":"11:20","bellS":true,"bellE":true},{"s":"11:30","e":"12:20","bellS":true,"bellE":true},{"s":"14:00","e":"14:50","bellS":true,"bellE":true},{"s":"15:00","e":"15:50","bellS":true,"bellE":true},{"s":"16:00","e":"16:50","bellS":true,"bellE":true}]'::jsonb, 1),
  (3, '양자컴퓨팅 과정', NULL, NULL, '[]'::jsonb, '19:00', 50, 10, NULL, NULL, '[{"s":"19:00","e":"19:50","bellS":true,"bellE":true},{"s":"20:00","e":"20:50","bellS":true,"bellE":true},{"s":"21:00","e":"21:50","bellS":true,"bellE":true},{"s":"22:00","e":"22:50","bellS":true,"bellE":true}]'::jsonb, 2),
  (4, '엘지디스플레이', NULL, NULL, '[]'::jsonb, '08:30', 40, 20, '12:10', '13:30', '[{"s":"08:30","e":"09:10","bellS":true,"bellE":true},{"s":"09:30","e":"10:10","bellS":true,"bellE":true},{"s":"10:30","e":"11:10","bellS":true,"bellE":true},{"s":"11:30","e":"12:10","bellS":true,"bellE":true},{"s":"13:30","e":"14:10","bellS":true,"bellE":true},{"s":"14:30","e":"15:10","bellS":true,"bellE":true},{"s":"15:30","e":"16:10","bellS":true,"bellE":true},{"s":"16:30","e":"17:10","bellS":true,"bellE":true}]'::jsonb, 3),
  (5, '온디바이스 AI', NULL, NULL, '[]'::jsonb, '18:30', 45, 15, NULL, NULL, '[{"s":"18:30","e":"19:15","bellS":true,"bellE":true},{"s":"19:30","e":"20:15","bellS":true,"bellE":true},{"s":"20:30","e":"21:15","bellS":true,"bellE":true},{"s":"21:30","e":"22:15","bellS":true,"bellE":true}]'::jsonb, 4),
  (6, '토요세미나', NULL, NULL, '[5]'::jsonb, '09:00', 50, 10, NULL, NULL, '[{"s":"09:00","e":"09:50","bellS":false,"bellE":true},{"s":"10:00","e":"10:50","bellS":false,"bellE":true},{"s":"11:00","e":"11:50","bellS":false,"bellE":true},{"s":"12:00","e":"12:50","bellS":false,"bellE":true},{"s":"13:00","e":"13:50","bellS":false,"bellE":true}]'::jsonb, 5),
  (7, '시간만', NULL, NULL, '[]'::jsonb, '09:00', 50, 10, NULL, NULL, '[]'::jsonb, 6);
INSERT INTO settings (key, value) VALUES ('active_course_id', '1'::jsonb);
