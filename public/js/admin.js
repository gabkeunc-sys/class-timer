import { buildPeriods, toM, toT } from './seed.js';
import { getPlan, savePlan, getSession, login, logout, markLocal } from './api.js';

const $ = (id) => document.getElementById(id);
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
  for (const c of plan.courses) if (!Array.isArray(c.off)) c.off = [];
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
  if (rerenderAll) render(); else renderList();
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
function renderOff() {
  const c = cur();
  const box = $('offList');
  box.replaceChildren();
  if (!c.off.length) {
    const p = document.createElement('p');
    p.className = 'empty';
    p.textContent = '등록된 휴강일 없음';
    box.append(p);
    return;
  }
  for (const d of c.off) {
    const chip = document.createElement('span');
    chip.className = 'off-chip';
    chip.innerHTML = '<span></span><button type="button" aria-label="이 휴강일 삭제"><svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"></path></svg></button>';
    chip.querySelector('span').textContent = `${d.slice(0, 4)}년 ${offFmt.format(new Date(d + 'T00:00:00Z'))}`;
    chip.querySelector('button').onclick = () => update({ off: c.off.filter((x) => x !== d) }, true);
    box.append(chip);
  }
}

$('addOff').onclick = () => {
  const c = cur();
  const v = $('fOff').value;
  if (!v) return;
  if (!c.off.includes(v)) update({ off: [...c.off, v].sort() }, true);
  $('fOff').value = '';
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

function render() {
  renderList();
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
  renderDays();
  renderOff();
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
  const n = { id: Date.now(), name: '새 과정', start: '', end: '', days: [0, 1, 2, 3, 4], off: [], first: '09:00', classMin: 50, breakMin: 10, count: 4, lunchS: '', lunchE: '' };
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
