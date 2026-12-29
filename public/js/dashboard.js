import { SEED, toM, classDays } from './seed.js';
import { getPlan, markLocal } from './api.js';

// 화면(PC·모바일)에 없는 요소는 빈 요소로 대신해 같은 코드로 두 화면을 그림
const spare = new Map();
const $ = (id) => document.getElementById(id) || spare.get(id) || spare.set(id, document.createElement('div')).get(id);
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
let today = seoul().day;

// ---------- 데이터 ----------
async function load(first) {
  try {
    data = await getPlan();
  } catch {
    if (first) toast('서버에 연결하지 못해 기본 시간표를 사용함');
  }
  setCourse(pickCourse(seoul()), true);
}

// 과정의 수업일 (기간이 없으면 null → 매일 수업으로 봄)
const dayCache = new Map();
function cdays(c) {
  if (!c) return null;
  const sig = JSON.stringify([c.start, c.end, c.days, c.off, c.extra]);
  let e = dayCache.get(c.id);
  if (!e || e.sig !== sig) {
    const list = classDays(c);
    e = { sig, list, set: list ? new Set(list) : null };
    dayCache.set(c.id, e);
  }
  return e;
}
const isClassDay = (c, day) => { const d = cdays(c); return !d || !d.set ? true : d.set.has(day); };

function periodsOf(c) {
  if (!c) return [];
  return c.periods
    .map((p, i) => ({ n: i + 1, s: toM(p.s) * 60, e: toM(p.e) * 60, st: p.s, et: p.e, bellS: p.bellS, bellE: p.bellE }))
    .sort((a, b) => a.s - b.s);
}
// 선택된 과정의 오늘 교시 (수업일이 아니면 없음)
function periods() {
  return course && isClassDay(course, today) ? periodsOf(course) : [];
}

// 오늘 수업일인 과정 (기간이 등록된 과정만)
function todayCourses(day) {
  return data.courses.filter((c) => c.periods.length && cdays(c).set && cdays(c).set.has(day));
}

// 과정 자동 선택: 오늘 수업일인 과정 중 지금 시간대(시작 1시간 전 ~ 끝)인 과정 → 다음에 시작할 과정 → 마지막에 끝난 과정
// 오늘 수업일인 과정이 없으면 관리자가 정한 과정을 씀
function pickCourse(now) {
  const fallback = data.courses.find((c) => c.id === data.activeId) || data.courses[0] || null;
  const cands = todayCourses(now.day);
  if (!cands.length) return fallback;
  const span = (c) => { const ps = periodsOf(c); return [ps[0].s, ps[ps.length - 1].e]; };
  const byStart = (a, b) => span(a)[0] - span(b)[0];
  const inWin = cands.filter((c) => { const [s, e] = span(c); return now.secs >= s - 3600 && now.secs < e; }).sort(byStart);
  if (inWin.length) return inWin[0];
  const next = cands.filter((c) => span(c)[0] > now.secs).sort(byStart);
  if (next.length) return next[0];
  return cands.sort((a, b) => span(b)[1] - span(a)[1])[0];
}

function setCourse(c, force) {
  if (!force && (c?.id ?? null) === (course?.id ?? null)) return;
  course = c;
  $('courseName').textContent = '강사 최갑근 · ' + (course ? course.name : '등록된 과정 없음');
  renderRule();
  schedule();
}

const shortFmt = new Intl.DateTimeFormat('ko-KR', { timeZone: 'UTC', month: 'long', day: 'numeric', weekday: 'short' });
const shortDate = (s) => shortFmt.format(new Date(s + 'T00:00:00Z'));
function nextClassDay(c, day) {
  const d = cdays(c);
  return d && d.list ? d.list.find((x) => x > day) || null : null;
}

function renderRule() {
  if (course && course.periods.length && !isClassDay(course, today)) {
    const nx = nextClassDay(course, today);
    $('rule').textContent = '오늘은 수업일이 아님' + (nx ? ` · 다음 수업 ${shortDate(nx)}` : '');
    return;
  }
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
// 시보음 종류: 음악 뒤에 안내 음성이 나옴. tune은 들어보기 창에 보이는 안내 문구
// rank: 같은 시각에 겹치면 숫자가 작은 것 하나만 울림
const BELLS = {
  classStart: { file: 'class-start.mp3', label: '강의 시작', tune: '강의를 시작합니다', rank: 1 },
  classEnd: { file: 'class-end.mp3', label: '강의 종료', tune: '강의를 종료합니다. 수고하셨습니다', rank: 2 },
  lunchStart: { file: 'lunch-start.mp3', label: '점심 시작', tune: '점심시간입니다. 맛있게 드세요', rank: 4 },
  lunchEnd: { file: 'lunch-end.mp3', label: '점심 종료', tune: '점심시간이 끝났습니다. 오후 강의를 시작합니다', rank: 3 },
  periodStart: { file: 'period-start.mp3', label: '교시 시작', tune: '수업을 시작합니다', rank: 5 },
  periodEnd: { file: 'period-end.mp3', label: '교시 종료', tune: '쉬는 시간입니다', rank: 6 }
};
for (const b of Object.values(BELLS)) {
  b.audio = new Audio(new URL(`bells/${b.file}?v=3`, audio.src).href);
  b.audio.preload = 'auto';
}
const bellAudios = () => [audio, ...Object.values(BELLS).map((b) => b.audio)];
function stopAudios() {
  for (const a of bellAudios()) { a.pause(); try { a.currentTime = 0; } catch {} }
}

// kind가 없으면(직접 시보) 기본 시보음을 냄
function ring(kind) {
  const a = BELLS[kind] ? BELLS[kind].audio : audio;
  stopAudios();
  return a.play().catch(() => {
    if (a !== audio && a.error) return audio.play().catch(() => {});
    toast('브라우저가 소리를 막음 · 시보 시작을 다시 누르세요');
  });
}

// 종료 예고음: 짧은 두 번의 '띵' (파일 없이 만듦)
function warnSamples(sr) {
  const tone = 0.16, gap = 0.1, n = Math.round(sr * (tone * 2 + gap + 0.05));
  const out = new Float32Array(n);
  for (const t0 of [0, tone + gap]) {
    const a = Math.round(t0 * sr), len = Math.round(tone * sr);
    for (let i = 0; i < len; i++) {
      const t = i / sr, env = Math.min(1, i / (0.01 * sr)) * Math.exp(-t * 9);
      out[a + i] += 0.5 * env * (Math.sin(2 * Math.PI * 1320 * t) + 0.35 * Math.sin(2 * Math.PI * 2640 * t));
    }
  }
  return out;
}
const warnAudio = (() => {
  const sr = 22050, s = warnSamples(sr), b = new ArrayBuffer(44 + s.length * 2), v = new DataView(b);
  const w = (o, str) => { for (let i = 0; i < str.length; i++) v.setUint8(o + i, str.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + s.length * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true);
  v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, s.length * 2, true);
  for (let i = 0; i < s.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s[i])) * 32767, true);
  return new Audio(URL.createObjectURL(new Blob([b], { type: 'audio/wav' })));
})();
function ringWarn() {
  warnAudio.currentTime = 0;
  warnAudio.play().catch(() => {});
}

// 시보 예약: 탭이 숨겨지면 브라우저가 타이머를 늦추므로
// 시보음을 오디오 시계(AudioContext)에 미리 예약해 정해진 시각에 재생함
let actx = null;
let buf = null;
const bellBufs = {}; // 시보음 종류 → 디코딩한 소리
let warnBuf = null;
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
  // 한 곡을 못 받아도 나머지는 울리도록 따로 받음 (못 받은 곡은 기본 시보음으로 대신함)
  await Promise.all(Object.entries(BELLS).map(async ([k, b]) => {
    if (bellBufs[k]) return;
    try {
      const r = await fetch(b.audio.src);
      if (r.ok) bellBufs[k] = await actx.decodeAudioData(await r.arrayBuffer());
    } catch {}
  }));
  if (!warnBuf) {
    const s = warnSamples(actx.sampleRate);
    warnBuf = actx.createBuffer(1, s.length, actx.sampleRate);
    warnBuf.copyToChannel(s, 0);
  }
  return actx.state === 'running';
}

const audioReady = () => !!(actx && buf && actx.state === 'running');

// 오늘 울릴 교시 시보: 오늘 수업일인 과정 모두 + 기간이 없는 선택 과정
// 교시 사이가 점심인지 (상태 표시와 시보음 구분에 함께 씀)
function isLunchGap(c, p, nx) {
  const ls = c.lunchS ? toM(c.lunchS) * 60 : null;
  const le = c.lunchE ? toM(c.lunchE) * 60 : null;
  return (ls !== null && le !== null && p.e < le && nx.s > ls) || nx.s - p.e >= 2400;
}

// kind: BELLS의 종류(강의·점심·교시의 시작·종료) / warn(종료 예고)
function bellList(now) {
  const list = [];
  const cs = todayCourses(now.day);
  if (course && !cdays(course).set && !cs.includes(course)) cs.push(course);
  for (const c of cs) {
    const warn = Number(c.warnMin) || 0;
    const ps = periodsOf(c);
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i], pv = ps[i - 1], nx = ps[i + 1];
      const startKind = !pv ? 'classStart' : isLunchGap(c, pv, p) ? 'lunchEnd' : 'periodStart';
      const endKind = !nx ? 'classEnd' : isLunchGap(c, p, nx) ? 'lunchStart' : 'periodEnd';
      if (p.bellS) list.push({ key: `${now.day}-${c.id}-S-${p.st}`, sec: p.s, kind: startKind });
      if (p.bellE) list.push({ key: `${now.day}-${c.id}-E-${p.et}`, sec: p.e, kind: endKind });
      if (warn && p.e - warn * 60 > p.s) list.push({ key: `${now.day}-${c.id}-W-${p.et}`, sec: p.e - warn * 60, kind: 'warn' });
    }
  }
  // 같은 시각에 여러 시보음이 겹치면 하나만 남김 (쉬는 시간이 없는 과정, 과정이 겹치는 날)
  const top = new Map();
  for (const b of list) {
    if (b.kind === 'warn') continue;
    const o = top.get(b.sec);
    if (!o || BELLS[b.kind].rank < BELLS[o.kind].rank) top.set(b.sec, b);
  }
  return list.filter((b) => b.kind === 'warn' || top.get(b.sec) === b);
}

// 앞으로 울릴 시보의 절대 시각(ms)
function upcoming() {
  const t = Date.now();
  const now = seoul(new Date(t));
  const msOfDay = now.secs * 1000 + (t % 1000);
  const list = [];
  for (const b of bellList(now)) {
    const at = t + b.sec * 1000 - msOfDay;
    if (at > t) list.push({ key: b.key, at, kind: b.kind });
  }
  for (const c of custom) if (!c.done && c.at > t) list.push({ key: `C-${c.id}`, at: c.at, kind: 'bell' });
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
  for (const { key, at, kind } of upcoming()) {
    if (sched.has(key)) continue;
    const node = actx.createBufferSource();
    node.buffer = kind === 'warn' ? warnBuf : bellBufs[kind] || buf;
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
      await Promise.all(bellAudios().map(async (a) => {
        try { a.muted = true; await a.play(); a.pause(); a.currentTime = 0; } catch {}
        a.muted = false;
      }));
      try { warnAudio.muted = true; await warnAudio.play(); warnAudio.pause(); } catch {}
      warnAudio.muted = false;
    }
    running = true;
    markPast();
    schedule();
  } else {
    running = false;
    cancelAll();
    stopAudios();
  }
  renderRun();
};

// ---------- 시보음 들어보기 ----------
let bellDlg = null;
function openBells() {
  if (!bellDlg) {
    bellDlg = document.createElement('dialog');
    bellDlg.className = 'bells';
    const h = document.createElement('h2');
    h.textContent = '시보음 들어보기';
    bellDlg.append(h);
    const rows = [];
    const sync = () => {
      for (const { btn, b } of rows) {
        const on = !b.audio.paused && !b.audio.ended;
        btn.textContent = on ? '멈춤' : '듣기';
        btn.classList.toggle('on', on);
      }
    };
    for (const [k, b] of Object.entries(BELLS)) {
      const row = document.createElement('div'), txt = document.createElement('div');
      const name = document.createElement('b'), tune = document.createElement('span'), btn = document.createElement('button');
      row.className = 'bells-row';
      name.textContent = b.label;
      tune.textContent = b.tune;
      btn.type = 'button';
      btn.setAttribute('aria-label', `${b.label} 듣기`);
      btn.onclick = () => { if (!b.audio.paused && !b.audio.ended) stopAudios(); else ring(k); };
      for (const ev of ['play', 'pause', 'ended']) b.audio.addEventListener(ev, sync);
      txt.append(name, tune);
      row.append(txt, btn);
      rows.push({ btn, b });
      bellDlg.append(row);
    }
    // 무료 음성의 출처 표기 (타입캐스트 이용 조건)
    const src = document.createElement('p'), link = document.createElement('a');
    src.className = 'bells-src';
    link.href = 'https://typecast.ai/kr';
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = 'https://typecast.ai/kr';
    src.append('이 콘텐츠의 목소리는 "타입캐스트"로 만들었어요. 고품질의 더 다양한 목소리를 타입캐스트(', link, ')에서 만나보세요.');
    bellDlg.append(src);
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'bells-close';
    close.textContent = '닫기';
    close.onclick = () => bellDlg.close();
    bellDlg.append(close);
    bellDlg.addEventListener('close', stopAudios);
    bellDlg.addEventListener('click', (e) => { if (e.target === bellDlg) bellDlg.close(); });
    document.body.append(bellDlg);
    sync();
  }
  bellDlg.showModal();
}
$('testBtn').onclick = openBells;

function renderRun() {
  const b = $('runBtn');
  b.textContent = running ? '● 시보 켜짐' : '시보 시작';
  b.className = 'pill ' + (running ? 'dark' : 'orange');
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
    if (now.secs >= b.sec && now.secs - b.sec < 90 && !played.has(b.key)) {
      played.add(b.key);
      if (!viaAudio) { if (b.kind === 'warn') ringWarn(); else ring(b.kind); }
    }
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
  const st = { kind: 'none', label: '시보 대기', range: '정해진 교시 없음', done: 0, total: 1, bubble: '필요할 때 시보를 추가해요', current: null };
  if (course && course.periods.length && !isClassDay(course, now.day)) {
    const nx = nextClassDay(course, now.day);
    Object.assign(st, { kind: 'off', label: '오늘은 수업 없음', range: nx ? `다음 수업 ${shortDate(nx)}` : '남은 수업일 없음', bubble: '편히 쉬어요!' });
  }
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
          const lunch = isLunchGap(course, p, nx);
          Object.assign(st, { kind: lunch ? 'lunch' : 'break', label: lunch ? '점심시간' : '쉬는 시간', range: `${p.et} – ${nx.st}`, done: secs - p.e, total: nx.s - p.e, bubble: lunch ? '맛있는 점심 드세요' : '잠깐 쉬어 가요', ended: p.n, nextP: nx });
          break;
        }
      }
    }
  }
  // 다음 시보 (교시 시보와 직접 시보 중 가장 이른 것)
  let next = null;
  for (const b of bellList(now)) if (b.kind !== 'warn' && b.sec > secs && (next === null || b.sec - secs < next.remain)) next = { remain: b.sec - secs, label: hmFmt.format(new Date(Date.now() + (b.sec - secs) * 1000)) };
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
// 모바일 시간표: 교시마다 한 줄 목록 (id="plist"가 있는 화면에서만)
function renderPlist(now) {
  const box = document.getElementById('plist');
  if (!box) return;
  const ps = periods();
  const items = ps.map((p) => ({ name: `${p.n}교시`, s: p.s, e: p.e, r: `${p.st}–${p.et}` }));
  if (course && course.lunchS && course.lunchE && ps.length) {
    items.push({ name: '점심', s: toM(course.lunchS) * 60, e: toM(course.lunchE) * 60, r: `${course.lunchS}–${course.lunchE}`, lunch: true });
  }
  items.sort((a, b) => a.s - b.s);
  const sig = JSON.stringify(items.map((x) => x.name + x.r)) + (course ? course.id : '');
  if (box.dataset.sig !== sig) {
    box.dataset.sig = sig;
    box.replaceChildren();
    if (!items.length) {
      const p = document.createElement('p');
      p.className = 'empty';
      p.textContent = course && course.periods.length ? '오늘은 이 과정의 수업일이 아님' : '정해진 교시 없음 · 직접 시보만 사용';
      box.append(p);
    }
    for (const it of items) {
      const row = document.createElement('div');
      row.className = 'pl-row' + (it.lunch ? ' lunch' : '');
      row.innerHTML = '<b></b><span class="pl-t num"></span><span class="pl-b"></span><i class="pl-bar"><i></i></i>';
      row.querySelector('b').textContent = it.name;
      row.querySelector('.pl-t').textContent = it.r;
      row._it = it;
      box.append(row);
    }
  }
  for (const row of box.querySelectorAll('.pl-row')) {
    const it = row._it;
    const st = now.secs >= it.e ? 'done' : now.secs >= it.s ? 'now' : 'next';
    row.classList.toggle('done', st === 'done');
    row.classList.toggle('now', st === 'now');
    row.querySelector('.pl-b').textContent = st === 'done' ? '완료' : st === 'now' ? '진행 중' : '';
    row.querySelector('.pl-bar > i').style.width = st === 'now' ? ((now.secs - it.s) / (it.e - it.s)) * 100 + '%' : st === 'done' ? '100%' : '0';
  }
}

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
      p.textContent = course && course.periods.length ? '오늘은 이 과정의 수업일이 아님' : '이 과정은 정해진 교시 없이 직접 시보만 사용함';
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
function progressOf(now) {
  const d = cdays(course);
  if (!d || !d.list) return null;
  const days = d.list;
  const ps = periodsOf(course);
  const today = now.day;
  const past = days.filter((x) => x < today).length;
  const isToday = d.set.has(today);
  const doneToday = isToday ? ps.filter((p) => now.secs >= p.e).length : 0;
  const curDay = past + (isToday ? 1 : 0);
  return { days, ps, past, isToday, doneToday, curDay, curHour: past * ps.length + doneToday, totalHour: days.length * ps.length };
}

function renderProgress(now) {
  const pr = progressOf(now);
  const none = !pr;
  for (const el of document.querySelectorAll('#progress .pg-cell')) el.classList.toggle('hidden', none);
  $('pgEmpty').classList.toggle('hidden', !none);
  if (none) return;
  const { days, ps, past, isToday, doneToday, curDay, curHour, totalHour } = pr;
  const today = now.day;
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
  // 일차별 주제: 오늘이 수업일이면 오늘 주제, 아니면 다음 수업일과 그 주제
  const topics = course.topics || [];
  let topic = '';
  if (isToday) topic = topics[curDay - 1] ? `오늘 주제 · ${topics[curDay - 1]}` : '';
  else if (past < days.length) topic = `다음 수업 ${shortDate(days[past])} · ${past + 1}일차` + (topics[past] ? ` · ${topics[past]}` : '');
  $('dayTopic').textContent = topic;
  $('dayTopic').classList.toggle('hidden', !topic);
  $('hourTag').textContent = isToday ? `오늘 ${doneToday} / ${ps.length}시수` : `하루 ${ps.length}시수`;
  $('hourCur').textContent = curHour;
  $('hourTotal').textContent = totalHour;
  $('hourBar').style.width = (totalHour ? (curHour / totalHour) * 100 : 0) + '%';
}

function tick() {
  const now = seoul();
  if (now.day !== today) { today = now.day; renderRule(); schedule(); }
  setCourse(pickCourse(now));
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
  if (document.getElementById('gantt')) renderGantt(now);
  renderPlist(now);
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
    const pr = progressOf(now);
    mini.prog.textContent = pr ? `${pr.curDay}일차 · ${pr.curHour}/${pr.totalHour}시수` : '';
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
    '<div class="foot"><span>다음 시보 <span class="num nx"></span> <span class="rm"></span></span><span class="mp"></span></div></div>';
  const q = (s) => win.document.querySelector(s);
  q('img').src = new URL('assets/avatar.webp', location.href).href;
  mini = { win, chip: q('.chip'), date: q('.mdate'), clock: q('.clock'), bar: q('.bar > div'), next: q('.nx'), remain: q('.rm'), prog: q('.mp') };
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
