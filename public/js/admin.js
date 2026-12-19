import { buildPeriods, toM, toT, calendar, HOLIDAYS } from './seed.js';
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
  setDirty(false);
  render();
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
  $('savedMark').classList.toggle('hidden', v || !plan.courses.length);
  $('saveBtn').textContent = v ? '저장 *' : '저장';
}

function update(patch, rerenderAll = false) {
  Object.assign(cur(), patch);
  setDirty(true);
  if (rerenderAll) render(); else { renderList(); renderCalendar(); }
}

function renderList() {
  const box = $('courseList');
  box.replaceChildren();
  const h = document.createElement('h2');
  h.innerHTML = '등록된 과정 <span></span>';
  h.querySelector('span').textContent = plan.courses.length;
  box.append(h);
  plan.courses.forEach((c, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'course' + (i === sel ? ' sel' : '');
    b.innerHTML = '<div class="h"><span class="n"></span></div><span class="d"></span><span class="s"></span>';
    b.querySelector('.n').textContent = c.name || '이름 없는 과정';
    if (c.id === plan.activeId) {
      const t = document.createElement('span');
      t.className = 'tag';
      t.textContent = '오늘 적용';
      b.querySelector('.h').append(t);
    }
    b.querySelector('.d').textContent = c.start || c.end ? `${c.start || '미정'} ~ ${c.end || '미정'}` : '기간 미등록';
    const p = c.periods;
    b.querySelector('.s').textContent = (c.days.length ? c.days.map((d) => DAY[d]).join('·') : '요일 미정') + ' · ' +
      (p.length ? `${p.length}교시 · ${p[0].s}–${p[p.length - 1].e}` : '교시 없음 · 직접 시보만 사용');
    b.onclick = () => { sel = i; render(); };
    box.append(b);
  });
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
  const per = c.periods.length;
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

function renderRows() {
  const c = cur();
  const tb = $('rows');
  tb.replaceChildren();
  $('noRows').classList.toggle('hidden', c.periods.length > 0);
  const setP = (ps) => update({ periods: ps, count: ps.length }, true);
  c.periods.forEach((p, i) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `<th scope="row"></th>
      <td><input class="fi" type="time" aria-label="시작 시각"></td>
      <td><input class="fi" type="time" aria-label="종료 시각"></td>
      <td><button type="button" class="bell" aria-label="시작 시보"></button></td>
      <td><button type="button" class="bell" aria-label="종료 시보"></button></td>
      <td><button type="button" class="icon-btn del" aria-label="이 교시 삭제"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"></path></svg></button></td>`;
    tr.querySelector('th').textContent = `${i + 1}교시`;
    const [inS, inE] = tr.querySelectorAll('input');
    inS.value = p.s;
    inE.value = p.e;
    inS.onchange = () => { if (inS.value) { p.s = inS.value; setDirty(true); renderList(); } };
    inE.onchange = () => { if (inE.value) { p.e = inE.value; setDirty(true); renderList(); } };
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

// ---------- 일정 달력: 기간을 등록한 모든 과정의 수업일·보강일·휴강일과 공휴일 ----------
const COLORS = ['#FF8A1F', '#FFC93C', '#C2410C', '#F4A261', '#8A3A06', '#FDBA74', '#E8590C', '#D4A017'];
const kstToday = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
let calMonth = kstToday().slice(0, 7); // YYYY-MM
const ymd = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

function calIndex() {
  // 날짜 → [{과정, 구분, 일차}]
  const map = new Map();
  plan.courses.forEach((c, ci) => {
    const cal = calendar(c);
    if (!cal) return;
    let n = 0;
    for (const r of cal) {
      if (r.kind === 'holiday') continue;
      const isClass = r.kind === 'class' || r.kind === 'extra';
      if (isClass) n++;
      if (!map.has(r.date)) map.set(r.date, []);
      map.get(r.date).push({ c, ci, kind: r.kind, n: isClass ? n : 0 });
    }
  });
  return map;
}

let calDay = kstToday();
const dayFmt = new Intl.DateTimeFormat('ko-KR', { timeZone: 'UTC', month: 'long', day: 'numeric', weekday: 'short' });

function evText(e) {
  return e.kind === 'off' ? '휴강' : `${e.n}일차${e.kind === 'extra' ? ' 보강' : ''}`;
}
function editCourse(ci) {
  sel = ci;
  closeCal();
  render();
  $('editor').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function renderCalendar() {
  if ($('calView').classList.contains('hidden')) return;
  const [y, m] = calMonth.split('-').map(Number);
  $('calTitle').textContent = `${y}년 ${m}월 일정`;
  const idx = calIndex();
  // 범례: 기간을 등록한 과정 (누르면 그 과정 편집)
  const leg = $('calLegend');
  leg.replaceChildren();
  plan.courses.forEach((c, ci) => {
    if (!calendar(c)) return;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'cal-key' + (ci === sel ? ' sel' : '');
    b.innerHTML = '<i></i><span></span>';
    b.querySelector('i').style.background = COLORS[ci % COLORS.length];
    b.querySelector('span').textContent = `${c.name} · ${c.start.slice(2).replace(/-/g, '.')}~${c.end.slice(2).replace(/-/g, '.')}`;
    b.title = '이 과정 편집';
    b.onclick = () => editCourse(ci);
    leg.append(b);
  });
  if (!leg.children.length) {
    const p = document.createElement('p');
    p.className = 'cal-none';
    p.textContent = '기간을 등록한 과정이 없음 · 과정에 시작일과 종료일을 입력하면 달력에 나타남';
    leg.append(p);
  }
  // 월~일 7칸 격자
  const grid = $('calGrid');
  grid.replaceChildren();
  for (const n of DAY) {
    const h = document.createElement('div');
    h.className = 'cal-dow' + (n === '토' ? ' sat' : n === '일' ? ' sun' : '');
    h.textContent = n;
    grid.append(h);
  }
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  if (calDay.slice(0, 7) !== calMonth) calDay = ymd(y, m, 1);
  const today = kstToday();
  for (let i = 0; i < lead; i++) grid.append(Object.assign(document.createElement('div'), { className: 'cal-day blank' }));
  for (let d = 1; d <= days; d++) {
    const date = ymd(y, m, d);
    const wd = (lead + d - 1) % 7;
    const evs = idx.get(date) || [];
    const cell = document.createElement('div');
    cell.className = 'cal-day' + (wd === 5 ? ' sat' : '') + (wd === 6 || HOLIDAYS.has(date) ? ' sun' : '') +
      (date === today ? ' today' : '') + (date === calDay ? ' picked' : '');
    cell.tabIndex = 0;
    cell.setAttribute('role', 'button');
    cell.setAttribute('aria-label', `${dayFmt.format(new Date(date + 'T00:00:00Z'))} 일정 ${evs.length}건`);
    const top = document.createElement('div');
    top.className = 'cal-top';
    top.innerHTML = '<b></b><span></span>';
    top.querySelector('b').textContent = d;
    top.querySelector('span').textContent = HOLIDAYS.get(date) || '';
    cell.append(top);
    const dots = document.createElement('div');
    dots.className = 'cal-dots';
    for (const e of evs) {
      const chip = document.createElement('div');
      chip.className = `cal-ev ${e.kind}` + (e.ci === sel ? ' sel' : '');
      chip.style.setProperty('--c', COLORS[e.ci % COLORS.length]);
      chip.textContent = `${evText(e)} · ${e.c.name}`;
      cell.append(chip);
      const dot = document.createElement('i');
      dot.className = e.kind;
      dot.style.setProperty('--c', COLORS[e.ci % COLORS.length]);
      dots.append(dot);
    }
    if (evs.length) cell.append(dots);
    const pick = () => { calDay = date; renderCalendar(); };
    cell.onclick = pick;
    cell.onkeydown = (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); pick(); } };
    grid.append(cell);
  }
  // 고른 날의 일정
  const det = $('calDetail');
  det.replaceChildren();
  const h = document.createElement('h3');
  h.textContent = dayFmt.format(new Date(calDay + 'T00:00:00Z')) + (HOLIDAYS.has(calDay) ? ` · ${HOLIDAYS.get(calDay)}` : '');
  det.append(h);
  const evs = idx.get(calDay) || [];
  if (!evs.length) {
    const p = document.createElement('p');
    p.className = 'cal-none';
    p.textContent = '등록된 일정 없음';
    det.append(p);
  }
  for (const e of evs) {
    const row = document.createElement('div');
    row.className = 'cal-row ' + e.kind;
    row.style.setProperty('--c', COLORS[e.ci % COLORS.length]);
    row.innerHTML = '<div class="cr-main"><b></b><span></span></div><button type="button" class="btn-yellow">편집</button>';
    row.querySelector('b').textContent = e.c.name;
    const p = e.c.periods;
    const topic = e.n ? e.c.topics[e.n - 1] : '';
    row.querySelector('span').textContent = e.kind === 'off' ? '휴강'
      : `${evText(e)} · ${p.length}시수` + (p.length ? ` · ${p[0].s}–${p[p.length - 1].e}` : '') + (topic ? ` · ${topic}` : '');
    row.querySelector('button').onclick = () => editCourse(e.ci);
    det.append(row);
  }
}

function openCal() {
  $('calView').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
  renderCalendar();
  $('calClose').focus();
}
function closeCal() {
  $('calView').classList.add('hidden');
  document.body.style.overflow = '';
}
$('calBtn').onclick = openCal;
$('calClose').onclick = closeCal;
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('calView').classList.contains('hidden')) closeCal(); });

const shiftMonth = (k) => {
  const [y, m] = calMonth.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1 + k, 1));
  calMonth = t.toISOString().slice(0, 7);
  renderCalendar();
};
$('calPrev').onclick = () => shiftMonth(-1);
$('calNext').onclick = () => shiftMonth(1);
$('calToday').onclick = () => { calMonth = kstToday().slice(0, 7); calDay = kstToday(); renderCalendar(); };

function render() {
  renderList();
  renderCalendar();
  const c = cur();
  $('editor').classList.toggle('hidden', !c);
  if (!c) return;
  $('fName').value = c.name;
  $('fStart').value = c.start;
  $('fEnd').value = c.end;
  $('fFirst').value = c.first;
  $('fClass').value = c.classMin;
  $('fBreak').value = c.breakMin;
  $('fCount').value = c.count;
  $('fLunchS').value = c.lunchS;
  $('fLunchE').value = c.lunchE;
  $('fWarn').value = c.warnMin;
  renderDays();
  renderDates('off', 'offList', '등록된 휴강일 없음');
  renderDates('extra', 'extraList', '등록된 보강일 없음');
  renderTopics();
  renderRows();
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
bind('fFirst', 'first');
bind('fClass', 'classMin', true);
bind('fBreak', 'breakMin', true);
bind('fCount', 'count', true);
bind('fLunchS', 'lunchS');
bind('fLunchE', 'lunchE');
bind('fWarn', 'warnMin', true);
// 기간이 바뀌면 일차 목록을 다시 그림
for (const id of ['fStart', 'fEnd']) $(id).addEventListener('change', renderTopics);

$('generate').onclick = () => {
  const c = cur();
  if (c.periods.length && !confirm('지금 교시표를 시간 규칙대로 새로 만들까요?')) return;
  update({ periods: buildPeriods(c) }, true);
};

$('addRow').onclick = () => {
  const c = cur();
  const last = c.periods[c.periods.length - 1];
  const st = last ? toM(last.e) + Number(c.breakMin || 0) : toM(c.first) ?? 540;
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
  for (const c of plan.courses) {
    if (!c.name.trim()) { toast('과정명을 입력하세요'); return; }
    for (const p of c.periods) if (toM(p.e) <= toM(p.s)) { toast(`'${c.name}'의 교시 종료 시각이 시작보다 빠름`); return; }
    c.periods.sort((a, b) => toM(a.s) - toM(b.s));
  }
  const id = cur()?.id;
  $('saveBtn').disabled = true;
  try {
    plan = await savePlan(plan);
    sel = Math.max(0, plan.courses.findIndex((c) => c.id === id));
    setDirty(false);
    render();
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
