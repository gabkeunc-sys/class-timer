import { db, json, hashPassword, checkPassword, createSession, currentAdmin, endSession } from './lib/db.mjs';

// 관리자가 아직 없으면 환경변수 ADMIN_EMAIL·ADMIN_PASSWORD로 첫 관리자를 DB에 등록한다
async function bootstrap(email, password) {
  const [{ n }] = await db.sql`SELECT count(*)::int AS n FROM admins`;
  if (n > 0) return null;
  const envEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const envPass = process.env.ADMIN_PASSWORD || '';
  if (!envEmail || !envPass || email !== envEmail || password !== envPass) return null;
  const rows = await db.sql`INSERT INTO admins (email, password_hash) VALUES (${email}, ${hashPassword(password)})
                            ON CONFLICT (email) DO NOTHING RETURNING id, email`;
  return rows[0] || null;
}

// GET: 로그인 상태 / POST: 로그인 / DELETE: 로그아웃
export default async (req) => {
  if (req.method === 'GET') {
    const admin = await currentAdmin(req);
    return json({ loggedIn: !!admin, email: admin ? admin.email : null });
  }

  if (req.method === 'POST') {
    let body;
    try {
      body = await req.json();
    } catch {
      return json({ error: '잘못된 요청' }, 400);
    }
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (!email || !password) return json({ error: '아이디와 비밀번호를 입력하세요' }, 400);

    const rows = await db.sql`SELECT id, email, password_hash FROM admins WHERE email = ${email}`;
    let admin = rows[0] && checkPassword(password, rows[0].password_hash) ? rows[0] : null;
    if (!admin && !rows[0]) admin = await bootstrap(email, password);
    if (!admin) return json({ error: '아이디 또는 비밀번호가 맞지 않음' }, 401);

    const cookie = await createSession(admin.id);
    return json({ loggedIn: true, email: admin.email }, 200, cookie);
  }

  if (req.method === 'DELETE') return json({ loggedIn: false }, 200, await endSession(req));

  return json({ error: '지원하지 않는 요청' }, 405);
};

export const config = { path: '/api/session' };
