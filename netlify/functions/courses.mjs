import { db, json, currentAdmin } from './lib/db.mjs';
import { sanitize } from '../../public/js/seed.js';

async function readPlan() {
  const rows = await db.sql`SELECT id, name, start_date::text AS start, end_date::text AS end, days, off_days, extra_days, topics, warn_min, first_time,
                                   class_min, break_min, lunch_s, lunch_e, periods, history_meta
                            FROM courses ORDER BY sort_order, id`;
  const courses = rows.map((r) => ({
    id: Number(r.id),
    name: r.name,
    start: r.start || r.history_meta?.startMonth || '',
    end: r.end || r.history_meta?.endMonth || '',
    ...(r.history_meta?.note ? { note: r.history_meta.note } : {}),
    ...(r.history_meta?.clockHours ? { clockHours: true } : {}),
    days: r.days || [],
    off: r.off_days || [],
    extra: r.extra_days || [],
    topics: r.topics || [],
    warnMin: r.warn_min ?? 5,
    first: r.first_time,
    classMin: r.class_min,
    breakMin: r.break_min,
    count: (r.periods || []).length,
    lunchS: r.lunch_s || '',
    lunchE: r.lunch_e || '',
    periods: r.periods || []
  }));
  const set = await db.sql`SELECT value FROM settings WHERE key = 'active_course_id'`;
  const activeId = set[0] ? Number(set[0].value) : courses[0]?.id ?? null;
  return { activeId, courses };
}

// 과정 전체를 한 트랜잭션으로 바꿔 저장한다
async function writePlan(plan) {
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM courses');
    let i = 0;
    for (const c of plan.courses) {
      await client.query(
        `INSERT INTO courses (id, name, start_date, end_date, days, off_days, extra_days, topics, warn_min, first_time, class_min, break_min, lunch_s, lunch_e, periods, sort_order, history_meta, updated_at)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7::jsonb, $8::jsonb, $9, $10, $11, $12, $13, $14, $15::jsonb, $16, $17::jsonb, now())`,
        [c.id, c.name, c.start.length === 10 ? c.start : null, c.end.length === 10 ? c.end : null, JSON.stringify(c.days), JSON.stringify(c.off), JSON.stringify(c.extra),
          JSON.stringify(c.topics), c.warnMin, c.first, c.classMin, c.breakMin,
          c.lunchS || null, c.lunchE || null, JSON.stringify(c.periods), i++, JSON.stringify({
            startMonth: c.start.length === 7 ? c.start : undefined,
            endMonth: c.end.length === 7 ? c.end : undefined,
            note: c.note, clockHours: c.clockHours
          })]
      );
    }
    await client.query(
      `INSERT INTO settings (key, value) VALUES ('active_course_id', $1::jsonb)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
      [JSON.stringify(plan.activeId)]
    );
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

// GET: 누구나 시간 계획을 읽음 / PUT: 로그인한 관리자만 저장
export default async (req) => {
  if (req.method === 'GET') return json(await readPlan());

  if (req.method === 'PUT') {
    if (!(await currentAdmin(req))) return json({ error: '로그인이 필요함' }, 401);
    let body;
    try {
      body = await req.json();
    } catch {
      return json({ error: '잘못된 요청' }, 400);
    }
    const clean = sanitize(body);
    if (!clean) return json({ error: '시간 계획 형식이 올바르지 않음' }, 400);
    await writePlan(clean);
    return json(await readPlan());
  }

  return json({ error: '지원하지 않는 요청' }, 405);
};

export const config = { path: '/api/courses' };
