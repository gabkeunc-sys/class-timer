// 과정 시간 계획의 공통 규칙과 기본 데이터 (브라우저와 Netlify 함수가 함께 씀)
import { HISTORY } from './history.js';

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
  const c = { id, name, start: '', end: '', days, off: [], extra: [], topics: [], warnMin: 5, first, classMin, breakMin, count, lunchS, lunchE };
  c.periods = buildPeriods(c).map((p) => ({ ...p, bellS: startBell }));
  return c;
}

// 엔코아 과정 일차별 단원명 (1~64일차)
const ENCORE_TOPICS = [
  'AI 기반 학습 및 데이터 분석(Vibe Coding)',
  'AI 기반 학습 및 데이터 분석(Vibe Coding)',
  'AI 기반 학습 및 데이터 분석(Vibe Coding)',
  'AI 기반 학습 및 데이터 분석(Vibe Coding)',
  'AI 기반 학습 및 데이터 분석(Vibe Coding)',
  'AI 기반 학습 및 데이터 분석(Vibe Coding)',
  'AI 기반 학습 및 데이터 분석(Vibe Coding)',
  'AI 기반 학습 및 데이터 분석(Vibe Coding)',
  'AI 기반 학습 및 데이터 분석(Vibe Coding)',
  'AI 기반 학습 및 데이터 분석(Vibe Coding)',
  '자연어 처리(NLP) 및 벡터 엔지니어링',
  '자연어 처리(NLP) 및 벡터 엔지니어링',
  '자연어 처리(NLP) 및 벡터 엔지니어링',
  '자연어 처리(NLP) 및 벡터 엔지니어링',
  '자연어 처리(NLP) 및 벡터 엔지니어링',
  '자연어 처리(NLP) 및 벡터 엔지니어링',
  'LLM 애플리케이션 및 에이전트',
  'LLM 애플리케이션 및 에이전트',
  'LLM 애플리케이션 및 에이전트',
  'LLM 애플리케이션 및 에이전트',
  'LLM 애플리케이션 및 에이전트',
  'LLM 애플리케이션 및 에이전트',
  'LLM 애플리케이션 및 에이전트',
  '단위 프로젝트',
  '단위 프로젝트',
  '단위 프로젝트',
  'Neo4j 그래프 데이터베이스',
  'Neo4j 그래프 데이터베이스',
  'Neo4j 그래프 데이터베이스',
  'Neo4j 그래프 데이터베이스',
  'Neo4j 그래프 데이터베이스',
  'Neo4j 그래프 데이터베이스',
  'Neo4j 그래프 데이터베이스',
  'Neo4j 그래프 데이터베이스',
  'Neo4j 그래프 데이터베이스',
  'LLM 기반 지식 추출',
  'LLM 기반 지식 추출',
  'LLM 기반 지식 추출',
  'LLM 기반 지식 추출',
  'LLM 기반 지식 추출',
  'LLM 기반 지식 추출',
  'LLM 기반 지식 추출',
  '단위 프로젝트',
  '단위 프로젝트',
  '단위 프로젝트',
  'RAG 아키텍처 및 하이브리드 검색',
  'RAG 아키텍처 및 하이브리드 검색',
  'RAG 아키텍처 및 하이브리드 검색',
  'RAG 아키텍처 및 하이브리드 검색',
  'RAG 아키텍처 및 하이브리드 검색',
  'RAG 아키텍처 및 하이브리드 검색',
  'RAG 아키텍처 및 하이브리드 검색',
  'RAG 아키텍처 및 하이브리드 검색',
  'RAG 아키텍처 및 하이브리드 검색',
  'RAG 아키텍처 및 하이브리드 검색',
  'RAG 아키텍처 및 하이브리드 검색',
  'RAG 아키텍처 및 하이브리드 검색',
  'RAG 아키텍처 및 하이브리드 검색',
  '신뢰성 평가 및 가드레일 설계',
  '신뢰성 평가 및 가드레일 설계',
  '신뢰성 평가 및 가드레일 설계',
  '신뢰성 평가 및 가드레일 설계',
  '신뢰성 평가 및 가드레일 설계',
  '신뢰성 평가 및 가드레일 설계'
];

// 예전 시험용 과정·강의가 아닌 항목 번호 (브라우저 저장값에서 지움)
export const RETIRED_IDS = [1, 2, 3, 4, 5, 6, 7, 101, 102, 105, 106, 107, 116, 120, 121, 123, 124, 130, 132, 133, 135, 136, 137, 138, 139, 140, 141, 142, 143, 145, 146, 147, 148, 149, 150, 151, 152, 153, 154, 155, 156, 157, 158, 159, 160, 161, 162, 163, 164, 165, 170];

export const SEED = {
  activeId: 8,
  courses: [
    Object.assign(C(8, '[엔코아] LLM 지식 그래프 기반 AI 엔지니어링 캠프', [0, 1, 2, 3, 4], '09:00', 50, 10, 8, '12:00', '13:00'),
      { start: '2026-12-31', end: '2027-04-05', topics: ENCORE_TOPICS }),
    ...HISTORY.map((h) => {
      const c = { ...h, topics: h.topics || [], warnMin: h.count ? 5 : 0 };
      c.periods = h.periods || (h.count ? buildPeriods(c) : []);
      c.count = c.periods.length;
      return c;
    })
  ]
};

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const recordedDate = (s) => DATE.test(s) || /^\d{4}-(0[1-9]|1[0-2])$/.test(s) ? s : '';
const dates = (a) => (Array.isArray(a) ? [...new Set(a.filter((d) => DATE.test(d)))].sort().slice(0, 366) : []);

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
      start: recordedDate(c.start),
      end: recordedDate(c.end),
      ...(c.note ? { note: String(c.note).slice(0, 160) } : {}),
      ...(c.clockHours ? { clockHours: true } : {}),
      days: Array.isArray(c.days) ? c.days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6) : [],
      off: dates(c.off),
      extra: dates(c.extra),
      topics: Array.isArray(c.topics) ? c.topics.slice(0, 400).map((t) => String(t ?? '').slice(0, 120)) : [],
      warnMin: Number.isFinite(Number(c.warnMin)) && c.warnMin !== null && c.warnMin !== undefined ? Math.min(30, Math.max(0, Math.round(Number(c.warnMin)))) : 5,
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
export const HOLIDAYS = new Map(Object.entries({
  '2020-01-01': '새해 첫날', '2020-01-24': '설날 연휴', '2020-01-25': '설날', '2020-01-26': '설날 연휴', '2020-01-27': '대체공휴일(설날)',
  '2020-03-01': '삼일절', '2020-04-15': '국회의원선거', '2020-04-30': '부처님오신날', '2020-05-05': '어린이날', '2020-06-06': '현충일',
  '2020-08-15': '광복절', '2020-08-17': '임시공휴일', '2020-09-30': '추석 연휴', '2020-10-01': '추석', '2020-10-02': '추석 연휴',
  '2020-10-03': '개천절', '2020-10-09': '한글날', '2020-12-25': '성탄절',
  '2021-01-01': '새해 첫날', '2021-02-11': '설날 연휴', '2021-02-12': '설날', '2021-02-13': '설날 연휴', '2021-03-01': '삼일절',
  '2021-05-05': '어린이날', '2021-05-19': '부처님오신날', '2021-06-06': '현충일', '2021-08-15': '광복절', '2021-08-16': '대체공휴일(광복절)',
  '2021-09-20': '추석 연휴', '2021-09-21': '추석', '2021-09-22': '추석 연휴', '2021-10-03': '개천절', '2021-10-04': '대체공휴일(개천절)',
  '2021-10-09': '한글날', '2021-10-11': '대체공휴일(한글날)', '2021-12-25': '성탄절',
  '2022-01-01': '새해 첫날', '2022-01-31': '설날 연휴', '2022-02-01': '설날', '2022-02-02': '설날 연휴', '2022-03-01': '삼일절',
  '2022-03-09': '대통령선거', '2022-05-05': '어린이날', '2022-05-08': '부처님오신날', '2022-06-01': '전국동시지방선거', '2022-06-06': '현충일',
  '2022-08-15': '광복절', '2022-09-09': '추석 연휴', '2022-09-10': '추석', '2022-09-11': '추석 연휴', '2022-09-12': '대체공휴일(추석)',
  '2022-10-03': '개천절', '2022-10-09': '한글날', '2022-10-10': '대체공휴일(한글날)', '2022-12-25': '성탄절',
  '2023-01-01': '새해 첫날', '2023-01-21': '설날 연휴', '2023-01-22': '설날', '2023-01-23': '설날 연휴', '2023-01-24': '대체공휴일(설날)',
  '2023-03-01': '삼일절', '2023-05-05': '어린이날', '2023-05-27': '부처님오신날', '2023-05-29': '대체공휴일(부처님오신날)', '2023-06-06': '현충일',
  '2023-08-15': '광복절', '2023-09-28': '추석 연휴', '2023-09-29': '추석', '2023-09-30': '추석 연휴', '2023-10-02': '임시공휴일',
  '2023-10-03': '개천절', '2023-10-09': '한글날', '2023-12-25': '성탄절',
  '2024-01-01': '새해 첫날', '2024-02-09': '설날 연휴', '2024-02-10': '설날', '2024-02-11': '설날 연휴', '2024-02-12': '대체공휴일(설날)',
  '2024-03-01': '삼일절', '2024-04-10': '국회의원선거', '2024-05-05': '어린이날', '2024-05-06': '대체공휴일(어린이날)', '2024-05-15': '부처님오신날',
  '2024-06-06': '현충일', '2024-08-15': '광복절', '2024-09-16': '추석 연휴', '2024-09-17': '추석', '2024-09-18': '추석 연휴',
  '2024-10-01': '국군의날', '2024-10-03': '개천절', '2024-10-09': '한글날', '2024-12-25': '성탄절',
  '2025-01-01': '새해 첫날', '2025-01-27': '임시공휴일', '2025-01-28': '설날 연휴', '2025-01-29': '설날', '2025-01-30': '설날 연휴',
  '2025-03-01': '삼일절', '2025-03-03': '대체공휴일(삼일절)', '2025-05-05': '어린이날·부처님오신날', '2025-05-06': '대체공휴일',
  '2025-06-03': '대통령선거', '2025-06-06': '현충일', '2025-08-15': '광복절', '2025-10-03': '개천절', '2025-10-05': '추석 연휴',
  '2025-10-06': '추석', '2025-10-07': '추석 연휴', '2025-10-08': '대체공휴일(추석)', '2025-10-09': '한글날', '2025-12-25': '성탄절',
  '2026-01-01': '새해 첫날', '2026-02-16': '설날 연휴', '2026-02-17': '설날', '2026-02-18': '설날 연휴',
  '2026-03-01': '삼일절', '2026-03-02': '대체공휴일(삼일절)', '2026-05-01': '노동절', '2026-05-05': '어린이날',
  '2026-05-24': '부처님오신날', '2026-05-25': '대체공휴일(부처님오신날)', '2026-06-03': '전국동시지방선거',
  '2026-06-06': '현충일', '2026-07-17': '제헌절', '2026-08-15': '광복절', '2026-08-17': '대체공휴일(광복절)',
  '2026-09-24': '추석 연휴', '2026-09-25': '추석', '2026-09-26': '추석 연휴', '2026-10-03': '개천절',
  '2026-10-05': '대체공휴일(개천절)', '2026-10-09': '한글날', '2026-12-25': '성탄절',
  '2027-01-01': '새해 첫날', '2027-02-06': '설날 연휴', '2027-02-07': '설날', '2027-02-08': '설날 연휴',
  '2027-02-09': '대체공휴일(설날)', '2027-03-01': '삼일절', '2027-05-01': '노동절', '2027-05-03': '대체공휴일(노동절)',
  '2027-05-05': '어린이날', '2027-05-13': '부처님오신날', '2027-06-06': '현충일', '2027-07-17': '제헌절',
  '2027-07-19': '대체공휴일(제헌절)', '2027-08-15': '광복절', '2027-08-16': '대체공휴일(광복절)',
  '2027-09-14': '추석 연휴', '2027-09-15': '추석', '2027-09-16': '추석 연휴', '2027-10-03': '개천절',
  '2027-10-04': '대체공휴일(개천절)', '2027-10-09': '한글날', '2027-10-11': '대체공휴일(한글날)',
  '2027-12-25': '성탄절', '2027-12-27': '대체공휴일(성탄절)'
}));

const WEEKDAYS = [0, 1, 2, 3, 4]; // 수업 요일을 정하지 않은 과정은 월~금으로 셈
const DAY_MS = 86400000;
const dateStr = (t) => new Date(t).toISOString().slice(0, 10);
const dateT = (s) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
export const weekday = (s) => (new Date(dateT(s)).getUTCDay() + 6) % 7; // 0=월 … 6=일

// 과정 달력: 시작일~종료일의 모든 날을 수업·보강·공휴일·휴강으로 나눔 (기간이 없으면 null)
export function calendar(c) {
  if (!c || !DATE.test(c.start) || !DATE.test(c.end) || c.start > c.end) return null;
  if (!c.periods?.length && !c.days?.length && !c.extra?.length) return null;
  const days = c.days && c.days.length ? c.days : WEEKDAYS;
  const off = new Set(c.off || []);
  const extra = new Set((c.extra || []).filter((d) => !off.has(d)));
  const rows = [];
  for (let t = dateT(c.start); dateStr(t) <= c.end; t += DAY_MS) {
    const s = dateStr(t);
    if (extra.has(s)) continue;
    if (!days.includes(weekday(s))) continue;
    if (HOLIDAYS.has(s)) rows.push({ date: s, kind: 'holiday', note: HOLIDAYS.get(s) });
    else if (off.has(s)) rows.push({ date: s, kind: 'off', note: '휴강' });
    else rows.push({ date: s, kind: 'class' });
  }
  for (const s of extra) rows.push({ date: s, kind: 'extra', note: '보강' });
  rows.sort((a, b) => (a.date < b.date ? -1 : 1));
  return rows;
}

// 수업일 목록 (정규 수업일 + 보강일)
export function classDays(c) {
  const cal = calendar(c);
  return cal ? cal.filter((r) => r.kind === 'class' || r.kind === 'extra').map((r) => r.date) : null;
}
