-- 시험용 기본 과정(1~7번)을 지우고 엔코아 과정을 대시보드 기본 과정으로 함
DELETE FROM courses WHERE id BETWEEN 1 AND 7;
INSERT INTO settings (key, value) VALUES ('active_course_id', '8'::jsonb)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;
