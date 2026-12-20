-- Keep a recoverable copy of the original seven courses and selection before replacing defaults.
CREATE TABLE IF NOT EXISTS course_plan_archive (
  version text PRIMARY KEY, data jsonb NOT NULL, archived_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO course_plan_archive (version, data)
SELECT 'before-history-20261220', jsonb_build_object(
  'activeId', (SELECT value FROM settings WHERE key='active_course_id'),
  'courses', jsonb_agg(to_jsonb(c) ORDER BY c.sort_order))
FROM courses c WHERE id BETWEEN 1 AND 7
ON CONFLICT (version) DO NOTHING;
