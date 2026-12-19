-- 과정 달력: 휴강일·보강일(YYYY-MM-DD 목록), 일차별 주제, 종료 예고 시보(분)
ALTER TABLE courses
  ADD COLUMN IF NOT EXISTS off_days   JSONB   NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS extra_days JSONB   NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS topics     JSONB   NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS warn_min   INTEGER NOT NULL DEFAULT 5;
