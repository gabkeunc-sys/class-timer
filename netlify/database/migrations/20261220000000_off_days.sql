-- 과정별 휴강일 (YYYY-MM-DD 목록)
ALTER TABLE courses ADD COLUMN IF NOT EXISTS off_days JSONB NOT NULL DEFAULT '[]'::jsonb;
