// 기본 과정 데이터(SEED)를 마이그레이션용 INSERT 문으로 출력한다
import { SEED } from '../public/js/seed.js';
const q = (v) => (v === '' || v == null ? 'NULL' : `'${String(v).replace(/'/g, "''")}'`);
const rows = SEED.courses.map((c, i) =>
  `  (${c.id}, ${q(c.name)}, NULL, NULL, '${JSON.stringify(c.days)}'::jsonb, '${c.first}', ${c.classMin}, ${c.breakMin}, ${q(c.lunchS)}, ${q(c.lunchE)}, ${q(JSON.stringify(c.periods))}::jsonb, ${i})`
);
console.log(`INSERT INTO courses (id, name, start_date, end_date, days, first_time, class_min, break_min, lunch_s, lunch_e, periods, sort_order) VALUES\n${rows.join(',\n')};`);
console.log(`INSERT INTO settings (key, value) VALUES ('active_course_id', '${SEED.activeId}'::jsonb);`);
