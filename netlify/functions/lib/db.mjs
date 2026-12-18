import crypto from 'node:crypto';
import { getDatabase } from '@netlify/database';

export const db = getDatabase();

const COOKIE = 'ct_session';
const MAX_AGE = 60 * 60 * 12; // 12시간

export const json = (body, status = 200, cookie) => {
  const headers = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
  if (cookie) headers['set-cookie'] = cookie;
  return new Response(JSON.stringify(body), { status, headers });
};

// ---------- 비밀번호 (scrypt) ----------
export function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('base64url');
  const hash = crypto.scryptSync(String(pw), salt, 64).toString('base64url');
  return `scrypt$${salt}$${hash}`;
}

export function checkPassword(pw, stored) {
  const [kind, salt, hash] = String(stored).split('$');
  if (kind !== 'scrypt' || !salt || !hash) return false;
  const a = crypto.scryptSync(String(pw), salt, 64);
  const b = Buffer.from(hash, 'base64url');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

// ---------- 세션 ----------
export async function createSession(adminId) {
  const token = crypto.randomBytes(32).toString('base64url');
  await db.sql`DELETE FROM sessions WHERE expires_at < now()`;
  await db.sql`INSERT INTO sessions (token_hash, admin_id, expires_at)
               VALUES (${sha(token)}, ${adminId}, now() + make_interval(secs => ${MAX_AGE}))`;
  return `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${MAX_AGE}`;
}

const tokenOf = (req) => {
  const m = (req.headers.get('cookie') || '').match(/(?:^|;\s*)ct_session=([^;]+)/);
  return m ? m[1] : null;
};

// 세션 쿠키로 로그인한 관리자를 찾는다
export async function currentAdmin(req) {
  const token = tokenOf(req);
  if (!token) return null;
  const rows = await db.sql`SELECT a.id, a.email FROM sessions s JOIN admins a ON a.id = s.admin_id
                            WHERE s.token_hash = ${sha(token)} AND s.expires_at > now()`;
  return rows[0] || null;
}

export async function endSession(req) {
  const token = tokenOf(req);
  if (token) await db.sql`DELETE FROM sessions WHERE token_hash = ${sha(token)}`;
  return `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}
