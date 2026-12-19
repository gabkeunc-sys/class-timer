// 과정 시간 계획의 공통 규칙과 기본 데이터 (브라우저와 Netlify 함수가 함께 씀)

export const toM = (t) => {
  if (!t) return null;
  const [h, m] = String(t).split(':').map(Number);
  return h * 60 + m;
};

export const toT = (m) =>
  String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');

// 첫 교시 시작·수업 시간·쉬는 시간·교시 수·점심 시간으로 교시를 만든다
export function buildPeriods(c) {
  const ls = toM(c.lunchS);
  const le = toM(c.lunchE);
  const cls = Number(c.classMin) || 50;
  const brk = Number(c.breakMin) || 0;
  let t = toM(c.first) ?? 540;
  const out = [];
  for (let i = 0; i < (Number(c.count) || 0); i++) {
    if (ls !== null && le !== null && t < le && t + cls > ls) t = Math.max(t, le);
    out.push({ s: toT(t), e: toT(t + cls), bellS: true, bellE: true });
    t += cls + brk;
  }
  return out;
}

function C(id, name, days, first, classMin, breakMin, count, lunchS, lunchE, startBell = true) {
  const c = { id, name, start: '', end: '', days, off: [], first, classMin, breakMin, count, lunchS, lunchE };
  c.periods = buildPeriods(c).map((p) => ({ ...p, bellS: startBell }));
  return c;
}

export const SEED = {
  activeId: 1,
  courses: [
    C(1, '한경', [], '09:00', 50, 10, 8, '11:50', '13:00'),
    C(2, '소상공인을 위한 AX 과정', [], '09:30', 50, 10, 6, '12:20', '14:00'),
    C(3, '양자컴퓨팅 과정', [], '19:00', 50, 10, 4, '', ''),
    C(4, '엘지디스플레이', [], '08:30', 40, 20, 8, '12:10', '13:30'),
    C(5, '온디바이스 AI', [], '18:30', 45, 15, 4, '', ''),
    C(6, '토요세미나', [5], '09:00', 50, 10, 5, '', '', false),
    C(7, '시간만', [], '09:00', 50, 10, 0, '', '')
  ]
};

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

// 저장 전에 형식을 검사하고 필요한 값만 남긴다
export function sanitize(data) {
  if (!data || !Array.isArray(data.courses) || data.courses.length > 100) return null;
  const courses = [];
  for (const c of data.courses) {
    if (!c || typeof c.name !== 'string') return null;
    const periods = Array.isArray(c.periods) ? c.periods : [];
    if (periods.length > 24) return null;
    const ps = [];
    for (const p of periods) {
      if (!HHMM.test(p.s) || !HHMM.test(p.e)) return null;
      ps.push({ s: p.s, e: p.e, bellS: !!p.bellS, bellE: !!p.bellE });
    }
    courses.push({
      id: Number(c.id) || Date.now(),
      name: c.name.slice(0, 80),
      start: DATE.test(c.start) ? c.start : '',
      end: DATE.test(c.end) ? c.end : '',
      days: Array.isArray(c.days) ? c.days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6) : [],
      off: Array.isArray(c.off) ? [...new Set(c.off.filter((d) => DATE.test(d)))].sort().slice(0, 366) : [],
      first: HHMM.test(c.first) ? c.first : '09:00',
      classMin: Math.min(240, Math.max(1, Number(c.classMin) || 50)),
      breakMin: Math.min(240, Math.max(0, Number(c.breakMin) || 0)),
      count: ps.length,
      lunchS: HHMM.test(c.lunchS) ? c.lunchS : '',
      lunchE: HHMM.test(c.lunchE) ? c.lunchE : '',
      periods: ps
    });
  }
  const activeId = courses.some((c) => c.id === Number(data.activeId)) ? Number(data.activeId) : (courses[0]?.id ?? null);
  return { activeId, courses };
}

// 관공서 공휴일 (대체공휴일·선거일 포함, 우주항공청 월력요항 기준)
export const HOLIDAYS = new Set([
  // 2026
  '2026-01-01', '2026-02-16', '2026-02-17', '2026-02-18', '2026-03-01', '2026-03-02',
  '2026-05-01', '2026-05-05', '2026-05-24', '2026-05-25', '2026-06-03', '2026-06-06',
  '2026-07-17', '2026-08-15', '2026-08-17', '2026-09-24', '2026-09-25', '2026-09-26',
  '2026-10-03', '2026-10-05', '2026-10-09', '2026-12-25',
  // 2027
  '2027-01-01', '2027-02-06', '2027-02-07', '2027-02-08', '2027-02-09', '2027-03-01',
  '2027-05-01', '2027-05-03', '2027-05-05', '2027-05-13', '2027-06-06', '2027-07-17',
  '2027-07-19', '2027-08-15', '2027-08-16', '2027-09-14', '2027-09-15', '2027-09-16',
  '2027-10-03', '2027-10-04', '2027-10-09', '2027-10-11', '2027-12-25', '2027-12-27'
]);

const WEEKDAYS = [0, 1, 2, 3, 4]; // 수업 요일을 정하지 않은 과정은 월~금으로 셈

// 과정의 수업일 목록: 시작일~종료일 중 수업 요일이고 공휴일·휴강일이 아닌 날 (요일 0=월 … 6=일)
export function classDays(c) {
  if (!c || !DATE.test(c.start) || !DATE.test(c.end) || c.start > c.end) return null;
  const days = c.days && c.days.length ? c.days : WEEKDAYS;
  const off = new Set(c.off || []);
  const out = [];
  const [y, m, d] = c.start.split('-').map(Number);
  for (let t = Date.UTC(y, m - 1, d); ; t += 86400000) {
    const s = new Date(t).toISOString().slice(0, 10);
    if (s > c.end) break;
    const wd = (new Date(t).getUTCDay() + 6) % 7;
    if (days.includes(wd) && !HOLIDAYS.has(s) && !off.has(s)) out.push(s);
  }
  return out;
}
