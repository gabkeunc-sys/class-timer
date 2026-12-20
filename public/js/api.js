// 데이터 접근: Netlify에서는 서버 API(DB), GitHub Pages에서는 브라우저 저장(검증 모드)
import { SEED, RETIRED_IDS, sanitize } from './seed.js';

export const LOCAL = location.hostname.endsWith('github.io') || new URLSearchParams(location.search).has('local');

const PLAN_KEY = 'ct_plan';
const SESSION_KEY = 'ct_local_session';

const fail = (msg, status) => Object.assign(new Error(msg), { status });

async function call(path, opt = {}) {
  const r = await fetch(path, { cache: 'no-store', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, ...opt });
  let body = {};
  try { body = await r.json(); } catch {}
  if (!r.ok) throw fail(body.error || `요청 실패 (${r.status})`, r.status);
  return body;
}

// 브라우저 저장값에 기본 과정이 빠져 있거나 기본 과정의 기간·주제가 비어 있으면 기본값으로 채움
function withSeed(p) {
  p.courses = p.courses.filter((c) => !RETIRED_IDS.includes(c.id));
  for (const sc of SEED.courses) {
    const c = p.courses.find((x) => x.id === sc.id);
    if (!c) { p.courses.push(JSON.parse(JSON.stringify(sc))); continue; }
    // 과거 기본값과 일치하는 항목만 정정하고 사용자가 고친 일정은 보존한다.
    if (c.id === 112 && c.start === '2026-10-06' && c.end === '2026-10-22' &&
        c.days.join() === '1,3' && !c.extra.length && !c.off.length && !c.topics.some(Boolean)) c.end = sc.end;
    if (c.id === 169 && c.start === '2025-12-01' && c.end === '2025-12-10' &&
        !c.days.length && !c.extra.length && !c.off.length && !c.topics.some(Boolean) &&
        c.periods.length === 8 && c.periods.every((p,i) =>
          p.s === String(i + 9).padStart(2,'0') + ':00' && p.e === String(i + 9).padStart(2,'0') + ':50' && p.bellS && p.bellE)) {
      c.periods = []; c.count = 0;
    }
    if (c.id === 171 && c.start === '2025-06-01' && c.end === '2025-06-30' &&
        c.name === '[KT] 에이블스쿨 KDT 멘토링 (취업준비생)' && !c.days.length &&
        !c.extra.length && !c.off.length && !c.topics.some(Boolean) &&
        (!c.periods.length || (c.periods.length === 8 && c.periods.every((p,i) =>
          p.s === String(i + 9).padStart(2,'0') + ':00' && p.e === String(i + 9).padStart(2,'0') + ':50' && p.bellS && p.bellE))))
      Object.assign(c, JSON.parse(JSON.stringify(sc)));
    if (!c.start && !c.end && sc.start) { c.start = sc.start; c.end = sc.end; }
    if (sc.topics.length && !c.topics.some((t) => t && t.trim())) c.topics = [...sc.topics];
  }
  if (!p.courses.some((c) => c.id === p.activeId)) p.activeId = SEED.activeId;
  return p;
}

export async function getPlan() {
  if (!LOCAL) return call('/api/courses');
  try {
    const s = localStorage.getItem(PLAN_KEY);
    if (s) { const p = sanitize(JSON.parse(s)); if (p) return withSeed(p); }
  } catch {}
  return JSON.parse(JSON.stringify(SEED));
}

export async function savePlan(plan) {
  if (!LOCAL) return call('/api/courses', { method: 'PUT', body: JSON.stringify(plan) });
  if (!sessionStorage.getItem(SESSION_KEY)) throw fail('로그인이 필요함', 401);
  const clean = sanitize(plan);
  if (!clean) throw fail('시간 계획 형식이 올바르지 않음', 400);
  localStorage.setItem(PLAN_KEY, JSON.stringify(clean));
  return clean;
}

export async function getSession() {
  if (!LOCAL) return call('/api/session');
  const id = sessionStorage.getItem(SESSION_KEY);
  return { loggedIn: !!id, email: id };
}

export async function login(id, password) {
  if (!LOCAL) return call('/api/session', { method: 'POST', body: JSON.stringify({ email: id, password }) });
  id = String(id || '').trim();
  if (!id || !password) throw fail('아이디와 비밀번호를 입력하세요', 400);
  sessionStorage.setItem(SESSION_KEY, id);
  return { loggedIn: true, email: id };
}

export async function logout() {
  if (!LOCAL) return call('/api/session', { method: 'DELETE' });
  sessionStorage.removeItem(SESSION_KEY);
  return { loggedIn: false };
}

// 검증 모드 표시
export function markLocal() {
  if (!LOCAL) return;
  const bar = document.createElement('div');
  bar.className = 'verify-bar';
  bar.textContent = 'GitHub Pages 검증 모드 · 데이터는 이 브라우저에만 저장됨 · 로그인은 아무 아이디·비밀번호로 통과';
  document.body.prepend(bar);
}
