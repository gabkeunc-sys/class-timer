import { buildPeriods, toM, toT, calendar, HOLIDAYS, weekday } from './seed.js';
import { getPlan, savePlan, getSession, login, logout, markLocal } from './api.js';

// 화면(PC·모바일)에 없는 요소는 빈 요소로 대신해 같은 코드로 두 화면을 그림
const spare = new Map();
const $ = (id) => document.getElementById(id) || spare.get(id) || spare.set(id, document.createElement('div')).get(id);
const DAY = ['월', '화', '수', '목', '금', '토', '일'];

let plan = { activeId: null, courses: [] };
let sel = 0;
let dirty = false;

// ---------- 공통 ----------
let toastTimer;
function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('hidden'), 3000);
}

function showLogin() {
  $('adminView').classList.add('hidden');
  $('loginView').classList.remove('hidden');
  $('email').focus();
}

async function showAdmin(email) {
  $('who').textContent = email;
  $('loginView').classList.add('hidden');
  $('adminView').classList.remove('hidden');
  plan = await getPlan();
  for (const c of plan.courses) {
    for (const k of ['off', 'extra', 'topics']) if (!Array.isArray(c[k])) c[k] = [];
    if (c.warnMin === undefined || c.warnMin === null) c.warnMin = 5;
  }
  sel = Math.max(0, plan.courses.findIndex((c) => c.id === plan.activeId));
  markSaved(plan, false);
  setDirty(false);
  render();
  showTab('sched');
}

// ---------- 로그인 ----------
$('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('loginErr').classList.add('hidden');
  $('loginBtn').disabled = true;
  try {
    const r = await login($('email').value, $('password').value);
    $('password').value = '';
    await showAdmin(r.email);
  } catch (err) {
    $('loginErr').textContent = err.message;
    $('loginErr').classList.remove('hidden');
  } finally {
    $('loginBtn').disabled = false;
  }
});

$('logoutBtn').onclick = async () => {
  if (dirty && !confirm('저장하지 않은 변경이 있음. 로그아웃할까요?')) return;
  await logout().catch(() => {});
  setDirty(false);
  showLogin();
};

// ---------- 편집 ----------
const cur = () => plan.courses[sel];

function setDirty(v) {
  dirty = v;
  $('dirtyNote').classList.toggle('hidden', !v);
  $('savedMark').classList.toggle('hidden', v || !plan.courses.length);
  $('saveBtn').textContent = v ? '저장 *' : '저장';
}

function update(patch, rerenderAll = false) {
  Object.assign(cur(), patch);
  setDirty(true);
  if (rerenderAll) render(); else renderList();
}

// 과정 목록: 연도 → 월(시작 월)로 묶어 최근 순으로 보여 줌. 연도는 접고 펼 수 있음
const openYears = new Set();
const monthOnly = (d) => d?.length === 7;
const units = (c) => c.clockHours
  ? c.periods.reduce((sum, p) => sum + toM(p.e) - toM(p.s), 0) / 60
  : c.periods.length;
const dayLabel = (c) => monthOnly(c.start) || monthOnly(c.end) ? '월 단위 기록'
  : !c.periods.length && !c.days.length ? '기간 기록' : (c.start && c.start === c.end ? DAY[weekday(c.start)] : c.days.length ? c.days.map((d) => DAY[d]).join('·') : '월~금');
const mmdd = (d) => monthOnly(d) ? d.slice(5) + "월" : (d ? `${d.slice(5, 7)}.${d.slice(8, 10)}` : '미정');
function renderList() {
  const box = $('courseList');
  box.replaceChildren();
  const h = document.createElement('h2');
  h.innerHTML = '등록된 과정 <span></span>';
  h.querySelector('span').textContent = plan.courses.length;
  box.append(h);
  const order = plan.courses.map((c, i) => i).sort((a, b) => {
    const x = plan.courses[a].start || '9999', y = plan.courses[b].start || '9999';
    return x === y ? a - b : x < y ? 1 : -1;
  });
  const q = ($('courseQ').value || '').trim().toLowerCase();
  const years = new Map();
  for (const i of order) {
    const c = plan.courses[i];
    if (q && !(c.name || '').toLowerCase().includes(q)) continue;
    const y = c.start ? c.start.slice(0, 4) : '미정';
    const m = c.start ? Number(c.start.slice(5, 7)) : 0;
    if (!years.has(y)) years.set(y, new Map());
    const ms = years.get(y);
    if (!ms.has(m)) ms.set(m, []);
    ms.get(m).push(i);
  }
  const selY = plan.courses[sel]?.start?.slice(0, 4) || '미정';
  if (!openYears.size) openYears.add(selY);
  if (!years.size) { const p = document.createElement('p'); p.className = 'cal-none'; p.textContent = '찾는 과정 없음'; box.append(p); }
  for (const [y, ms] of years) {
    const det = document.createElement('details');
    det.className = 'cy';
    det.open = q ? true : openYears.has(y);
    det.ontoggle = () => { if (det.open) openYears.add(y); else openYears.delete(y); };
    const sum = document.createElement('summary');
    const n = [...ms.values()].reduce((k, v) => k + v.length, 0);
    sum.innerHTML = '<b></b><span></span>';
    sum.querySelector('b').textContent = y === '미정' ? '기간 미등록' : `${y}년`;
    sum.querySelector('span').textContent = `${n}개`;
    det.append(sum);
    for (const [m, idxs] of ms) {
      const grp = document.createElement('div');
      grp.className = 'cm';
      if (m) {
        const mh = document.createElement('div');
        mh.className = 'cm-h';
        mh.textContent = `${m}월`;
        grp.append(mh);
      }
      for (const i of idxs) {
        const c = plan.courses[i];
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'course' + (i === sel ? ' sel' : '');
        b.innerHTML = '<span class="r-d"><b></b><i></i></span><span class="r-t"><span class="h"><span class="n"></span></span><span class="s"></span></span>';
        b.querySelector('.r-d b').textContent = mmdd(c.start);
        b.querySelector('.r-d i').textContent = c.end && c.end !== c.start ? '~' + (c.end.slice(0, 4) !== (c.start || '').slice(0, 4) ? c.end.slice(2, 4) + '.' : '') + mmdd(c.end) : '';
        b.querySelector('.n').textContent = c.name || '이름 없는 과정';
        if (c.id === plan.activeId) {
          const t = document.createElement('span');
          t.className = 'tag';
          t.textContent = '오늘 적용';
          b.querySelector('.h').append(t);
        }
        const p = c.periods;
        b.querySelector('.s').textContent = dayLabel(c) + ' · ' +
          (p.length ? `${p.length}교시 ${p[0].s}–${p[p.length - 1].e}` : '교시 없음');
        b.onclick = () => {
          if (!q) openYears.add(y);
          sel = i;
          render();
          if (document.body.classList.contains('is-mobile')) $('editor').scrollIntoView({ block: 'start', behavior: 'smooth' });
        };
        grp.append(b);
      }
      det.append(grp);
    }
    box.append(det);
  }
}

function renderDays() {
  const c = cur();
  const box = $('days');
  box.replaceChildren();
  DAY.forEach((n, d) => {
    const b = document.createElement('button');
    b.type = 'button';
    const on = c.days.includes(d);
    b.className = on ? 'on' : '';
    b.setAttribute('aria-pressed', on);
    b.textContent = n;
    b.onclick = () => update({ days: on ? c.days.filter((x) => x !== d) : [...c.days, d].sort() }, true);
    box.append(b);
  });
}

const offFmt = new Intl.DateTimeFormat('ko-KR', { timeZone: 'UTC', month: 'long', day: 'numeric', weekday: 'short' });
const fmtDate = (d) => `${d.slice(0, 4)}년 ${offFmt.format(new Date(d + 'T00:00:00Z'))}`;

// 휴강일·보강일 칩 목록
function renderDates(key, boxId, emptyText) {
  const c = cur();
  const box = $(boxId);
  box.replaceChildren();
  if (!c[key].length) {
    const p = document.createElement('p');
    p.className = 'empty';
    p.textContent = emptyText;
    box.append(p);
    return;
  }
  for (const d of c[key]) {
    const chip = document.createElement('span');
    chip.className = 'off-chip';
    chip.innerHTML = '<span></span><button type="button" aria-label="이 날짜 삭제"><svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"></path></svg></button>';
    chip.querySelector('span').textContent = fmtDate(d) + (key === 'extra' && HOLIDAYS.has(d) ? ` · ${HOLIDAYS.get(d)}` : '');
    chip.querySelector('button').onclick = () => update({ [key]: c[key].filter((x) => x !== d) }, true);
    box.append(chip);
  }
}
function addDate(key, inputId) {
  const c = cur();
  const v = $(inputId).value;
  if (!v) return;
  if (!c[key].includes(v)) update({ [key]: [...c[key], v].sort() }, true);
  $(inputId).value = '';
}
$('addOff').onclick = () => addDate('off', 'fOff');
$('addExtra').onclick = () => addDate('extra', 'fExtra');

// 일차별 주제: 수업일(정규·보강)마다 한 줄
const classRows = (c) => (calendar(c) || []).filter((r) => r.kind === 'class' || r.kind === 'extra');
function renderTopics() {
  const c = cur();
  const box = $('topicList');
  box.replaceChildren();
  const cal = calendar(c);
  $('noTopics').classList.toggle('hidden', !!cal);
  if (!cal) return;
  classRows(c).forEach((r, i) => {
    const row = document.createElement('label');
    row.className = 'topic-row';
    row.innerHTML = '<span class="tn"></span><span class="td"></span><input class="fi" type="text" maxlength="120">';
    row.querySelector('.tn').textContent = `${i + 1}일차`;
    row.querySelector('.td').textContent = offFmt.format(new Date(r.date + 'T00:00:00Z')) + (r.kind === 'extra' ? ' · 보강' : '');
    const inp = row.querySelector('input');
    inp.value = c.topics[i] || '';
    inp.setAttribute('aria-label', `${i + 1}일차 주제`);
    inp.oninput = () => {
      while (c.topics.length <= i) c.topics.push('');
      c.topics[i] = inp.value;
      setDirty(true);
    };
    box.append(row);
  });
}

// 진행 기록 CSV: 기간 안의 수업 요일 전부 (수업·보강·공휴일·휴강)
const DAYN = ['월', '화', '수', '목', '금', '토', '일'];
$('exportCsv').onclick = () => {
  const c = cur();
  const cal = calendar(c);
  if (!cal) { alert('시작일과 종료일을 먼저 입력하세요'); return; }
  const per = units(c);
  const t = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
  const KIND = { class: '수업', extra: '보강', holiday: '공휴일', off: '휴강' };
  const rows = [['일차', '날짜', '요일', '구분', '비고', '시수', '누적 시수', '진행', '주제']];
  let n = 0, acc = 0;
  for (const r of cal) {
    const isClass = r.kind === 'class' || r.kind === 'extra';
    const wd = DAYN[(new Date(r.date + 'T00:00:00Z').getUTCDay() + 6) % 7];
    if (isClass) { n++; acc += per; }
    rows.push([isClass ? n : '', r.date, wd, KIND[r.kind], r.kind === 'holiday' ? r.note : '', isClass ? per : 0, acc,
      isClass ? (r.date < t ? '완료' : r.date === t ? '오늘' : '예정') : '', isClass ? c.topics[n - 1] || '' : '']);
  }
  const esc = (v) => { const s = String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const csv = '\ufeff' + rows.map((r) => r.map(esc).join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = `${(c.name || '과정').replace(/[\\/:*?"<>|]/g, '')} 진행 기록.csv`;
  document.body.append(a);
  a.click();
  a.remove();
};

// ---------- 24시간 시각 입력 ----------
// 브라우저의 시간 입력칸은 기기 언어에 따라 오전·오후로 바뀌므로 글자 입력칸에서 24시간으로 받음
// 1300·13:00·13 → 13:00, 900·9:00·9 → 09:00. 24시간 시각이 아니면 null
function parseTime(text) {
  const t = String(text).trim();
  const m = /^(\d{1,2})[:;.\s](\d{2})$/.exec(t) || /^(\d{1,2})(\d{2})$/.exec(t) || /^(\d{1,2})$/.exec(t);
  if (!m) return null;
  const h = Number(m[1]), min = Number(m[2] || 0);
  return h < 24 && min < 60 ? `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}` : null;
}
function putTime(input, v) {
  input.value = v || '';
  input.removeAttribute('aria-invalid');
}
// 올바른 시각만 onValue로 넘기고, 잘못된 값은 칸에 표시만 하고 넘기지 않음
function timeInput(input, onValue, optional) {
  const read = () => (optional && !input.value.trim() ? '' : parseTime(input.value));
  let last = null;
  const commit = (v) => { if (v !== last) { last = v; onValue(v); } };
  input.addEventListener('focus', () => { last = read(); });
  // 마우스로 눌러 들어와도 전체가 선택되어 바로 새 시각을 칠 수 있게 함
  let fresh = false;
  input.addEventListener('pointerdown', () => { fresh = document.activeElement !== input; });
  input.addEventListener('click', () => { if (fresh) input.select(); fresh = false; });
  // 이미 다 찬 칸에 숫자를 치면 새 시각을 처음부터 치는 것으로 봄
  input.addEventListener('beforeinput', (e) => {
    if (e.inputType !== 'insertText' || !/^\d$/.test(e.data || '') || !/^\d{2}:\d{2}$/.test(input.value) || input.selectionStart !== input.selectionEnd) return;
    e.preventDefault();
    input.value = e.data;
    input.removeAttribute('aria-invalid');
  });
  input.addEventListener('input', (e) => {
    input.removeAttribute('aria-invalid');
    // 숫자 네 자리를 다 치면 바로 13:00 모양으로 바꿈
    if (/^\d{4}$/.test(input.value) && !String(e.inputType).startsWith('delete')) {
      const v = parseTime(input.value);
      if (v) { input.value = v; commit(v); } else input.setAttribute('aria-invalid', 'true');
    }
  });
  const done = () => {
    const v = read();
    if (v === null) {
      if (input.getAttribute('aria-invalid') && document.activeElement !== input) return;
      input.setAttribute('aria-invalid', 'true');
      toast('시각은 00:00~23:59로 입력하세요 · 예: 1300 또는 13:00');
      return;
    }
    putTime(input, v);
    commit(v);
  };
  input.addEventListener('change', done);
  input.addEventListener('blur', done);
}
// 잘못된 시각이 남은 칸이 있으면 그 칸으로 옮기고 true
function badTime() {
  const bad = $('editor').querySelector('[aria-invalid="true"]');
  if (!bad) return false;
  document.getElementById('dayPop')?.close();
  if (tab !== 'manage') showTab('manage');
  bad.focus();
  toast('붉게 표시된 시각을 00:00~23:59로 고치세요');
  return true;
}
// 점심 시작·끝의 잘못 (없으면 빈 글자)
function lunchError(c) {
  if (!c.lunchS && !c.lunchE) return '';
  if (!c.lunchS || !c.lunchE) return '점심 시작과 끝을 둘 다 입력하거나 둘 다 비우세요';
  return toM(c.lunchE) <= toM(c.lunchS) ? `점심 끝(${c.lunchE})이 점심 시작(${c.lunchS})보다 늦어야 함` : '';
}
function renderLunch() {
  const c = cur();
  let msg = lunchError(c);
  if (!msg && c.lunchS) {
    const hit = c.periods.map((p, i) => (toM(p.s) < toM(c.lunchE) && toM(p.e) > toM(c.lunchS) ? `${i + 1}교시(${p.s}–${p.e})` : '')).filter(Boolean);
    if (hit.length) msg = `점심 ${c.lunchS}–${c.lunchE}이 ${hit.join(', ')}와 겹침 · 시보는 교시표 시각에 울림`;
  }
  $('lunchMsg').textContent = msg;
  $('lunchMsg').classList.toggle('hidden', !msg);
}

function renderRows() {
  const c = cur();
  const tb = $('rows');
  tb.replaceChildren();
  $('noRows').classList.toggle('hidden', c.periods.length > 0);
  const setP = (ps) => update({ periods: ps, count: ps.length }, true);
  c.periods.forEach((p, i) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `<th scope="row"></th>
      <td><input class="fi" type="text" inputmode="numeric" maxlength="5" autocomplete="off" placeholder="09:00" aria-label="시작 시각"></td>
      <td><input class="fi" type="text" inputmode="numeric" maxlength="5" autocomplete="off" placeholder="09:50" aria-label="종료 시각"></td>
      <td><button type="button" class="bell" aria-label="시작 시보"></button></td>
      <td><button type="button" class="bell" aria-label="종료 시보"></button></td>
      <td><button type="button" class="icon-btn del" aria-label="이 교시 삭제"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"></path></svg></button></td>`;
    tr.querySelector('th').textContent = `${i + 1}교시`;
    const [inS, inE] = tr.querySelectorAll('input');
    inS.value = p.s;
    inE.value = p.e;
    timeInput(inS, (v) => { p.s = v; setDirty(true); renderList(); renderLunch(); });
    timeInput(inE, (v) => { p.e = v; setDirty(true); renderList(); renderLunch(); });
    const [bS, bE] = tr.querySelectorAll('.bell');
    const paint = (b, on) => { b.classList.toggle('on', on); b.textContent = on ? '켜짐' : '꺼짐'; b.setAttribute('aria-pressed', on); };
    paint(bS, p.bellS);
    paint(bE, p.bellE);
    bS.onclick = () => { p.bellS = !p.bellS; paint(bS, p.bellS); setDirty(true); };
    bE.onclick = () => { p.bellE = !p.bellE; paint(bE, p.bellE); setDirty(true); };
    tr.querySelector('.del').onclick = () => setP(c.periods.filter((_, j) => j !== i));
    tb.append(tr);
  });
}

// ---------- 확정 일정: 마지막 저장본 기준 ----------
const COLORS = ['#FF8A1F', '#E8A400', '#C2410C', '#F4A261', '#8A3A06', '#D97706', '#E8590C', '#B45309'];
const kstToday = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
const ymd = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const addDays = (s, k) => new Date(Date.parse(s + 'T00:00:00Z') + k * 86400000).toISOString().slice(0, 10);
const dayFmt = new Intl.DateTimeFormat('ko-KR', { timeZone: 'UTC', month: 'long', day: 'numeric', weekday: 'short' });
const fmtDay = (s) => dayFmt.format(new Date(s + 'T00:00:00Z'));
const mdFmt = (s) => `${Number(s.slice(5, 7))}월 ${Number(s.slice(8))}일`;
const shortDate = (s) => `${s.slice(2, 4)}.${s.slice(5, 7)}.${s.slice(8)}`;
const SAVED_KEY = 'ct_saved_at';

let saved = { activeId: null, courses: [] }; // 마지막 저장본
let calMonth = kstToday().slice(0, 7);
let calDay = kstToday();
let tab = 'sched';

function markSaved(p, stamp) {
  saved = JSON.parse(JSON.stringify(p));
  if (stamp) { try { localStorage.setItem(SAVED_KEY, String(Date.now())); } catch {} }
}
function savedLabel() {
  let t = null;
  try { t = Number(localStorage.getItem(SAVED_KEY)) || null; } catch {}
  if (!t) return '저장된 일정 기준';
  const d = new Date(t + 9 * 3600000);
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')} 저장본 기준`;
}

// 날짜 → [{과정, 색, 구분, 일차, 주제}]  (저장본에서 기간이 있는 과정만)
function schedIndex() {
  const map = new Map();
  const courses = [];
  saved.courses.forEach((c, ci) => {
    const cal = calendar(c);
    if (!cal) return;
    const color = COLORS[ci % COLORS.length];
    let n = 0, total = 0, off = 0, extra = 0;
    for (const r of cal) {
      const isClass = r.kind === 'class' || r.kind === 'extra';
      if (isClass) { n++; total++; }
      if (r.kind === 'off') off++;
      if (r.kind === 'extra') extra++;
      if (r.kind === 'holiday') continue;
      if (!map.has(r.date)) map.set(r.date, []);
      map.get(r.date).push({ c, color, kind: r.kind, n: isClass ? n : 0, topic: isClass ? c.topics[n - 1] || '' : '' });
    }
    courses.push({ c, color, cal, total, off, extra });
  });
  return { map, courses };
}

function progressOf(info, today) {
  const days = info.cal.filter((r) => r.kind === 'class' || r.kind === 'extra');
  const done = days.filter((r) => r.date < today).length + (days.some((r) => r.date === today) ? 1 : 0);
  const per = units(info.c);
  return { curDay: done, total: days.length, curHour: done * per, totalHour: days.length * per, left: days.filter((r) => r.date > today).length };
}

// 공휴일 약칭 (모바일 달력 칸)
function shortHoliday(n) {
  if (!n) return '';
  if (n.startsWith('대체')) return '대체';
  if (n.includes('설날')) return '설';
  if (n.includes('추석')) return '추석';
  if (n.endsWith('선거')) return '선거';
  return ({ '새해 첫날': '신정', '부처님오신날': '석탄일', '어린이날': '어린이', '어린이날·부처님오신날': '어린이', '성탄절': '성탄', '임시공휴일': '임시', '국군의날': '국군' })[n] || n.replace(' 연휴', '');
}

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

// 하루 일정 카드 (오늘 카드·고른 날)
function renderDayCard(box, date, idx, label) {
  box.replaceChildren();
  const head = el('div', 'dc-head');
  head.append(el('span', 'dc-date', `${label} · ${fmtDay(date)}`));
  if (HOLIDAYS.has(date)) head.append(el('span', 'dc-hol', HOLIDAYS.get(date)));
  if (box.dataset.follow === 'pick' && date !== kstToday()) {
    const b = el('button', 'dc-back', '오늘로');
    b.type = 'button';
    b.onclick = () => { calDay = kstToday(); calMonth = calDay.slice(0, 7); renderSchedule(); };
    head.append(b);
  }
  box.append(head);
  const evs = idx.map.get(date) || [];
  if (!evs.length) {
    // 수업이 없으면 가장 가까운 다음 수업일
    let next = null;
    for (const [d, list] of idx.map) if (d > date && list.some((e) => e.kind !== 'off') && (!next || d < next)) next = d;
    box.append(el('div', 'dc-title', '수업 없음'));
    if (next) {
      const e = idx.map.get(next).find((x) => x.kind !== 'off');
      box.append(el('div', 'dc-sub', `다음 수업 ${fmtDay(next)} · ${e.c.name} ${e.n}일차`));
      if (e.topic) box.append(el('div', 'dc-topic', e.topic));
    }
    return;
  }
  for (const e of evs) {
    const row = el('div', 'dc-ev' + (e.kind === 'off' ? ' off' : ''));
    row.style.setProperty('--c', e.color);
    const p = e.c.periods;
    const top = el('div', 'dc-title', e.c.name);
    row.append(top);
    row.append(el('div', 'dc-sub', e.kind === 'off' ? '휴강'
      : `${e.n}일차${e.kind === 'extra' ? ' · 보강' : ''} · ${p.length ? `${p[0].s}–${p[p.length - 1].e} · ` : ''}${p.length ? units(e.c) + "시수" : "시간표 미등록"}`));
    if (e.topic) row.append(el('div', 'dc-topic', e.topic));
    const b = el('button', 'dc-edit', '과정 관리');
    b.type = 'button';
    b.onclick = () => editCourse(e.c.id);
    row.append(b);
    box.append(row);
  }
}

function renderWeek(idx, today) {
  const box = $('weekStrip');
  box.replaceChildren();
  const wd = (new Date(today + 'T00:00:00Z').getUTCDay() + 6) % 7;
  const mon = addDays(today, -wd);
  for (let i = 0; i < 7; i++) {
    const d = addDays(mon, i);
    const cell = el('button', 'wk-day' + (d === today ? ' today' : '') + (d === calDay ? ' picked' : '') + (i === 5 ? ' sat' : '') + (i === 6 || HOLIDAYS.has(d) ? ' sun' : ''));
    cell.type = 'button';
    cell.append(el('span', 'wk-date', `${DAY[i]} ${Number(d.slice(8))}${d === today ? ' · 오늘' : ''}`));
    const evs = idx.map.get(d) || [];
    if (HOLIDAYS.has(d)) cell.append(el('span', 'wk-hol', HOLIDAYS.get(d)));
    for (const e of evs) {
      const t = el('span', 'wk-ev' + (e.kind === 'off' ? ' off' : ''), e.kind === 'off' ? '휴강' : `${e.n}일차${e.kind === 'extra' ? ' 보강' : ''}`);
      t.style.setProperty('--c', e.color);
      t.title = e.c.name;
      cell.append(t);
    }
    if (!evs.length && !HOLIDAYS.has(d)) cell.append(el('span', 'wk-none', '수업 없음'));
    cell.onclick = () => { calDay = d; calMonth = d.slice(0, 7); renderSchedule(); openDay(d); };
    box.append(cell);
  }
}

function renderMonth(idx, today) {
  const [y, m] = calMonth.split('-').map(Number);
  $('calTitle').textContent = `${y}년 ${m}월`;
  const grid = $('calGrid');
  grid.replaceChildren();
  DAY.forEach((n, i) => grid.append(el('div', 'cal-dow' + (i === 5 ? ' sat' : i === 6 ? ' sun' : ''), n)));
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  for (let i = 0; i < lead; i++) grid.append(el('div', 'cal-day blank'));
  for (let d = 1; d <= days; d++) {
    const date = ymd(y, m, d);
    const wd = (lead + d - 1) % 7;
    const evs = idx.map.get(date) || [];
    const cell = el('div', 'cal-day' + (wd === 5 ? ' sat' : '') + (wd === 6 || HOLIDAYS.has(date) ? ' sun' : '') +
      (date === today ? ' today' : '') + (date === calDay ? ' picked' : ''));
    cell.tabIndex = 0;
    cell.setAttribute('role', 'button');
    cell.setAttribute('aria-label', `${fmtDay(date)}${HOLIDAYS.has(date) ? ' ' + HOLIDAYS.get(date) : ''} 일정 ${evs.length}건`);
    const top = el('div', 'cal-top');
    top.append(el('b', '', String(d)));
    if (HOLIDAYS.has(date)) { top.append(el('span', 'hol-long', HOLIDAYS.get(date))); top.append(el('span', 'hol-short', shortHoliday(HOLIDAYS.get(date)))); }
    cell.append(top);
    evs.forEach((e, i) => {
      const chip = el('div', `cal-ev ${e.kind}` + (i >= 2 ? ' over' : ''));
      chip.style.setProperty('--c', e.color);
      chip.append(el('span', 'ev-long', `${e.kind === 'off' ? '휴강' : `${e.n}일차${e.kind === 'extra' ? ' 보강' : ''}`} · ${e.c.name}`));
      chip.append(el('span', 'ev-short', e.kind === 'off' ? '휴강' : e.kind === 'extra' ? '보강' : String(e.n)));
      cell.append(chip);
    });
    if (evs.length > 2) cell.append(el('div', 'cal-more', `+${evs.length - 2}`));
    const pick = () => { calDay = date; renderSchedule(); openDay(date); };
    cell.onclick = pick;
    cell.onkeydown = (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); pick(); } };
    grid.append(cell);
  }
}

function renderSide(idx, today) {
  // 진행 일수·시수: 오늘(또는 가장 가까운) 수업 과정
  const todayEvs = (idx.map.get(today) || []).filter((e) => e.kind !== 'off');
  let focus = todayEvs.length ? idx.courses.find((x) => x.c.id === todayEvs[0].c.id) : null;
  if (!focus) focus = idx.courses.find((x) => x.c.start <= today && x.c.end >= today) || idx.courses.slice().sort((a, b) => (a.c.start < b.c.start ? -1 : 1)).find((x) => x.c.end >= today) || idx.courses[0];
  const stat = $('statBox');
  stat.replaceChildren();
  if (focus) {
    const pr = progressOf(focus, today);
    for (const [k, v, t] of [['진행 일수', `${pr.curDay}`, `/ ${pr.total}일`], ['진행 시수', `${pr.curHour}`, `/ ${pr.totalHour}`]]) {
      const c = el('div', 'st-cell');
      c.append(el('span', 'st-k', k));
      const n = el('div', 'st-v');
      n.append(el('b', 'num', v), el('span', '', ' ' + t));
      c.append(n);
      stat.append(c);
    }
  }
  // 다음 변동: 오늘 이후 공휴일·휴강·보강 (이어지는 날은 묶음)
  const ch = [];
  for (const x of idx.courses) for (const r of x.cal) if (r.date >= today && r.kind !== 'class') ch.push({ ...r, c: x.c });
  ch.sort((a, b) => (a.date < b.date ? -1 : 1));
  const groups = [];
  for (const r of ch) {
    const g = groups[groups.length - 1];
    const label = r.kind === 'holiday' ? r.note : r.kind === 'off' ? '휴강' : '보강';
    if (g && g.kind === r.kind && (r.kind !== 'holiday' || true) && addDays(g.to, 1) <= r.date && addDays(g.to, 3) >= r.date && g.kind === 'holiday') {
      g.to = r.date; if (!g.names.includes(label)) g.names.push(label);
    } else if (!(g && g.from === r.date && g.kind === r.kind)) groups.push({ kind: r.kind, from: r.date, to: r.date, names: [label], c: r.c });
  }
  const nb = $('nextChanges');
  nb.replaceChildren();
  if (!groups.length) nb.append(el('p', 'cal-none', '남은 기간에 공휴일·휴강·보강 없음'));
  for (const g of groups.slice(0, 4)) {
    const row = el('div', 'nx-row ' + g.kind);
    const when = g.from === g.to ? fmtDay(g.from) : `${mdFmt(g.from)}~${Number(g.to.slice(8))}일`;
    row.append(el('b', '', when), el('span', '', g.names.join('·') + (g.kind !== 'holiday' ? ` · ${g.c.name}` : '')));
    nb.append(row);
  }
  // 과정 요약
  const sb = $('courseSummary');
  sb.replaceChildren();
  if (!idx.courses.length) sb.append(el('p', 'cal-none', '기간을 등록한 과정이 없음'));
  // 과정 요약은 진행 중·예정 과정만 (끝난 과정은 강의 이력 탭)
  const rows = idx.courses.filter((x) => x.c.end >= today).sort((a, b) => (a.c.start < b.c.start ? -1 : 1));
  if (idx.courses.length && !rows.length) sb.append(el('p', 'cal-none', '진행 중이거나 예정된 과정 없음'));
  for (const x of rows) {
    const pr = progressOf(x, today);
    const row = el('button', 'cs-row');
    row.type = 'button';
    row.style.setProperty('--c', x.color);
    const h = el('div', 'cs-head');
    h.append(el('b', '', x.c.name), el('span', '', `${shortDate(x.c.start)} ~ ${shortDate(x.c.end)}`));
    const bar = el('div', 'cs-bar');
    const fill = el('i');
    fill.style.width = (pr.total ? (pr.curDay / pr.total) * 100 : 0) + '%';
    bar.append(fill);
    row.append(h, bar, el('span', 'cs-meta', `${pr.curDay}/${pr.total}일 · 남은 ${pr.left}일 · 휴강 ${x.off} · 보강 ${x.extra}`));
    row.onclick = () => editCourse(x.c.id);
    sb.append(row);
  }
}

function renderSchedule() {
  if (tab !== 'sched') return;
  const today = kstToday();
  const idx = schedIndex();
  $('savedAt').textContent = savedLabel();
  $('dirtyNote').classList.toggle('hidden', !dirty);
  const tc = $('todayCard');
  renderDayCard(tc, tc.dataset.follow === 'pick' ? calDay : today, idx, tc.dataset.follow === 'pick' && calDay !== today ? '고른 날' : '오늘');
  renderWeek(idx, today);
  renderMonth(idx, today);
  const dd = document.getElementById('calDetail');
  // 모바일: 오늘 카드와 겹치지 않게 다른 날을 골랐을 때만 그날 일정을 보여 줌
  if (dd) { if (calDay === today) dd.replaceChildren(); else renderDayCard(dd, calDay, idx, '고른 날'); }
  renderSide(idx, today);
}

const shiftMonth = (k) => {
  const [y, m] = calMonth.split('-').map(Number);
  calMonth = new Date(Date.UTC(y, m - 1 + k, 1)).toISOString().slice(0, 7);
  renderSchedule();
};
$('calPrev').onclick = () => shiftMonth(-1);
$('calNext').onclick = () => shiftMonth(1);
$('calToday').onclick = () => { calDay = kstToday(); calMonth = calDay.slice(0, 7); renderSchedule(); };
$('calFull').onclick = () => {
  const on = document.body.classList.toggle('cal-only');
  $('calFull').textContent = on ? '전체 보기 닫기' : '달력만 크게';
  $('calFull').setAttribute('aria-pressed', on);
  if (on) $('monthCard').scrollIntoView({ block: 'start' });
};
// 좌우로 밀어 달 넘기기
{
  let sx = null, sy = null;
  $('calGrid').addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  $('calGrid').addEventListener('touchend', (e) => {
    if (sx === null) return;
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    sx = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) shiftMonth(dx < 0 ? 1 : -1);
  });
}

// 탭: 확정 일정 / 과정 관리

// ---------- 날짜 팝업: 그날 일정 자세히 보기 · 바로 고치기 ----------
let popDate = null;
function popEl() {
  let d = document.getElementById('dayPop');
  if (d) return d;
  d = document.createElement('dialog');
  d.id = 'dayPop';
  d.className = 'pop';
  d.innerHTML = '<div class="pop-head"><div><b class="pop-date"></b><span class="pop-hol"></span></div><button type="button" class="pop-x" aria-label="닫기">✕</button></div>' +
    '<div class="pop-body"></div><div class="pop-add"></div>' +
    '<div class="pop-foot"><span class="pop-note"></span><button type="button" class="btn-ghost pop-close">닫기</button><button type="button" class="btn-dark pop-save">저장</button></div>';
  d.querySelector('.pop-x').onclick = () => d.close();
  d.querySelector('.pop-close').onclick = () => d.close();
  d.querySelector('.pop-save').onclick = async () => { await save('날짜 일정을 저장함'); if (!dirty) d.close(); };
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  document.body.append(d);
  return d;
}
const popColor = (c) => COLORS[Math.max(0, saved.courses.findIndex((x) => x.id === c.id)) % COLORS.length];
function popChange(c, patch) {
  Object.assign(c, patch);
  setDirty(true);
  render();
  openDay(popDate);
}
function openDay(date) {
  popDate = date;
  const d = popEl();
  d.querySelector('.pop-date').textContent = fmtDay(date);
  d.querySelector('.pop-hol').textContent = HOLIDAYS.has(date) ? ' · ' + HOLIDAYS.get(date) : '';
  const body = d.querySelector('.pop-body');
  body.replaceChildren();
  const here = [];
  for (const c of plan.courses) {
    const cal = calendar(c);
    if (!cal) continue;
    const rows = cal.filter((r) => r.kind === 'class' || r.kind === 'extra');
    const r = cal.find((x) => x.date === date);
    if (!r) continue;
    here.push(c.id);
    const n = rows.findIndex((x) => x.date === date) + 1;
    const card = el('div', 'pop-c ' + r.kind);
    card.style.setProperty('--c', popColor(c));
    card.append(el('b', 'pop-n', c.name));
    const ps = c.periods;
    const what = r.kind === 'class' ? `${n}일차 / ${rows.length}일` : r.kind === 'extra' ? `보강 · ${n}일차 / ${rows.length}일` : r.kind === 'off' ? '휴강' : `공휴일(${r.note})이라 수업 없음`;
    card.append(el('span', 'pop-k', what));
    if (r.kind === 'class' || r.kind === 'extra') {
      if (ps.length) card.append(el('span', 'pop-t', `${ps.length}교시 · ${ps[0].s}–${ps[ps.length - 1].e}` + (c.lunchS && c.lunchE ? ` · 점심 ${c.lunchS}–${c.lunchE}` : '') + ` · ${c.classMin}분 수업 ${c.breakMin}분 휴식`));
      if (ps.length) {
        const pl = el('div', 'pop-ps');
        ps.forEach((p, i) => pl.append(el('span', '', `${i + 1}교시 ${p.s}–${p.e}`)));
        card.append(pl);
      }
      const lab = el('label', 'pop-topic');
      lab.append(el('span', '', '이날 주제'));
      const inp = document.createElement('input');
      inp.className = 'fi';
      inp.maxLength = 120;
      inp.value = c.topics[n - 1] || '';
      inp.placeholder = '주제 입력';
      inp.oninput = () => { const t = [...c.topics]; while (t.length < n) t.push(''); t[n - 1] = inp.value; c.topics = t; setDirty(true); };
      lab.append(inp);
      card.append(lab);
    }
    const acts = el('div', 'pop-acts');
    const btn = (label, fn, cls = 'btn-ghost') => { const b = el('button', cls, label); b.type = 'button'; b.onclick = fn; acts.append(b); };
    if (r.kind === 'class') btn('이날 휴강', () => popChange(c, { off: [...c.off, date].sort() }));
    if (r.kind === 'off') btn('휴강 취소', () => popChange(c, { off: c.off.filter((x) => x !== date) }));
    if (r.kind === 'extra') btn('보강 취소', () => popChange(c, { extra: c.extra.filter((x) => x !== date) }));
    if (r.kind === 'holiday') btn('이날 보강 수업', () => popChange(c, { extra: [...c.extra, date].sort() }));
    btn('과정 편집', () => { d.close(); editCourse(c.id); });
    card.append(acts);
    body.append(card);
  }
  if (!here.length) body.append(el('p', 'cal-none', '이날 수업 없음'));
  // 보강일 추가: 기간 안에 있으면서 이날 일정이 없는 과정
  const add = d.querySelector('.pop-add');
  add.replaceChildren();
  const cand = plan.courses.filter((c) => !monthOnly(c.start) && !monthOnly(c.end) && !here.includes(c.id) && c.start && c.end && c.start <= date && c.end >= date);
  if (cand.length) {
    const sel2 = document.createElement('select');
    sel2.className = 'fi';
    for (const c of cand) { const o = document.createElement('option'); o.value = c.id; o.textContent = c.name; sel2.append(o); }
    const b = el('button', 'btn-yellow', '이날 보강일로 추가');
    b.type = 'button';
    b.onclick = () => { const c = plan.courses.find((x) => x.id === Number(sel2.value)); if (c) popChange(c, { extra: [...c.extra, date].sort() }); };
    add.append(el('span', 'pop-al', '보강 추가'), sel2, b);
  }
  d.querySelector('.pop-note').textContent = dirty ? '저장하지 않은 변경 있음' : '';
  if (!d.open) d.showModal();
}

// ---------- 강의 이력: 연도·월별 표 ----------
let histYear = 'all';
function renderHist() {
  if (tab !== 'hist') return;
  const today = kstToday();
  const q = ($('histQ').value || '').trim().toLowerCase();
  const all = saved.courses.filter((c) => c.start).map((c) => {
    const cal = calendar(c) || [];
    const days = cal.filter((r) => r.kind === 'class' || r.kind === 'extra').length;
    return { c, days, hours: days * units(c), y: c.start.slice(0, 4), m: Number(c.start.slice(5, 7)) };
  }).sort((a, b) => (a.c.start === b.c.start ? 0 : a.c.start < b.c.start ? 1 : -1));
  const yearsAll = [...new Set(all.map((x) => x.y))];
  if (histYear !== 'all' && !yearsAll.includes(histYear)) histYear = 'all';
  const yb = $('histYears');
  yb.replaceChildren();
  for (const y of ['all', ...yearsAll]) {
    const b = el('button', 'hy' + (y === histYear ? ' on' : ''), y === 'all' ? '전체' : y);
    b.type = 'button';
    b.onclick = () => { histYear = y; renderHist(); };
    yb.append(b);
  }
  const list = all.filter((x) => (histYear === 'all' || x.y === histYear) && (!q || x.c.name.toLowerCase().includes(q)));
  const sum = $('histSum');
  sum.replaceChildren();
  const tot = list.reduce((a, x) => [a[0] + x.days, a[1] + x.hours], [0, 0]);
  sum.append(el('b', '', `${list.length}개 과정`), el('span', '', `일정 등록분 ${tot[0].toLocaleString()}일 · ${tot[1].toLocaleString()}시수`));
  const box = $('histList');
  box.replaceChildren();
  if (!list.length) { box.append(el('p', 'cal-none', '해당하는 강의 없음')); return; }
  let y = null, m = null, yearBox = null;
  for (const x of list) {
    if (x.y !== y) {
      y = x.y; m = null;
      const ys = list.filter((v) => v.y === y);
      yearBox = el('section', 'hy-box');
      const hh = el('div', 'hy-head');
      hh.append(el('b', '', `${y}년`), el('span', '', `${ys.length}개 · ${ys.reduce((a, v) => a + v.days, 0)}일 · ${ys.reduce((a, v) => a + v.hours, 0)}시수`));
      yearBox.append(hh);
      box.append(yearBox);
    }
    if (x.m !== m) { m = x.m; yearBox.append(el('div', 'hm-head', `${m}월`)); }
    const r = el('button', 'h-row' + (x.c.end >= today ? ' live' : ''));
    r.type = 'button';
    const ps = x.c.periods;
    const end = x.c.end && x.c.end !== x.c.start ? ' ~ ' + (x.c.end.slice(0, 4) !== x.c.start.slice(0, 4) ? x.c.end.slice(0, 4) + '.' : '') + mmdd(x.c.end) : '';
    r.append(
      el('span', 'h-d', mmdd(x.c.start) + end),
      el('span', 'h-n', x.c.name),
      el('span', 'h-t', (x.c.id === 204 && x.c.note ? '운영계획 기준' : dayLabel(x.c)) + (ps.length ? ` · ${ps[0].s}–${ps[ps.length - 1].e}` : '')),
      el('span', 'h-k', ps.length ? `${x.days}일 · ${x.hours}시수` : x.days ? `${x.days}일` : '시수 미집계')
    );
    r.onclick = () => editCourse(x.c.id);
    yearBox.append(r);
  }
}
$('histQ').oninput = () => renderHist();
$('courseQ').oninput = () => renderList();

function showTab(t) {
  tab = t;
  document.body.dataset.tab = t;
  $('schedView').classList.toggle('hidden', t !== 'sched');
  $('manageView').classList.toggle('hidden', t !== 'manage');
  $('histView').classList.toggle('hidden', t !== 'hist');
  for (const [id, k] of [['tabSched', 'sched'], ['tabManage', 'manage'], ['tabHist', 'hist']]) {
    $(id).classList.toggle('on', t === k);
    $(id).setAttribute('aria-selected', t === k);
  }
  if (t === 'sched') renderSchedule();
  if (t === 'hist') renderHist();
  window.scrollTo(0, 0);
}
$('tabSched').onclick = () => showTab('sched');
$('tabManage').onclick = () => showTab('manage');
$('tabHist').onclick = () => showTab('hist');

function editCourse(id) {
  const i = plan.courses.findIndex((c) => c.id === id);
  if (i >= 0) { sel = i; openYears.add(plan.courses[i].start ? plan.courses[i].start.slice(0, 4) : '미정'); }
  document.body.classList.remove('cal-only');
  showTab('manage');
  render();
}

function render() {
  renderList();
  const c = cur();
  $('editor').classList.toggle('hidden', !c);
  if (!c) return;
  $('fName').value = c.name;
  for (const [id, date] of [['fStart', c.start], ['fEnd', c.end]]) {
    const input = $(id);
    input.type = monthOnly(date) ? 'month' : 'date';
    input.value = date;
    $(id + 'Exact')?.remove();
    if (monthOnly(date)) {
      const button = el('button', 'pill', '일자 입력');
      button.type = 'button';
      button.id = id + 'Exact';
      button.onclick = (event) => {
        event.preventDefault();
        input.type = 'date';
        input.value = '';
        input.focus();
        button.remove();
      };
      input.after(button);
    }
  }
  $('recordNote')?.remove();
  if (c.note) {
    const note = el('p', '', c.note);
    note.id = 'recordNote';
    $('fName').after(note);
  }
  putTime($('fFirst'), c.first);
  $('fClass').value = c.classMin;
  $('fBreak').value = c.breakMin;
  $('fCount').value = c.count;
  putTime($('fLunchS'), c.lunchS);
  putTime($('fLunchE'), c.lunchE);
  $('fWarn').value = c.warnMin;
  renderDays();
  renderDates('off', 'offList', '등록된 휴강일 없음');
  renderDates('extra', 'extraList', '등록된 보강일 없음');
  renderTopics();
  renderRows();
  renderLunch();
}

const bind = (id, key, num) => {
  $(id).addEventListener('input', () => {
    const v = $(id).value;
    update({ [key]: num ? Number(v) : v });
  });
};
bind('fName', 'name');
bind('fStart', 'start');
bind('fEnd', 'end');
timeInput($('fFirst'), (v) => update({ first: v }));
bind('fClass', 'classMin', true);
bind('fBreak', 'breakMin', true);
bind('fCount', 'count', true);
for (const [id, key] of [['fLunchS', 'lunchS'], ['fLunchE', 'lunchE']]) timeInput($(id), (v) => { update({ [key]: v }); renderLunch(); }, true);
bind('fWarn', 'warnMin', true);
// 기간이 바뀌면 일차 목록을 다시 그림
for (const id of ['fStart', 'fEnd']) $(id).addEventListener('change', renderTopics);

$('generate').onclick = () => {
  const c = cur();
  if (badTime()) return;
  const err = lunchError(c);
  if (err) { toast(err); return; }
  const ps = buildPeriods(c);
  // 자정을 넘으면 시각이 00:00으로 되돌아가 순서가 뒤바뀌므로 만들지 않음
  if (ps.some((p, i) => toM(p.e) <= toM(p.s) || (i && toM(p.s) < toM(ps[i - 1].s)))) { toast('교시가 자정을 넘음 · 첫 교시 시작이나 교시 수를 고치세요'); return; }
  if (c.periods.length && !confirm('지금 교시표를 시간 규칙대로 새로 만들까요?')) return;
  update({ periods: ps }, true);
};

$('addRow').onclick = () => {
  const c = cur();
  const last = c.periods[c.periods.length - 1];
  const st = last ? toM(last.e) + Number(c.breakMin || 0) : toM(c.first) ?? 540;
  if (st + Number(c.classMin || 50) >= 1440) { toast('교시가 자정을 넘어 추가할 수 없음'); return; }
  c.periods.push({ s: toT(st), e: toT(st + Number(c.classMin || 50)), bellS: true, bellE: true });
  update({ count: c.periods.length }, true);
};

$('addCourse').onclick = () => {
  const n = { id: Date.now(), name: '새 과정', start: '', end: '', days: [0, 1, 2, 3, 4], off: [], extra: [], topics: [], warnMin: 5, first: '09:00', classMin: 50, breakMin: 10, count: 4, lunchS: '', lunchE: '' };
  n.periods = buildPeriods(n);
  plan.courses.push(n);
  sel = plan.courses.length - 1;
  setDirty(true);
  render();
  $('fName').select();
};

$('removeCourse').onclick = () => {
  const c = cur();
  if (plan.courses.length <= 1) { toast('과정이 하나뿐이라 삭제할 수 없음'); return; }
  if (!confirm(`'${c.name}' 과정을 삭제할까요? 저장을 눌러야 반영됨`)) return;
  plan.courses.splice(sel, 1);
  if (plan.activeId === c.id) plan.activeId = plan.courses[0].id;
  sel = 0;
  setDirty(true);
  render();
};

async function save(msg) {
  if (badTime()) return;
  for (const c of plan.courses) {
    if (!c.name.trim()) { toast('과정명을 입력하세요'); return; }
    const err = lunchError(c);
    if (err) { toast(`'${c.name}'의 ${err}`); return; }
    for (const p of c.periods) if (toM(p.e) <= toM(p.s)) { toast(`'${c.name}'의 교시 종료 시각이 시작보다 빠름`); return; }
    c.periods.sort((a, b) => toM(a.s) - toM(b.s));
  }
  const id = cur()?.id;
  $('saveBtn').disabled = true;
  try {
    plan = await savePlan(plan);
    markSaved(plan, true);
    sel = Math.max(0, plan.courses.findIndex((c) => c.id === id));
    setDirty(false);
    render();
    renderSchedule();
    renderHist();
    toast(msg || '저장함');
  } catch (err) {
    if (err.status === 401) { toast('로그인이 끝남 · 다시 로그인하세요'); showLogin(); } else toast(err.message);
  } finally {
    $('saveBtn').disabled = false;
  }
}

$('saveBtn').onclick = () => save();
$('applyBtn').onclick = () => {
  plan.activeId = cur().id;
  save(`'${cur().name}' 과정을 대시보드에 적용함`);
};

window.addEventListener('beforeunload', (e) => { if (dirty) e.preventDefault(); });

// ---------- 시작 ----------
markLocal();
try {
  const s = await getSession();
  if (s.loggedIn) await showAdmin(s.email); else showLogin();
} catch {
  showLogin();
  $('loginErr').textContent = '서버에 연결하지 못함';
  $('loginErr').classList.remove('hidden');
}
