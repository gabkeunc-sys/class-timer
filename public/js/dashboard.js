import { SEED, toM, classDays } from './seed.js';
import { getPlan, markLocal } from './api.js';

const $ = (id) => document.getElementById(id);
const pad = (n) => String(n).padStart(2, '0');
const audio = $('signal');

// 한국 시간 기준 현재 시각
const fmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
});
const dateFmt = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' });
const miniDateFmt = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', weekday: 'short' });
const hmFmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

function seoul(d = new Date()) {
  const p = Object.fromEntries(fmt.formatToParts(d).map((x) => [x.type, x.value]));
  const h = Number(p.hour), m = Number(p.minute), s = Number(p.second);
  return { day: `${p.year}-${p.month}-${p.day}`, h, m, s, secs: h * 3600 + m * 60 + s };
}

const hms = (sec) => {
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
};

let data = SEED;
let course = null;
let running = false;
let played = new Set();
let mini = null; // 작은 시계 창 요소
let breakOpen = false;
let lastKind = '';
let lastDay = '';

// ---------- 데이터 ----------
async function load(first) {
  try {
    data = await getPlan();
  } catch {
    if (first) toast('서버에 연결하지 못해 기본 시간표를 사용함');
  }
  course = data.courses.find((c) => c.id === data.activeId) || data.courses[0] || null;
  $('courseName').textContent = '강사 최갑근 · ' + (course ? course.name : '등록된 과정 없음');
  renderRule();
  schedule();
}

function periods() {
  if (!course) return [];
  return course.periods
    .map((p, i) => ({ n: i + 1, s: toM(p.s) * 60, e: toM(p.e) * 60, st: p.s, et: p.e, bellS: p.bellS, bellE: p.bellE }))
    .sort((a, b) => a.s - b.s);
}

function renderRule() {
  if (!course || !course.periods.length) { $('rule').textContent = '정해진 교시 없음 · 직접 시보만 사용'; return; }
  let t = `${course.classMin}분 수업 · ${course.breakMin}분 휴식`;
  if (course.lunchS && course.lunchE) t += ` · 점심 ${course.lunchS}–${course.lunchE}`;
  $('rule').textContent = t;
}

// ---------- 직접 시보 ----------
const loadCustom = () => { try { return JSON.parse(localStorage.getItem('ct_custom') || '[]'); } catch { return []; } };
const saveCustom = (list) => { try { localStorage.setItem('ct_custom', JSON.stringify(list)); } catch {} };
let custom = loadCustom().filter((c) => c.at > Date.now() - 120000);

function renderCustom() {
  const box = $('customList');
  box.replaceChildren();
  if (!custom.length) {
    const p = document.createElement('p');
    p.className = 'empty';
    p.textContent = '아직 추가한 시보가 없음';
    box.append(p);
    schedule();
    return;
  }
  for (const c of custom) {
    const row = document.createElement('div');
    row.className = 'custom-item';
    row.innerHTML = '<div><span class="t"></span><span class="l"></span></div>' +
      '<button type="button" class="icon-btn" aria-label="이 시보 삭제"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"></path></svg></button>';
    row.querySelector('.t').textContent = hmFmt.format(new Date(c.at));
    row.querySelector('.l').textContent = c.label;
    row.querySelector('button').onclick = () => { custom = custom.filter((x) => x.id !== c.id); saveCustom(custom); renderCustom(); };
    box.append(row);
  }
  schedule();
}

$('presets').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  $('minInput').value = b.dataset.m;
  syncPresets();
});
$('minInput').addEventListener('input', syncPresets);
function syncPresets() {
  for (const b of $('presets').children) b.classList.toggle('on', b.dataset.m === String($('minInput').value));
}
$('addCustom').onclick = () => {
  const m = parseInt($('minInput').value, 10);
  if (!(m > 0)) { toast('1 이상의 분을 입력하세요'); return; }
  custom.push({ id: Date.now(), at: Date.now() + m * 60000, label: `${m}분 뒤 시보` });
  custom.sort((a, b) => a.at - b.at);
  saveCustom(custom);
  renderCustom();
  toast(`${hmFmt.format(new Date(Date.now() + m * 60000))}에 시보가 울림` + (running ? '' : ' · 시보 시작을 눌러 두세요'));
};

// ---------- 시보 ----------
function ring() {
  audio.currentTime = 0;
  audio.play().catch(() => toast('브라우저가 소리를 막음 · 시보 시작을 다시 누르세요'));
}

// 시보 예약: 탭이 숨겨지면 브라우저가 타이머를 늦추므로
// 시보음을 오디오 시계(AudioContext)에 미리 예약해 정해진 시각에 재생함
let actx = null;
let buf = null;
const sched = new Map(); // 시보 키 → { node, when }
let schedAt = 0;

async function initAudio() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  if (!actx) actx = new AC();
  // 오디오 장치 문제로 resume이 끝나지 않는 경우를 대비해 2초까지만 기다림
  if (actx.state !== 'running') await Promise.race([actx.resume(), new Promise((r) => setTimeout(r, 2000))]);
  if (!buf) {
    const r = await fetch(audio.currentSrc || audio.src);
    buf = await actx.decodeAudioData(await r.arrayBuffer());
  }
  return actx.state === 'running';
}

const audioReady = () => !!(actx && buf && actx.state === 'running');

// 앞으로 울릴 시보의 절대 시각(ms)
function upcoming() {
  const t = Date.now();
  const now = seoul(new Date(t));
  const msOfDay = now.secs * 1000 + (t % 1000);
  const list = [];
  for (const b of bellList(now)) {
    const at = t + b.sec * 1000 - msOfDay;
    if (at > t) list.push({ key: b.key, at });
  }
  for (const c of custom) if (!c.done && c.at > t) list.push({ key: `C-${c.id}`, at: c.at });
  return list;
}

function cancelAll() {
  for (const { node } of sched.values()) { node.onended = null; try { node.stop(); } catch {} }
  sched.clear();
}

function schedule() {
  if (!running || !audioReady()) return;
  const t = Date.now();
  const base = actx.currentTime;
  // 아직 시작하지 않은 예약은 지우고 현재 시각 기준으로 다시 잡음 (이미 울리는 중인 것은 둠)
  for (const [k, e] of sched) {
    if (e.when <= base + 0.5) continue;
    e.node.onended = null;
    try { e.node.stop(); } catch {}
    sched.delete(k);
  }
  for (const { key, at } of upcoming()) {
    if (sched.has(key)) continue;
    const node = actx.createBufferSource();
    node.buffer = buf;
    node.connect(actx.destination);
    const when = base + (at - t) / 1000;
    node.start(when);
    const e = { node, when };
    sched.set(key, e);
    node.onended = () => { if (sched.get(key) === e) sched.delete(key); };
  }
  schedAt = t;
}

$('runBtn').onclick = async () => {
  if (!running) {
    let ok = false;
    try { ok = await initAudio(); } catch {}
    if (!ok) {
      try { audio.muted = true; await audio.play(); audio.pause(); audio.currentTime = 0; } catch {}
      audio.muted = false;
    }
    running = true;
    markPast();
    schedule();
  } else {
    running = false;
    cancelAll();
    audio.pause();
  }
  renderRun();
};
$('testBtn').onclick = ring;

function renderRun() {
  const b = $('runBtn');
  b.textContent = running ? '● 시보 켜짐' : '시보 시작';
  b.className = 'pill ' + (running ? 'dark' : 'orange');
}

function bellList(now) {
  const list = [];
  for (const p of periods()) {
    if (p.bellS) list.push({ key: `${now.day}-S-${p.st}`, sec: p.s });
    if (p.bellE) list.push({ key: `${now.day}-E-${p.et}`, sec: p.e });
  }
  return list;
}

function markPast() {
  const now = seoul();
  for (const b of bellList(now)) if (b.sec <= now.secs) played.add(b.key);
}

function checkBells(now) {
  if (!running) return;
  // 예약 재생이 되는 동안에는 소리는 오디오 시계가 내고, 여기서는 상태만 정리함
  const viaAudio = audioReady();
  if (!viaAudio && sched.size) cancelAll();
  if (viaAudio && (now.day !== lastDay || Date.now() - schedAt > 5 * 60 * 1000)) schedule();
  lastDay = now.day;
  for (const b of bellList(now)) {
    if (now.secs >= b.sec && now.secs - b.sec < 90 && !played.has(b.key)) { played.add(b.key); if (!viaAudio) ring(); }
  }
  const t = Date.now();
  let changed = false;
  for (const c of custom) {
    if (!c.done && t >= c.at && t - c.at < 90000) { c.done = true; changed = true; if (!viaAudio) ring(); toast(`${c.label}가 울림`); }
  }
  if (changed) {
    custom = custom.filter((c) => !c.done);
    saveCustom(custom);
    renderCustom();
  }
}

// ---------- 상태 계산 ----------
function state(now) {
  const ps = periods();
  const secs = now.secs;
  const ls = course && course.lunchS ? toM(course.lunchS) * 60 : null;
  const le = course && course.lunchE ? toM(course.lunchE) * 60 : null;
  const st = { kind: 'none', label: '시보 대기', range: '정해진 교시 없음', done: 0, total: 1, bubble: '필요할 때 시보를 추가해요', current: null };
  if (ps.length) {
    if (secs < ps[0].s) {
      Object.assign(st, { kind: 'before', label: '수업 전', range: `1교시 ${ps[0].st} 시작`, total: 3600, done: Math.max(0, 3600 - (ps[0].s - secs)), bubble: '곧 1교시 시작!' });
    } else if (secs >= ps[ps.length - 1].e) {
      Object.assign(st, { kind: 'after', label: '오늘 수업 종료', range: '수고하셨습니다', bubble: '오늘도 수고 많았어요!' });
    } else {
      for (let i = 0; i < ps.length; i++) {
        const p = ps[i], nx = ps[i + 1];
        if (secs >= p.s && secs < p.e) {
          Object.assign(st, { kind: 'class', label: `${p.n}교시 수업 중`, range: `${p.st} – ${p.et}`, done: secs - p.s, total: p.e - p.s, bubble: `집중! ${p.n}교시`, current: p.n });
          break;
        }
        if (nx && secs >= p.e && secs < nx.s) {
          const lunch = (ls !== null && le !== null && p.e < le && nx.s > ls) || nx.s - p.e >= 2400;
          Object.assign(st, { kind: lunch ? 'lunch' : 'break', label: lunch ? '점심시간' : '쉬는 시간', range: `${p.et} – ${nx.st}`, done: secs - p.e, total: nx.s - p.e, bubble: lunch ? '맛있는 점심 드세요' : '잠깐 쉬어 가요', ended: p.n, nextP: nx });
          break;
        }
      }
    }
  }
  // 다음 시보 (교시 시보와 직접 시보 중 가장 이른 것)
  let next = null;
  for (const b of bellList(now)) if (b.sec > secs && (next === null || b.sec - secs < next.remain)) next = { remain: b.sec - secs, label: hmFmt.format(new Date(Date.now() + (b.sec - secs) * 1000)) };
  for (const c of custom) {
    const r = (c.at - Date.now()) / 1000;
    if (r > 0 && (next === null || r < next.remain)) next = { remain: r, label: hmFmt.format(new Date(c.at)) };
  }
  st.next = next;
  st.pct = Math.min(100, Math.max(0, Math.floor((st.done / st.total) * 100)));
  return st;
}

// ---------- 화면 ----------
// 간트 차트: 교시마다 한 줄, 가로축은 시각
function renderGantt(now) {
  const box = $('gantt');
  const items = [];
  const ps = periods();
  for (const p of ps) items.push({ name: `${p.n}교시`, s: p.s, e: p.e, r: `${p.st}–${p.et}`, bellS: p.bellS, bellE: p.bellE });
  if (course && course.lunchS && course.lunchE && ps.length) {
    items.push({ name: '점심', s: toM(course.lunchS) * 60, e: toM(course.lunchE) * 60, r: `${course.lunchS}–${course.lunchE}`, lunch: true });
  }
  items.sort((a, b) => a.s - b.s);
  const sig = JSON.stringify(items.map((x) => x.name + x.r + x.bellS + x.bellE)) + (course ? course.id : '');

  if (box.dataset.sig !== sig) {
    box.dataset.sig = sig;
    box.replaceChildren();
    if (!items.length) {
      const p = document.createElement('p');
      p.className = 'empty';
      p.textContent = '이 과정은 정해진 교시 없이 직접 시보만 사용함';
      box.append(p);
      box._g = null;
      return;
    }
    const t0 = Math.floor(Math.min(...items.map((x) => x.s)) / 3600) * 3600;
    const t1 = Math.ceil(Math.max(...items.map((x) => x.e)) / 3600) * 3600;
    const pos = (t) => ((t - t0) / (t1 - t0)) * 100;

    const g = document.createElement('div');
    g.className = 'gantt-inner';
    // 시각 눈금
    const head = document.createElement('div');
    head.className = 'g-row g-head';
    head.innerHTML = '<div class="g-label">교시</div><div class="g-track"></div>';
    const lines = document.createElement('div');
    lines.className = 'g-lines';
    for (let t = t0; t <= t1; t += 3600) {
      const lab = document.createElement('span');
      lab.className = 'g-hour';
      lab.style.left = pos(t) + '%';
      lab.textContent = pad(t / 3600) + ':00';
      head.querySelector('.g-track').append(lab);
      const ln = document.createElement('i');
      ln.style.left = pos(t) + '%';
      lines.append(ln);
    }
    g.append(head);

    const body = document.createElement('div');
    body.className = 'g-body';
    const rows = [];
    for (const it of items) {
      const row = document.createElement('div');
      row.className = 'g-row' + (it.lunch ? ' lunch' : '');
      row.innerHTML = '<div class="g-label"><b></b><span></span></div><div class="g-track"><div class="g-bar"><div class="g-fill"></div><span class="g-badge"></span></div></div>';
      row.querySelector('b').textContent = it.name;
      row.querySelector('.g-label span').textContent = it.r;
      const bar = row.querySelector('.g-bar');
      bar.style.left = pos(it.s) + '%';
      bar.style.width = (pos(it.e) - pos(it.s)) + '%';
      bar.title = `${it.name} ${it.r}`;
      if (it.bellS) bar.classList.add('bs');
      if (it.bellE) bar.classList.add('be');
      rows.push({ row, it });
      body.append(row);
    }
    body.append(lines);
    const nowLine = document.createElement('div');
    nowLine.className = 'g-now';
    nowLine.innerHTML = '<span></span>';
    lines.append(nowLine);
    g.append(body);
    box.append(g);
    box._g = { rows, nowLine, t0, t1, pos };
  }

  const G = box._g;
  if (!G) return;
  for (const { row, it } of G.rows) {
    const st = now.secs >= it.e ? 'done' : now.secs >= it.s ? 'now' : 'next';
    row.classList.toggle('done', st === 'done');
    row.classList.toggle('now', st === 'now');
    row.querySelector('.g-badge').textContent = st === 'done' ? '완료' : st === 'now' ? '진행 중' : '';
    row.querySelector('.g-fill').style.width = st === 'now' ? ((now.secs - it.s) / (it.e - it.s)) * 100 + '%' : st === 'done' ? '100%' : '0';
  }
  const inRange = now.secs >= G.t0 && now.secs <= G.t1;
  G.nowLine.classList.toggle('hidden', !inRange);
  if (inRange) {
    G.nowLine.style.left = G.pos(now.secs) + '%';
    G.nowLine.querySelector('span').textContent = `${pad(now.h)}:${pad(now.m)}`;
  }
}

// 과정 진행: 수업일 수와 시수 (교시 1개 = 1시수)
let dayCache = { sig: '', days: null };
function renderProgress(now) {
  const sig = course ? JSON.stringify([course.id, course.start, course.end, course.days, course.off]) : '';
  if (dayCache.sig !== sig) dayCache = { sig, days: classDays(course) };
  const days = dayCache.days;
  const none = !days;
  for (const el of document.querySelectorAll('#progress .pg-cell')) el.classList.toggle('hidden', none);
  $('pgEmpty').classList.toggle('hidden', !none);
  if (none) return;
  const ps = periods();
  const today = now.day;
  const past = days.filter((d) => d < today).length;
  const isToday = days.includes(today);
  const doneToday = isToday ? ps.filter((p) => now.secs >= p.e).length : 0;
  const curDay = past + (isToday ? 1 : 0);
  const curHour = past * ps.length + doneToday;
  const totalHour = days.length * ps.length;
  let tag;
  if (today < course.start) {
    const dd = Math.round((Date.parse(course.start) - Date.parse(today)) / 86400000);
    tag = `개강 D-${dd}`;
  } else if (today > course.end || (past === days.length && days.length)) tag = '과정 종료';
  else tag = isToday ? `오늘 ${curDay}일차` : '오늘은 수업 없음';
  $('dayTag').textContent = tag;
  $('dayCur').textContent = curDay;
  $('dayTotal').textContent = days.length;
  $('dayBar').style.width = (days.length ? (curDay / days.length) * 100 : 0) + '%';
  $('hourTag').textContent = isToday ? `오늘 ${doneToday} / ${ps.length}시수` : `하루 ${ps.length}시수`;
  $('hourCur').textContent = curHour;
  $('hourTotal').textContent = totalHour;
  $('hourBar').style.width = (totalHour ? (curHour / totalHour) * 100 : 0) + '%';
}

function tick() {
  const now = seoul();
  const d = new Date();
  const clock = `${pad(now.h)}:${pad(now.m)}:${pad(now.s)}`;
  checkBells(now);
  const st = state(now);
  const remain = st.next ? hms(st.next.remain) + ' 남음' : '';

  $('clock').textContent = clock;
  $('dateText').textContent = dateFmt.format(d);
  $('status').textContent = st.label;
  $('bar').style.width = st.pct + '%';
  $('range').textContent = st.range;
  $('pct').textContent = st.kind === 'class' || st.kind === 'break' || st.kind === 'lunch' ? `${st.pct}% 진행` : '';
  $('nextBell').textContent = st.next ? st.next.label : '--:--';
  $('remain').textContent = remain;
  $('bubble').textContent = st.bubble;
  document.title = st.next ? `${st.label} · ${remain}` : `수업 시보 · ${st.label}`;
  renderGantt(now);
  renderProgress(now);

  // 쉬는 시간 화면
  const isBreak = st.kind === 'break' || st.kind === 'lunch';
  $('breakBtn').classList.toggle('hidden', !isBreak);
  if (lastKind !== st.kind && breakOpen && !isBreak) closeBreak();
  lastKind = st.kind;
  if (breakOpen && isBreak) {
    $('bChip').textContent = `${st.ended}교시 종료 · ${periods()[st.ended - 1].et}`;
    $('bTitle').textContent = st.label;
    $('bCount').textContent = hms(st.total - st.done);
    $('bBar').style.width = st.pct + '%';
    $('bNext').textContent = `다음 · ${st.nextP.n}교시 ${st.nextP.st} 시작`;
    $('bBubble').textContent = st.kind === 'lunch' ? '맛있게 드시고 오세요!' : '물 한 잔 마시고 와요!';
  }

  // 작은 시계 창
  if (mini) {
    mini.chip.textContent = st.label;
    mini.date.textContent = miniDateFmt.format(d);
    mini.clock.textContent = clock;
    mini.bar.style.width = st.pct + '%';
    mini.next.textContent = st.next ? st.next.label : '--:--';
    mini.remain.textContent = remain;
  }
}

function openBreak() {
  breakOpen = true;
  $('breakView').classList.remove('hidden');
  $('breakView').requestFullscreen?.().catch(() => {});
  tick();
}
function closeBreak() {
  breakOpen = false;
  $('breakView').classList.add('hidden');
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
}
$('breakBtn').onclick = openBreak;
$('bBack').onclick = closeBreak;
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && breakOpen) closeBreak(); });

// ---------- 작은 시계 창 (Document Picture-in-Picture) ----------
$('miniBtn').onclick = async () => {
  if (!('documentPictureInPicture' in window)) {
    toast('이 브라우저는 작은 시계 창을 지원하지 않음 · Chrome이나 Edge에서 여세요');
    return;
  }
  if (mini) { mini.win.focus(); return; }
  const win = await window.documentPictureInPicture.requestWindow({ width: 360, height: 200 });
  for (const l of document.querySelectorAll('link[rel="stylesheet"]')) {
    const n = win.document.createElement('link');
    n.rel = 'stylesheet';
    n.href = l.href;
    win.document.head.append(n);
  }
  win.document.title = '수업 시보';
  win.document.body.innerHTML =
    '<div class="mini"><div class="blob" aria-hidden="true"></div>' +
    '<div class="top-row"><div class="lead"><span class="chip"></span><span class="mdate"></span></div><img alt="강사 최갑근"></div>' +
    '<div class="clock"></div><div class="bar"><div></div></div>' +
    '<div class="foot"><span>다음 시보 <span class="num nx"></span></span><span class="num rm"></span></div></div>';
  const q = (s) => win.document.querySelector(s);
  q('img').src = new URL('assets/avatar.webp', location.href).href;
  mini = { win, chip: q('.chip'), date: q('.mdate'), clock: q('.clock'), bar: q('.bar > div'), next: q('.nx'), remain: q('.rm') };
  win.addEventListener('pagehide', () => { mini = null; });
  tick();
};

// ---------- 알림 ----------
let toastTimer;
function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('hidden'), 3500);
}

// ---------- 시작 ----------
markLocal();
renderRun();
renderCustom();
syncPresets();
await load(true);
tick();
setInterval(tick, 1000);
setInterval(() => load(false), 5 * 60 * 1000);
