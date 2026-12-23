/* =========================================================
   r-906 LIVE 응원봉 제어 콘솔 — app.js
   UI 상태 · 색 계산 · 제어 패킷 · Three.js 장면(아레나 · 단일 응원봉)
   ========================================================= */

const $ = (id) => document.getElementById(id);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

/* ---------- 상수 ---------- */
const PRESETS = [
  { name: '화이트', hex: '#F2F8FF' },
  { name: '아이스', hex: '#9BE8FF' },
  { name: '시안', hex: '#22C8FF' },
  { name: '블루', hex: '#3D7BFF' },
  { name: '바이올렛', hex: '#8A6CFF' },
  { name: '핑크', hex: '#FF4FA3' },
  { name: '골드', hex: '#FFD25E' },
  { name: '레드', hex: '#FF3B4E' }
];

const PATTERNS = [
  { id: 'static', ko: '상시 점등', en: 'STATIC' },
  { id: 'breath', ko: '호흡', en: 'BREATH' },
  { id: 'strobe', ko: '스트로브', en: 'STROBE' },
  { id: 'wave', ko: '컬러 웨이브', en: 'WAVE' },
  { id: 'rainbow', ko: '레인보우', en: 'RAINBOW' },
  { id: 'heartbeat', ko: '심박', en: 'HEARTBEAT' }
];
const MODE_CODES = { static: 0, breath: 1, strobe: 2, wave: 3, rainbow: 4, heartbeat: 5 };

const HEADS = [
  { id: 'diamond', ko: '다이아', en: 'DIAMOND' },
  { id: 'star', ko: '별', en: 'STAR' },
  { id: 'ring', ko: '오브 링', en: 'ORB RING' },
  { id: 'heart', ko: '하트', en: 'HEART' }
];

const MATRIX_MODES = [
  { id: 'off', ko: '파도', en: 'PATTERN', code: 0 },
  { id: 'heart', ko: '하트', en: 'HEART', code: 1 },
  { id: 'star', ko: '별', en: 'STAR', code: 2 },
  { id: 'waves', ko: '물결', en: 'WAVES', code: 3 },
  { id: 'ripple', ko: '리플', en: 'RIPPLE', code: 4 },
  { id: 'rainbow', ko: '레인보우', en: 'RAINBOW', code: 5 },
  { id: 'check', ko: '체크', en: 'CHECK', code: 6 },
  { id: 'text', ko: '글자', en: 'TEXT', code: 7 }
];
const MATRIX_CODES = {};
MATRIX_MODES.forEach((m) => { MATRIX_CODES[m.id] = m.code; });

const CUES = [
  { id: 'intro', label: 'INTRO', hex: '#DCEBFF', pattern: 'breath', bpm: 84, dimmer: 70, waveDir: 'co', beats: 16 },
  { id: 'verse', label: 'VERSE', hex: '#22C8FF', pattern: 'wave', bpm: 108, dimmer: 86, waveDir: 'lr', beats: 16 },
  { id: 'chorus', label: 'CHORUS', hex: '#FF4FA3', pattern: 'strobe', bpm: 132, dimmer: 100, waveDir: 'co', beats: 32 },
  { id: 'encore', label: 'ENCORE', hex: '#FFD25E', pattern: 'rainbow', bpm: 144, dimmer: 96, waveDir: 'lr', beats: 16 }
];

const CAM_PRESETS = {
  front:    { view: 'arena',  pos: [0, 46, 52],    target: [0, 0, -5],    label: 'CAM 01 · FRONT',    maxPolar: Math.PI * 0.495 },
  audience: { view: 'arena',  pos: [0, 3.6, 12.5], target: [0, 7.2, -18],  label: 'CAM 02 · AUDIENCE', maxPolar: Math.PI * 0.495 },
  top:      { view: 'arena',  pos: [0, 66, 16],    target: [0, 1, 3],     label: 'CAM 03 · TOP',      maxPolar: Math.PI * 0.495 },
  single:   { view: 'single', pos: [4.3, 2.0, 9.8], target: [0, 0.35, 0], label: 'CAM 04 · SINGLE',  maxPolar: Math.PI * 0.62 }
};

const state = {
  power: true,
  hex: '#22C8FF', r: 34, g: 200, b: 255,
  pattern: 'wave',
  bpm: 116,
  dimmer: 88,
  waveDir: 'lr',
  motion: false,
  view: 'arena',
  cam: 'front',
  matrix: 'off',
  matrixText: 'r-906',
  artist: 'r-906',
  head: 'diamond',
  seq: 1,
  auto: false,
  autoCue: 0,
  autoBeats: 0
};

/* ---------- 색 도우미 ---------- */
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const hex2 = (n) => clamp(Math.round(n), 0, 255).toString(16).toUpperCase().padStart(2, '0');

function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function rgbToHex(r, g, b) {
  return '#' + hex2(r) + hex2(g) + hex2(b);
}

function rgbToHsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  return { h: Math.round(h), s: Math.round(s * 100), v: Math.round(max * 100) };
}

/* ---------- 상태 변경 ---------- */
function bumpSeq() {
  state.seq = state.seq >= 254 ? 1 : state.seq + 1;
}

function applyColor(hex, bump = true) {
  const rgb = hexToRgb(hex);
  if (!rgb) return;
  state.r = rgb.r; state.g = rgb.g; state.b = rgb.b;
  state.hex = rgbToHex(rgb.r, rgb.g, rgb.b);
  if (bump) bumpSeq();
  refreshUI();
}

function isCueMatched(c) {
  return state.power && state.hex.toUpperCase() === c.hex && state.pattern === c.pattern &&
    state.bpm === c.bpm && state.dimmer === c.dimmer && state.waveDir === c.waveDir;
}

function matchedCue() {
  return CUES.find(isCueMatched) || null;
}

function applyCue(i) {
  const c = CUES[i];
  if (!c) return;
  state.autoCue = i;
  state.autoBeats = 0;
  state.power = true;
  state.pattern = c.pattern;
  state.bpm = c.bpm;
  state.dimmer = c.dimmer;
  state.waveDir = c.waveDir;
  const rgb = hexToRgb(c.hex);
  state.r = rgb.r; state.g = rgb.g; state.b = rgb.b;
  state.hex = rgbToHex(rgb.r, rgb.g, rgb.b);
  bumpSeq();
  refreshUI();
}

function toggleAuto() {
  if (state.auto) {
    state.auto = false;
    refreshUI();
  } else {
    state.auto = true;
    applyCue(0);
  }
}

/* ---------- UI 구성 ---------- */
function buildPresets() {
  const wrap = $('presets');
  PRESETS.forEach((p) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'preset';
    b.dataset.hex = p.hex;
    b.title = p.name + ' ' + p.hex;
    b.innerHTML = `<span class="sw" style="background:${p.hex}"></span><span class="lb">${p.name}</span>`;
    b.addEventListener('click', () => applyColor(p.hex));
    wrap.appendChild(b);
  });
}

function buildPatterns() {
  const wrap = $('patternGrid');
  PATTERNS.forEach((p) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn pattern-btn';
    b.dataset.pattern = p.id;
    b.innerHTML = `<b>${p.ko}</b><small>${p.en}</small>`;
    b.addEventListener('click', () => {
      state.pattern = p.id;
      bumpSeq();
      refreshUI();
    });
    wrap.appendChild(b);
  });
}

function buildHeads() {
  const wrap = $('shapeGrid');
  HEADS.forEach((h) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn shape-btn';
    b.dataset.head = h.id;
    b.innerHTML = `<b>${h.ko}</b><small>${h.en}</small>`;
    b.addEventListener('click', () => {
      state.head = h.id;
      bumpSeq();
      applyHeadVisibility();
      refreshUI();
    });
    wrap.appendChild(b);
  });
}

function buildMatrix() {
  const wrap = $('matrixGrid');
  MATRIX_MODES.forEach((m) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn matrix-btn';
    b.dataset.matrix = m.id;
    b.innerHTML = `<b>${m.ko}</b><small>${m.en}</small>`;
    b.addEventListener('click', () => {
      state.matrix = m.id;
      bumpSeq();
      refreshUI();
    });
    wrap.appendChild(b);
  });
}

function buildCues() {
  const wrap = $('cueGrid');
  CUES.forEach((c, i) => {
    const pat = PATTERNS.find((p) => p.id === c.pattern);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'cue';
    b.dataset.cue = c.id;
    b.title = c.label + ' 큐 적용';
    b.innerHTML = `<b><i style="background:${c.hex}"></i>${c.label}</b><span>${pat.ko} · ${c.bpm} BPM<br>밝기 ${c.dimmer}% · ${c.beats}박</span>`;
    b.addEventListener('click', () => {
      applyCue(i);
    });
    wrap.appendChild(b);
  });
}

/* ---------- 탭 BPM ---------- */
let tapTimes = [];
let tapFlashTimer = null;
function tapBpm() {
  const now = performance.now() / 1000;
  if (tapTimes.length && now - tapTimes[tapTimes.length - 1] > 2) tapTimes = [];
  tapTimes.push(now);
  if (tapTimes.length > 6) tapTimes.shift();
  if (tapTimes.length >= 2) {
    const span = tapTimes[tapTimes.length - 1] - tapTimes[0];
    const avg = span / (tapTimes.length - 1);
    const bpm = clamp(Math.round(60 / avg), 60, 180);
    state.bpm = bpm;
    $('tapInfo').textContent = `측정한 BPM ${bpm} · ${tapTimes.length}번 탭`;
    refreshUI();
  } else {
    $('tapInfo').textContent = '계속 두드리면 BPM을 잽니다.';
  }
  const btn = $('tapBtn');
  btn.classList.add('hit');
  clearTimeout(tapFlashTimer);
  tapFlashTimer = setTimeout(() => btn.classList.remove('hit'), 140);
}

/* ---------- 이벤트 ---------- */
function bindEvents() {
  $('colorPicker').addEventListener('input', (e) => applyColor(e.target.value));
  $('hexInput').addEventListener('change', (e) => {
    const rgb = hexToRgb(e.target.value);
    if (rgb) applyColor(e.target.value);
    else e.target.value = state.hex;
  });
  $('hexInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });

  $('bpmRange').addEventListener('input', (e) => {
    state.bpm = +e.target.value;
    tapTimes = [];
    refreshUI();
  });
  $('bpmRange').addEventListener('change', () => bumpSeq());
  $('dimRange').addEventListener('input', (e) => { state.dimmer = +e.target.value; refreshUI(); });
  $('dimRange').addEventListener('change', () => bumpSeq());

  $('waveDir').addEventListener('change', (e) => { state.waveDir = e.target.value; bumpSeq(); refreshUI(); });
  $('powerBtn').addEventListener('click', () => { state.power = !state.power; bumpSeq(); refreshUI(); });
  $('motionChk').addEventListener('change', (e) => { state.motion = e.target.checked; refreshUI(); });

  $('tapBtn').addEventListener('click', tapBpm);
  $('autoBtn').addEventListener('click', toggleAuto);

  $('artistInput').addEventListener('input', (e) => {
    state.artist = e.target.value;
    drawStageScreen(performance.now() / 1000, true);
  });

  $('matrixText').addEventListener('input', (e) => {
    state.matrixText = e.target.value;
    if (state.matrix !== 'text') state.matrix = 'text';
    bumpSeq();
    refreshUI();
  });

  $$('.cam-btn').forEach((b) => b.addEventListener('click', () => setCam(b.dataset.cam)));

  $('copyJson').addEventListener('click', (e) => copyText($('jsonOut').textContent, e.currentTarget));
  $('copyHex').addEventListener('click', (e) => copyText($('hexBytes').textContent.trim(), e.currentTarget));
  $('vpRetry').addEventListener('click', () => retryLoadThree());

  $$('.tab').forEach((btn) => btn.addEventListener('click', () => setTab(btn.dataset.tab)));
}

async function copyText(text, btn) {
  let ok = false;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      ok = true;
    }
  } catch (err) { ok = false; }
  if (!ok) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
    document.body.removeChild(ta);
  }
  const old = btn.textContent;
  btn.textContent = ok ? '복사됨' : '복사 실패';
  clearTimeout(btn._t);
  btn._t = setTimeout(() => { btn.textContent = old; }, 1400);
}

function setTab(tab) {
  const sim = tab === 'console';
  $('tabConsole').hidden = !sim;
  $('tabLearn').hidden = sim;
  $$('.tab').forEach((b) => {
    const on = b.dataset.tab === tab;
    b.classList.toggle('active', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  if (threeReady) resize3D();
}

/* ---------- 패킷 ---------- */
function packetObject() {
  const dmxDim = state.power ? Math.round(state.dimmer / 100 * 255) : 0;
  const o = {
    protocol: 'penlight-ctrl/2',
    seq: state.seq,
    power: state.power,
    color: { r: state.r, g: state.g, b: state.b, hex: state.hex },
    dimmer: dmxDim,
    mode: state.pattern,
    modeCode: MODE_CODES[state.pattern],
    bpm: state.bpm,
    waveDirection: state.waveDir,
    matrix: state.matrix,
    matrixCode: MATRIX_CODES[state.matrix],
    head: state.head,
    zone: 'ALL'
  };
  if (state.matrix === 'text') o.matrixText = state.matrixText;
  return o;
}

function packetBytes(o) {
  const bytes = [
    0xAA, 0x55, 0x0B,
    o.power ? 1 : 0,
    o.modeCode,
    o.color.r, o.color.g, o.color.b,
    o.dimmer,
    o.bpm,
    o.matrixCode,
    o.seq & 0xFF
  ];
  let xor = 0;
  for (let i = 2; i < bytes.length; i++) xor ^= bytes[i];
  bytes.push(xor);
  return bytes;
}

/* ---------- UI 갱신 ---------- */
function refreshAutoBtn() {
  const b = $('autoBtn');
  b.textContent = state.auto ? '자동 쇼 정지' : '자동 쇼 시작';
  b.classList.toggle('playing', state.auto);
}

function updateShowStatus() {
  const cue = CUES[state.autoCue];
  if (state.auto) {
    const cur = Math.min(cue.beats, Math.floor(state.autoBeats) + 1);
    $('showState').textContent = `${cue.label} · ${cur}/${cue.beats}박`;
    $('headCue').textContent = cue.label;
    $('cueProgress').style.width = (clamp(state.autoBeats / cue.beats, 0, 1) * 100).toFixed(1) + '%';
    $('cueInfo').textContent = `${cue.label} 진행 중 — ${cue.beats}박 뒤에 다음 큐로 넘어갑니다.`;
  } else {
    const mc = matchedCue();
    $('showState').textContent = 'MANUAL';
    $('headCue').textContent = mc ? mc.label : 'MANUAL';
    $('cueProgress').style.width = '0%';
    $('cueInfo').textContent = '큐를 누르면 색·패턴·BPM이 한 번에 바뀝니다.';
  }
  $$('.cue').forEach((b, i) => {
    const on = state.auto ? i === state.autoCue : isCueMatched(CUES[i]);
    b.classList.toggle('active', on);
  });
}

function refreshUI() {
  // 색상
  $('colorPicker').value = state.hex.toLowerCase();
  if (document.activeElement !== $('hexInput')) $('hexInput').value = state.hex;
  $('rgbText').textContent = `${state.r}, ${state.g}, ${state.b}`;
  $$('.preset').forEach((b) => b.classList.toggle('active', b.dataset.hex.toUpperCase() === state.hex.toUpperCase()));

  // 패턴
  $$('.pattern-btn').forEach((b) => b.classList.toggle('active', b.dataset.pattern === state.pattern));
  $('waveDir').value = state.waveDir;

  // 슬라이더
  if (document.activeElement !== $('bpmRange')) $('bpmRange').value = state.bpm;
  if (document.activeElement !== $('dimRange')) $('dimRange').value = state.dimmer;
  $('bpmOut').textContent = state.bpm + ' BPM';
  $('dimOut').textContent = state.dimmer + '%';
  $('headBpm').textContent = state.bpm;

  // 전원
  const pb = $('powerBtn');
  pb.textContent = state.power ? '전원 ON' : '전원 OFF';
  pb.classList.toggle('on', state.power);
  pb.classList.toggle('off', !state.power);
  $('headPower').textContent = state.power ? 'ON' : 'OFF';
  $('headPower').classList.toggle('off', !state.power);

  // 무대 타이틀
  if (document.activeElement !== $('artistInput')) $('artistInput').value = state.artist;

  // 헤드 모양 · 매트릭스
  $$('.shape-btn').forEach((b) => b.classList.toggle('active', b.dataset.head === state.head));
  $$('.matrix-btn').forEach((b) => b.classList.toggle('active', b.dataset.matrix === state.matrix));
  if (document.activeElement !== $('matrixText')) $('matrixText').value = state.matrixText;

  // 자동 쇼 · 큐
  refreshAutoBtn();
  updateShowStatus();

  // DMX · HSV · HEX
  const hsv = rgbToHsv(state.r, state.g, state.b);
  const dmxD = state.power ? Math.round(state.dimmer / 100 * 255) : 0;
  $('hexOut').textContent = state.hex;
  $('hsvOut').textContent = `H ${hsv.h}° S ${hsv.s}% V ${hsv.v}%`;
  $('dmxR').textContent = state.r; $('dmxRH').textContent = hex2(state.r);
  $('dmxG').textContent = state.g; $('dmxGH').textContent = hex2(state.g);
  $('dmxB').textContent = state.b; $('dmxBH').textContent = hex2(state.b);
  $('dmxD').textContent = dmxD; $('dmxDH').textContent = hex2(dmxD);

  // 패킷
  const obj = packetObject();
  $('jsonOut').textContent = JSON.stringify(obj, null, 2);
  $('hexBytes').textContent = packetBytes(obj).map(hex2).join(' ');

  // 백스크린
  if (screenCtx) drawStageScreen(performance.now() / 1000, true);
}

/* =========================================================
   Three.js 장면
   ========================================================= */
let T = null;
let OrbitControls = null;
let threeReady = false;
let loadingThree = false;

let renderer = null, scene = null, camera = null, controls = null, vpEl = null;
let arenaGroup = null, singleGroup = null, penRig = null, headSpin = null;
const headGroups = {};
let headMats = null, bezelMat = null, indicatorMat = null;
let glowMat = null, glowSprite = null, innerLight = null;
let headMesh = null, haloGeo = null, haloArr = null;
let seatMeta = [];
let beamGroups = [], beamMats = [], beamLensMats = [];
let edgeMat = null;
let screenCanvas = null, screenCtx = null, screenTex = null, screenLast = -1;
let tmpColor = null, tmpColor2 = null, baseCol = null, whiteCol = null, heartCol = null, starCol = null;
let firstFrameDone = false;
let camTween = null;
let lastNow = 0, lastUi = 0;

const TEXT_GRID = { cols: 24, rows: 10, cell: 16 };
let textCanvas = null, textCtx = null;

function showVpError(message) {
  const err = $('vpError');
  if (!err) return;
  $('vpErrMsg').textContent = message;
  err.hidden = false;
  $('vpLoading').hidden = true;
}

/* CDN이 하나 실패해도 다른 CDN으로 이어서 시도한다. */
const CDN_SETS = [
  {
    name: 'importmap (jsdelivr)',
    load: () => Promise.all([
      import('three'),
      import('three/addons/controls/OrbitControls.js')
    ])
  },
  {
    name: 'jsdelivr esm',
    load: () => Promise.all([
      import('https://cdn.jsdelivr.net/npm/three@0.169.0/+esm'),
      import('https://cdn.jsdelivr.net/npm/three@0.169.0/examples/jsm/controls/OrbitControls.js/+esm')
    ])
  },
  {
    name: 'esm.sh',
    load: () => Promise.all([
      import('https://esm.sh/three@0.169.0'),
      import('https://esm.sh/three@0.169.0/examples/jsm/controls/OrbitControls.js')
    ])
  }
];

async function loadThree() {
  if (threeReady || loadingThree) return;
  loadingThree = true;
  let lastErr = null;
  for (const set of CDN_SETS) {
    try {
      const [THREE, oc] = await set.load();
      T = THREE;
      OrbitControls = oc.OrbitControls;
      break;
    } catch (err) {
      lastErr = err;
      console.warn('[three] 모듈 로딩 실패:', set.name, err);
    }
  }
  loadingThree = false;

  if (!T || !OrbitControls) {
    const detail = lastErr && (lastErr.message || lastErr.name) ? ` (${lastErr.message || lastErr.name})` : '';
    showVpError('3D 모듈을 불러오지 못했습니다' + detail + '. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.');
    return;
  }

  try {
    init3D();
  } catch (err) {
    console.error('3D init failed:', err);
    T = null;
    OrbitControls = null;
    showVpError('3D 장면을 초기화하지 못했습니다. 이 브라우저에서 WebGL을 사용할 수 없는 환경일 수 있습니다.');
  }
}

function retryLoadThree() {
  if (threeReady || loadingThree) return;
  $('vpError').hidden = true;
  $('vpLoading').hidden = false;
  loadThree();
}

function makeGlowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const grd = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.18, 'rgba(255,255,255,0.85)');
  grd.addColorStop(0.45, 'rgba(255,255,255,0.28)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

/* ---------- 아레나 장면 ---------- */
function buildArena(glowTex) {
  const g = new T.Group();
  seatMeta = [];
  beamGroups = [];
  beamMats = [];
  beamLensMats = [];

  // 바닥
  const floor = new T.Mesh(new T.PlaneGeometry(150, 150), new T.MeshStandardMaterial({ color: 0x080c12, roughness: 0.95, metalness: 0.05 }));
  floor.rotation.x = -Math.PI / 2;
  g.add(floor);

  // 무대
  const stageMat = new T.MeshStandardMaterial({ color: 0x141b25, roughness: 0.72, metalness: 0.25 });
  const stage = new T.Mesh(new T.BoxGeometry(28, 1.4, 12), stageMat);
  stage.position.set(0, 0.7, -16);
  g.add(stage);

  // 중앙 돌출 무대(런웨이)
  const runway = new T.Mesh(new T.BoxGeometry(3.6, 1.4, 14), stageMat);
  runway.position.set(0, 0.7, -3.2);
  g.add(runway);

  // 원형 무대
  const roundStage = new T.Mesh(new T.CylinderGeometry(3.3, 3.4, 1.4, 56), stageMat);
  roundStage.position.set(0, 0.7, 5.1);
  g.add(roundStage);

  // 무대 엣지 조명
  edgeMat = new T.MeshBasicMaterial({ color: 0x22c8ff, toneMapped: false });
  const edge1 = new T.Mesh(new T.BoxGeometry(28.05, 0.08, 0.12), edgeMat);
  edge1.position.set(0, 1.42, -10.03);
  g.add(edge1);
  [-1, 1].forEach((sx) => {
    const e = new T.Mesh(new T.BoxGeometry(0.1, 0.08, 14), edgeMat);
    e.position.set(sx * 1.82, 1.42, -3.2);
    g.add(e);
  });
  const edgeRing = new T.Mesh(new T.TorusGeometry(3.32, 0.05, 8, 64), edgeMat);
  edgeRing.rotation.x = Math.PI / 2;
  edgeRing.position.set(0, 1.42, 5.1);
  g.add(edgeRing);

  // LED 백스크린
  screenCanvas = document.createElement('canvas');
  screenCanvas.width = 1024;
  screenCanvas.height = 320;
  screenCtx = screenCanvas.getContext('2d');
  screenTex = new T.CanvasTexture(screenCanvas);
  screenTex.colorSpace = T.SRGBColorSpace;
  const screen = new T.Mesh(new T.PlaneGeometry(28, 9), new T.MeshBasicMaterial({ map: screenTex, toneMapped: false }));
  screen.position.set(0, 10.2, -25.4);
  g.add(screen);
  const screenFrame = new T.Mesh(new T.BoxGeometry(29.4, 10.4, 0.6), new T.MeshStandardMaterial({ color: 0x0d1219, roughness: 0.6, metalness: 0.4 }));
  screenFrame.position.set(0, 10.2, -25.85);
  g.add(screenFrame);

  // 무대 뒤 벽
  const backWall = new T.Mesh(new T.PlaneGeometry(80, 34), new T.MeshStandardMaterial({ color: 0x070b11, roughness: 1 }));
  backWall.position.set(0, 17, -27);
  g.add(backWall);

  // 트러스
  const trussMat = new T.MeshStandardMaterial({ color: 0x1a222d, roughness: 0.5, metalness: 0.7 });
  const truss = new T.Mesh(new T.BoxGeometry(29, 0.4, 0.4), trussMat);
  truss.position.set(0, 20, -13.5);
  g.add(truss);
  const truss2 = new T.Mesh(new T.BoxGeometry(29, 0.4, 0.4), trussMat);
  truss2.position.set(0, 20, -20.5);
  g.add(truss2);

  // 무대 빔 (스포트라이트 콘)
  const beamGeo = new T.ConeGeometry(3.1, 30, 32, 1, true);
  const beamVert = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  const beamFrag = 'uniform vec3 uColor; uniform float uOpacity; varying vec2 vUv; void main(){ float fade = pow(vUv.y, 1.6); gl_FragColor = vec4(uColor, fade * uOpacity); }';
  const fixtureMat = new T.MeshStandardMaterial({ color: 0x39424f, roughness: 0.4, metalness: 0.7 });
  for (let i = 0; i < 5; i++) {
    const bg = new T.Group();
    bg.position.set(-12 + i * 6, 19.8, -13.5);
    const mat = new T.ShaderMaterial({
      uniforms: { uColor: { value: new T.Color(state.hex) }, uOpacity: { value: 0.15 } },
      vertexShader: beamVert,
      fragmentShader: beamFrag,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      side: T.DoubleSide
    });
    const cone = new T.Mesh(beamGeo, mat);
    cone.position.y = -15;
    cone.renderOrder = 6;
    bg.add(cone);
    const fix = new T.Mesh(new T.BoxGeometry(0.55, 0.5, 0.55), fixtureMat);
    bg.add(fix);
    const lensMat = new T.MeshBasicMaterial({ color: 0x22c8ff, toneMapped: false });
    const lens = new T.Mesh(new T.SphereGeometry(0.2, 12, 10), lensMat);
    lens.position.y = -0.27;
    bg.add(lens);
    g.add(bg);
    beamGroups.push(bg);
    beamMats.push(mat);
    beamLensMats.push(lensMat);
  }

  // ---- 객석 좌석 배치 ----
  const list = [];
  const floorRows = 14, floorCols = 25;
  for (let r = 0; r < floorRows; r++) {
    const z = -8.2 + r * 1.26;
    for (let c = 0; c < floorCols; c++) {
      const x = (c - 12) * 1.02;
      if (Math.abs(x) < 1.95) continue;               // 런웨이 자리
      if (Math.hypot(x, z - 5.1) < 3.95) continue;    // 원형 무대 자리
      list.push({ x, y: 0, z });
    }
  }
  const rings = 10, standCols = 48;
  for (let k = 0; k < rings; k++) {
    const radius = 17.0 + k * 1.55;
    const y = 1.1 + k * 0.82;
    for (let c = 0; c < standCols; c++) {
      const a = (-72 + (c / (standCols - 1)) * 144) * Math.PI / 180;
      const x = radius * Math.sin(a);
      const z = -3.5 + radius * Math.cos(a);
      list.push({ x, y, z });
    }
  }

  const n = list.length;
  // 매트릭스 좌표: x는 기본 무대 정면 카메라에 비친 화면 기준, y는 무대 앞뒤 깊이 기준
  const pcam = new T.PerspectiveCamera(42, 690 / 520, 0.1, 400);
  pcam.position.set(0, 46, 52);
  pcam.lookAt(0, 0, -5);
  pcam.updateMatrixWorld(true);
  const proj = list.map((p) => {
    const v3 = new T.Vector3(p.x, p.y + 0.72, p.z).project(pcam);
    return { nx: v3.x, ny: v3.y };
  });
  const xs = proj.map((p) => p.nx).sort((a, b) => a - b);
  const ys = proj.map((p) => p.ny).sort((a, b) => a - b);
  const lo = Math.floor(n * 0.03), hi = Math.floor(n * 0.97);
  const nxMin = xs[lo], nxMax = xs[hi], nyMin = ys[lo], nyMax = ys[hi];

  for (let i = 0; i < n; i++) {
    const p = list[i];
    const us = clamp((proj[i].nx - nxMin) / (nxMax - nxMin) * 2 - 1, -1, 1);
    const vs = clamp((nyMax - proj[i].ny) / (nyMax - nyMin), 0, 1);
    seatMeta.push({
      x: p.x, y: p.y, z: p.z, us, vs,
      phaseLR: clamp((p.x + 27) / 54, 0, 1),
      phaseRL: 1 - clamp((p.x + 27) / 54, 0, 1),
      phaseCO: clamp(Math.hypot(p.x, p.z + 8) / 34, 0, 1),
      rand: Math.random(),
      col: Math.min(TEXT_GRID.cols - 1, Math.max(0, Math.floor((us * 0.5 + 0.5) * TEXT_GRID.cols))),
      row: Math.min(TEXT_GRID.rows - 1, Math.max(0, Math.floor(vs * TEXT_GRID.rows)))
    });
  }

  // 인스턴스 응원봉: 손잡이 + 헤드 크리스탈
  const dummyObj = new T.Object3D();
  const handleGeo = new T.CylinderGeometry(0.05, 0.07, 0.62, 6);
  const handleMat = new T.MeshStandardMaterial({ color: 0x26303c, roughness: 0.6, metalness: 0.4 });
  const handleMesh = new T.InstancedMesh(handleGeo, handleMat, n);
  const headGeo = new T.OctahedronGeometry(0.16, 0);
  const headMat = new T.MeshBasicMaterial({ toneMapped: false });
  headMesh = new T.InstancedMesh(headGeo, headMat, n);
  const c0 = new T.Color(0x000000);
  for (let i = 0; i < n; i++) {
    const p = seatMeta[i];
    dummyObj.position.set(p.x, p.y + 0.31, p.z);
    dummyObj.rotation.set(0, p.rand * 6.28, 0);
    dummyObj.scale.set(1, 1, 1);
    dummyObj.updateMatrix();
    handleMesh.setMatrixAt(i, dummyObj.matrix);
    dummyObj.position.set(p.x, p.y + 0.72, p.z);
    dummyObj.rotation.set(p.rand * 1.2, p.rand * 6.28, p.rand * 0.9);
    dummyObj.updateMatrix();
    headMesh.setMatrixAt(i, dummyObj.matrix);
    headMesh.setColorAt(i, c0);
  }
  handleMesh.instanceMatrix.needsUpdate = true;
  headMesh.instanceMatrix.needsUpdate = true;
  if (headMesh.instanceColor) headMesh.instanceColor.needsUpdate = true;
  g.add(handleMesh);
  g.add(headMesh);

  // 글로우 헤일로 (Points)
  const posArr = new Float32Array(n * 3);
  haloArr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const p = seatMeta[i];
    posArr[i * 3] = p.x;
    posArr[i * 3 + 1] = p.y + 0.72;
    posArr[i * 3 + 2] = p.z;
  }
  haloGeo = new T.BufferGeometry();
  haloGeo.setAttribute('position', new T.BufferAttribute(posArr, 3));
  haloGeo.setAttribute('color', new T.BufferAttribute(haloArr, 3));
  const haloMat = new T.PointsMaterial({
    size: 1.7,
    map: glowTex,
    vertexColors: true,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
    toneMapped: false
  });
  const halo = new T.Points(haloGeo, haloMat);
  halo.renderOrder = 5;
  g.add(halo);

  return g;
}

/* ---------- 단일 응원봉 장면 ---------- */
function makeStarShape(outer, inner, points) {
  const s = new T.Shape();
  const total = points * 2;
  for (let i = 0; i < total; i++) {
    const r = (i % 2 === 0) ? outer : inner;
    const a = (i / total) * Math.PI * 2 + Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  }
  s.closePath();
  return s;
}

function makeHeartShape(s) {
  const sh = new T.Shape();
  sh.moveTo(0, -0.62 * s);
  sh.bezierCurveTo(-0.15 * s, -0.45 * s, -0.9 * s, -0.05 * s, -0.9 * s, 0.38 * s);
  sh.bezierCurveTo(-0.9 * s, 0.78 * s, -0.42 * s, 0.86 * s, 0, 0.5 * s);
  sh.bezierCurveTo(0.42 * s, 0.86 * s, 0.9 * s, 0.78 * s, 0.9 * s, 0.38 * s);
  sh.bezierCurveTo(0.9 * s, -0.05 * s, 0.15 * s, -0.45 * s, 0, -0.62 * s);
  return sh;
}

function buildSingle(glowTex) {
  const g = new T.Group();

  const matBody = new T.MeshStandardMaterial({ color: 0xe9eef5, roughness: 0.3, metalness: 0.5 });
  const matGrip = new T.MeshStandardMaterial({ color: 0x1b212a, roughness: 0.82, metalness: 0.08 });
  const matDark = new T.MeshStandardMaterial({ color: 0x252d38, roughness: 0.45, metalness: 0.55 });
  const matMetal = new T.MeshStandardMaterial({ color: 0xd9e2ec, roughness: 0.18, metalness: 0.95 });
  const matNavy = new T.MeshStandardMaterial({ color: 0x17688f, roughness: 0.4, metalness: 0.35 });

  // 받침 디스크
  const disc = new T.Mesh(new T.CylinderGeometry(2.4, 2.5, 0.1, 72), new T.MeshStandardMaterial({ color: 0x111821, roughness: 0.85, metalness: 0.2 }));
  disc.position.y = -3.08;
  g.add(disc);
  const discRing = new T.Mesh(new T.TorusGeometry(2.12, 0.014, 8, 120), new T.MeshBasicMaterial({ color: 0x2a4257 }));
  discRing.rotation.x = Math.PI / 2;
  discRing.position.y = -3.02;
  g.add(discRing);

  const rig = new T.Group();
  g.add(rig);
  penRig = rig;

  // 손잡이: 아래로 살짝 넓어지는 플레어드 테이퍼
  const prof = [
    [0.00, -2.72], [0.60, -2.72], [0.595, -2.52], [0.560, -2.18], [0.520, -1.80],
    [0.482, -1.36], [0.458, -0.92], [0.448, -0.48], [0.462, -0.22], [0.525, -0.07]
  ].map((p) => new T.Vector2(p[0], p[1]));
  const handle = new T.Mesh(new T.LatheGeometry(prof, 64), matBody);
  rig.add(handle);

  // 하단 플레어 캡 · 스트랩 고리
  const cap = new T.Mesh(new T.CylinderGeometry(0.625, 0.615, 0.075, 56), matDark);
  cap.position.y = -2.74;
  rig.add(cap);
  const lug = new T.Mesh(new T.BoxGeometry(0.16, 0.16, 0.14), matMetal);
  lug.position.set(0, -2.80, 0);
  rig.add(lug);
  const strap = new T.Mesh(new T.TorusGeometry(0.18, 0.036, 12, 40), matMetal);
  strap.position.set(0, -2.98, 0);
  rig.add(strap);

  // 러버 그립 + 그립 홈
  const gripProf = [
    [0.612, -2.70], [0.606, -2.50], [0.572, -2.18], [0.532, -1.80], [0.502, -1.48]
  ].map((p) => new T.Vector2(p[0], p[1]));
  const grip = new T.Mesh(new T.LatheGeometry(gripProf, 64), matGrip);
  rig.add(grip);
  [-2.42, -2.22, -2.02, -1.82].forEach((yy) => {
    const rr = 0.612 - ((yy + 2.70) / 1.22) * 0.105;
    const rib = new T.Mesh(new T.TorusGeometry(rr + 0.004, 0.011, 6, 64), matDark);
    rib.rotation.x = Math.PI / 2;
    rib.position.y = yy;
    rig.add(rib);
  });

  // 사각 버튼 패널
  const panel = new T.Mesh(new T.BoxGeometry(0.34, 0.74, 0.13), matDark);
  panel.position.set(0, -1.02, 0.43);
  rig.add(panel);
  const btn1 = new T.Mesh(new T.CylinderGeometry(0.058, 0.058, 0.035, 20), matMetal);
  btn1.rotation.x = Math.PI / 2;
  btn1.position.set(0, -0.86, 0.51);
  rig.add(btn1);
  const btn2 = new T.Mesh(new T.CylinderGeometry(0.058, 0.058, 0.035, 20), matMetal);
  btn2.rotation.x = Math.PI / 2;
  btn2.position.set(0, -1.14, 0.51);
  rig.add(btn2);
  indicatorMat = new T.MeshBasicMaterial({ color: 0x22c8ff, toneMapped: false });
  const led = new T.Mesh(new T.BoxGeometry(0.14, 0.05, 0.02), indicatorMat);
  led.position.set(0, -0.70, 0.50);
  rig.add(led);

  // 크라운형 금속 칼라(넥)
  const collar = new T.Mesh(new T.CylinderGeometry(0.56, 0.50, 0.34, 48), matMetal);
  collar.position.y = 0.10;
  rig.add(collar);
  const crownRing = new T.Mesh(new T.TorusGeometry(0.57, 0.045, 10, 48), matMetal);
  crownRing.rotation.x = Math.PI / 2;
  crownRing.position.y = 0.26;
  rig.add(crownRing);
  const teeth = 12;
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2;
    const tooth = new T.Mesh(new T.BoxGeometry(0.1, 0.19, 0.075), matMetal);
    tooth.position.set(Math.sin(a) * 0.57, 0.36, Math.cos(a) * 0.57);
    tooth.rotation.y = a;
    rig.add(tooth);
  }
  const topPlate = new T.Mesh(new T.CylinderGeometry(0.58, 0.58, 0.06, 48), matDark);
  topPlate.position.y = 0.47;
  rig.add(topPlate);
  const band = new T.Mesh(new T.TorusGeometry(0.565, 0.022, 8, 48), matNavy);
  band.rotation.x = Math.PI / 2;
  band.position.y = 0.04;
  rig.add(band);

  // 연결 암 (칼라 → 링 베젤)
  const headY = 2.02;
  [-1, 1].forEach((sx) => {
    const arm = new T.Mesh(new T.CylinderGeometry(0.045, 0.055, 0.7, 12), matMetal);
    arm.position.set(sx * 0.5, 0.80, 0);
    arm.rotation.z = sx * -0.1;
    rig.add(arm);
  });

  // 외부 투명 링 베젤
  bezelMat = new T.MeshPhysicalMaterial({
    color: 0xd8f3ff,
    roughness: 0.05,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.03,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    emissive: new T.Color(state.hex),
    emissiveIntensity: 0.35
  });
  const bezel = new T.Mesh(new T.TorusGeometry(1.16, 0.085, 20, 80), bezelMat);
  bezel.position.y = headY;
  bezel.renderOrder = 4;
  rig.add(bezel);
  const bezelRim = new T.Mesh(new T.TorusGeometry(1.265, 0.022, 8, 80), matMetal);
  bezelRim.position.y = headY;
  rig.add(bezelRim);
  const bezelIn = new T.Mesh(new T.TorusGeometry(1.045, 0.018, 8, 80), matMetal);
  bezelIn.position.y = headY;
  rig.add(bezelIn);

  // 헤드 크리스탈 4종
  headSpin = new T.Group();
  headSpin.position.y = headY;
  rig.add(headSpin);

  const crystalMat = new T.MeshPhysicalMaterial({
    color: 0xd9f5ff,
    roughness: 0.06,
    metalness: 0.02,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
    flatShading: true,
    transparent: true,
    opacity: 0.95,
    emissive: new T.Color(state.hex),
    emissiveIntensity: 1.1
  });
  const edgeMatL = new T.LineBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.85,
    blending: T.AdditiveBlending,
    toneMapped: false,
    depthWrite: false
  });
  headMats = { crystalMat, edgeMatL };

  Object.keys(headGroups).forEach((k) => { delete headGroups[k]; });

  function addShape(id, mesh, edgeThreshold) {
    const grp = new T.Group();
    mesh.material = crystalMat;
    mesh.add(new T.LineSegments(new T.EdgesGeometry(mesh.geometry, edgeThreshold), edgeMatL));
    grp.add(mesh);
    headGroups[id] = grp;
    headSpin.add(grp);
    return grp;
  }

  // 다이아
  const dia = new T.Mesh(new T.OctahedronGeometry(0.66, 0));
  dia.scale.set(0.92, 1.32, 0.92);
  addShape('diamond', dia, 10);

  // 별
  const starGeo = new T.ExtrudeGeometry(makeStarShape(0.9, 0.4, 5), {
    depth: 0.24, bevelEnabled: true, bevelThickness: 0.045, bevelSize: 0.045, bevelSegments: 2, curveSegments: 1
  });
  starGeo.translate(0, 0, -0.12);
  addShape('star', new T.Mesh(starGeo), 25);

  // 오브 링
  const ringGrp = new T.Group();
  const ringMesh = new T.Mesh(new T.TorusGeometry(0.68, 0.165, 8, 36), crystalMat);
  ringMesh.add(new T.LineSegments(new T.EdgesGeometry(ringMesh.geometry, 20), edgeMatL));
  ringGrp.add(ringMesh);
  const orbMesh = new T.Mesh(new T.IcosahedronGeometry(0.36, 1), crystalMat);
  orbMesh.add(new T.LineSegments(new T.EdgesGeometry(orbMesh.geometry, 1), edgeMatL));
  ringGrp.add(orbMesh);
  headGroups.ring = ringGrp;
  headSpin.add(ringGrp);

  // 하트
  const heartGeo = new T.ExtrudeGeometry(makeHeartShape(1), {
    depth: 0.26, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 2, curveSegments: 12
  });
  heartGeo.center();
  addShape('heart', new T.Mesh(heartGeo), 25);

  // 글로우 스프라이트 · 내부 라이트
  glowMat = new T.SpriteMaterial({
    map: glowTex, color: 0x22c8ff, blending: T.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.85
  });
  glowSprite = new T.Sprite(glowMat);
  glowSprite.position.y = headY;
  glowSprite.scale.set(4.8, 4.8, 1);
  glowSprite.renderOrder = 2;
  rig.add(glowSprite);
  innerLight = new T.PointLight(0x22c8ff, 14, 12, 2);
  innerLight.position.y = headY;
  rig.add(innerLight);

  return g;
}

function applyHeadVisibility() {
  Object.keys(headGroups).forEach((id) => {
    headGroups[id].visible = (id === state.head);
  });
}

/* ---------- 초기화 · 카메라 ---------- */
function init3D() {
  vpEl = $('viewport');
  const canvas = $('gl');

  renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.outputColorSpace = T.SRGBColorSpace;

  scene = new T.Scene();
  scene.background = new T.Color(0x05080d);
  scene.fog = new T.FogExp2(0x05080d, 0.0075);

  camera = new T.PerspectiveCamera(42, 1, 0.1, 400);

  controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.minDistance = 2;
  controls.maxDistance = 120;
  controls.minPolarAngle = 0.03;
  controls.maxPolarAngle = Math.PI * 0.495;
  controls.addEventListener('start', () => { camTween = null; });

  scene.add(new T.HemisphereLight(0xa9c7e4, 0x0a0e13, 0.6));
  const key = new T.DirectionalLight(0xffffff, 1.1);
  key.position.set(10, 22, 18);
  scene.add(key);
  const rim = new T.DirectionalLight(0x4d8fd6, 0.7);
  rim.position.set(-14, 10, -18);
  scene.add(rim);

  tmpColor = new T.Color();
  tmpColor2 = new T.Color();
  baseCol = new T.Color(state.hex);
  whiteCol = new T.Color(0xffffff);
  heartCol = new T.Color('#FF4B96');
  starCol = new T.Color('#FFD25E');

  const glowTex = makeGlowTexture();

  arenaGroup = buildArena(glowTex);
  scene.add(arenaGroup);

  singleGroup = buildSingle(glowTex);
  scene.add(singleGroup);

  applyHeadVisibility();

  const ro = new ResizeObserver(resize3D);
  ro.observe(vpEl);
  resize3D();

  threeReady = true;
  lastNow = performance.now();
  setCam(state.cam, true);
  requestAnimationFrame(animate);
}

function resize3D() {
  if (!renderer || !vpEl) return;
  const w = vpEl.clientWidth, h = vpEl.clientHeight;
  if (!w || !h) return;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

function setCam(preset, instant = false) {
  const p = CAM_PRESETS[preset];
  if (!p) return;
  state.cam = preset;
  state.view = p.view;
  const isSingle = p.view === 'single';

  if (threeReady) {
    singleGroup.visible = isSingle;
    arenaGroup.visible = !isSingle;
    controls.maxPolarAngle = p.maxPolar;
    if (instant) {
      camera.position.set(p.pos[0], p.pos[1], p.pos[2]);
      controls.target.set(p.target[0], p.target[1], p.target[2]);
      controls.update();
      camTween = null;
    } else {
      camTween = {
        p0: camera.position.clone(),
        p1: new T.Vector3(p.pos[0], p.pos[1], p.pos[2]),
        t0: controls.target.clone(),
        t1: new T.Vector3(p.target[0], p.target[1], p.target[2]),
        start: performance.now(),
        dur: 750
      };
    }
  }

  $$('.cam-btn').forEach((b) => b.classList.toggle('active', b.dataset.cam === preset));
  $('vpLabel').textContent = p.label;
  if (isSingle) $('seatCount').textContent = '단일 응원봉 · 헤드 모양 4종 · 외부 투명 링 베젤';
  else if (seatMeta.length) $('seatCount').textContent = `객석 ${seatMeta.length}석 · 무대 빔 5기 · LED 백스크린`;
}

/* ---------- 패턴 함수 ---------- */
function evalPattern(t, phase) {
  const beat = state.bpm / 60;
  switch (state.pattern) {
    case 'static':
      return { intensity: 1, hueShift: null };
    case 'breath': {
      const w = 0.5 - 0.5 * Math.cos(Math.PI * beat * t);
      return { intensity: 0.15 + 0.85 * w, hueShift: null };
    }
    case 'strobe': {
      const p = (t * beat * 4) % 1;
      return { intensity: p < 0.32 ? 1 : 0.02, hueShift: null };
    }
    case 'wave': {
      const p = t * beat * 0.5 - phase;
      const w = 0.5 + 0.5 * Math.sin(p * Math.PI * 2);
      return { intensity: 0.07 + 0.93 * Math.pow(w, 2.2), hueShift: null };
    }
    case 'rainbow':
      return { intensity: 1, hueShift: (((t * beat * 0.15 + phase * 0.6) % 1) + 1) % 1 };
    case 'heartbeat': {
      const p = (t * beat) % 1;
      const g1 = Math.exp(-Math.pow((p - 0.08) / 0.055, 2));
      const g2 = 0.65 * Math.exp(-Math.pow((p - 0.30) / 0.06, 2));
      return { intensity: Math.min(1, 0.07 + g1 + g2), hueShift: null };
    }
  }
  return { intensity: 1, hueShift: null };
}

/* ---------- 글자 매트릭스 ---------- */
function buildTextGrid(t) {
  if (!textCanvas) {
    textCanvas = document.createElement('canvas');
    textCanvas.width = TEXT_GRID.cols * TEXT_GRID.cell;
    textCanvas.height = TEXT_GRID.rows * TEXT_GRID.cell;
    textCtx = textCanvas.getContext('2d', { willReadFrequently: true });
  }
  const W = textCanvas.width, H = textCanvas.height;
  textCtx.fillStyle = '#000';
  textCtx.fillRect(0, 0, W, H);
  const text = (state.matrixText || '').trim() || 'r-906';
  textCtx.font = 'bold 124px Arial, Helvetica, sans-serif';
  textCtx.textAlign = 'left';
  textCtx.textBaseline = 'middle';
  textCtx.lineJoin = 'round';
  textCtx.lineWidth = 4;
  const tw = textCtx.measureText(text).width;
  const speed = 60 * (state.bpm / 110);
  const span = tw + W;
  const off = (t * speed) % span;
  textCtx.fillStyle = '#fff';
  textCtx.strokeStyle = '#fff';
  textCtx.strokeText(text, W - off, 88);
  textCtx.fillText(text, W - off, 88);
  const data = textCtx.getImageData(0, 0, W, H).data;
  const grid = new Uint8Array(TEXT_GRID.cols * TEXT_GRID.rows);
  const cell = TEXT_GRID.cell;
  for (let r = 0; r < TEXT_GRID.rows; r++) {
    for (let c = 0; c < TEXT_GRID.cols; c++) {
      const px = (r * cell + 8) * W + (c * cell + 8);
      grid[r * TEXT_GRID.cols + c] = data[px * 4];
    }
  }
  return grid;
}

/* ---------- 무대 백스크린 ---------- */
function drawStageScreen(t, force) {
  if (!screenCtx) return;
  if (!force && t - screenLast < 0.08) return;
  screenLast = t;
  const w = screenCanvas.width, h = screenCanvas.height;
  const ctx = screenCtx;
  const beat = state.bpm / 60;
  const r = state.r, g = state.g, b = state.b;

  ctx.save();
  ctx.fillStyle = '#04070c';
  ctx.fillRect(0, 0, w, h);

  const glow = ctx.createRadialGradient(w / 2, h * 0.46, 20, w / 2, h * 0.46, w * 0.55);
  glow.addColorStop(0, `rgba(${r},${g},${b},0.24)`);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  const dim = state.power ? (0.45 + 0.55 * state.dimmer / 100) : 0.12;
  ctx.globalAlpha = dim;

  ctx.font = 'bold 24px Arial, sans-serif';
  ctx.fillStyle = '#7fb7d6';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('LIVE', 28, 22);
  ctx.textAlign = 'right';
  ctx.fillText(state.auto ? CUES[state.autoCue].label : 'STAGE', w - 28, 22);

  const title = (state.artist && state.artist.trim()) ? state.artist.trim().slice(0, 18) : 'r-906';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let fs = 156;
  ctx.font = `900 ${fs}px Arial, Helvetica, sans-serif`;
  const tw = ctx.measureText(title).width;
  if (tw > w - 120) {
    fs = Math.floor(fs * (w - 120) / tw);
    ctx.font = `900 ${fs}px Arial, Helvetica, sans-serif`;
  }
  const grad = ctx.createLinearGradient(0, h * 0.24, 0, h * 0.74);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(1, `rgb(${r},${g},${b})`);
  ctx.fillStyle = grad;
  ctx.shadowColor = `rgb(${r},${g},${b})`;
  ctx.shadowBlur = 34;
  ctx.fillText(title, w / 2, h * 0.46);
  ctx.shadowBlur = 0;

  const bars = 28;
  const gap = (w - 120) / bars;
  ctx.fillStyle = `rgb(${r},${g},${b})`;
  for (let i = 0; i < bars; i++) {
    const a = 0.5 + 0.5 * Math.sin(t * beat * Math.PI + i * 0.9) * Math.sin(t * 1.7 + i * 0.37);
    const bh = 8 + 38 * Math.abs(a) * (state.power ? 1 : 0.1);
    ctx.globalAlpha = dim * 0.85;
    ctx.fillRect(60 + i * gap, h - 24 - bh, 8, bh);
  }

  const sy = (t * 90) % h;
  ctx.globalAlpha = 0.08;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, sy, w, 2);
  ctx.restore();

  screenTex.needsUpdate = true;
}

/* ---------- 프레임 갱신 ---------- */
function updateSingle(t) {
  const beat = state.bpm / 60;
  baseCol.set(state.hex);

  let res = { intensity: 0, hueShift: null };
  if (state.power) res = evalPattern(t, 0);
  const eff = state.power ? clamp(res.intensity, 0, 1) * (state.dimmer / 100) : 0;

  if (state.power && res.hueShift != null) tmpColor.setHSL(res.hueShift, 1, 0.55, T.SRGBColorSpace);
  else tmpColor.copy(baseCol);

  const cm = headMats.crystalMat;
  cm.emissive.copy(tmpColor);
  cm.emissiveIntensity = 0.12 + 1.9 * eff;
  tmpColor2.copy(tmpColor).lerp(whiteCol, 0.55);
  cm.color.copy(tmpColor2);
  headMats.edgeMatL.opacity = 0.15 + 0.8 * eff;

  bezelMat.emissive.copy(tmpColor);
  bezelMat.emissiveIntensity = 0.12 + 0.7 * eff;
  bezelMat.opacity = 0.28 + 0.14 * eff;

  glowMat.color.copy(tmpColor);
  glowMat.opacity = 0.05 + 0.9 * eff;
  const gs = 2.6 + 3.0 * eff;
  glowSprite.scale.set(gs, gs, 1);

  innerLight.color.copy(tmpColor);
  innerLight.intensity = 18 * eff;
  indicatorMat.color.copy(tmpColor).multiplyScalar(0.25 + 1.6 * eff);

  headSpin.rotation.y = t * 1.05;
  headSpin.rotation.z = Math.sin(t * 0.7) * 0.1;
  const hs = 1 + 0.05 * Math.sin(t * beat * Math.PI * 2);
  headSpin.scale.set(hs, hs, hs);

  if (state.motion && state.power) {
    penRig.rotation.z = Math.sin(t * beat * Math.PI) * 0.2;
    penRig.rotation.x = Math.sin(t * beat * Math.PI * 0.5) * 0.05;
    penRig.position.x = Math.sin(t * beat * Math.PI) * 0.12;
  } else {
    penRig.rotation.set(0, 0, 0);
    penRig.position.x = 0;
  }
}

function updateArena(t) {
  const beat = state.bpm / 60;
  baseCol.set(state.hex);
  const loc = state.power ? state.dimmer / 100 : 0;
  const m = state.matrix;
  let grid = null;
  if (state.power && m === 'text') grid = buildTextGrid(t);

  const n = seatMeta.length;
  for (let i = 0; i < n; i++) {
    const s = seatMeta[i];
    let on = 0;
    let col = baseCol;

    if (m === 'off') {
      const phase = state.waveDir === 'lr' ? s.phaseLR : state.waveDir === 'rl' ? s.phaseRL : s.phaseCO;
      const res = evalPattern(t, phase);
      on = res.intensity;
      if (state.pattern === 'rainbow') col = tmpColor2.setHSL(res.hueShift, 1, 0.55, T.SRGBColorSpace);
      if (state.pattern === 'wave') on *= 0.88 + 0.12 * Math.sin(t * 2.6 + s.rand * 20);
    } else if (m === 'heart') {
      const pulse = 1 + 0.055 * Math.sin(t * beat * Math.PI);
      const X = (s.us * 1.8) / pulse;
      const Y = (((0.5 - s.vs) * 2.75) + 0.08) / pulse;
      const q = X * X + Y * Y - 1;
      const f = q * q * q - X * X * Y * Y * Y;
      on = f < 0 ? 0.72 + 0.28 * (0.5 + 0.5 * Math.sin(t * beat * Math.PI)) : 0;
      col = heartCol;
    } else if (m === 'star') {
      const pulse = 1 + 0.05 * Math.sin(t * beat * Math.PI);
      const X = s.us * 1.65;
      const Y = (0.5 - s.vs) * 2.5;
      const r = Math.hypot(X, Y);
      const ang = Math.atan2(X, Y) - t * 0.35;
      const k = 5;
      const seg = 2 * Math.PI / k;
      const a = ((ang % seg) + seg) % seg;
      const edge = Math.cos(Math.PI / k) / Math.cos(a - Math.PI / k);
      const inside = r < edge * 0.94 * pulse;
      on = inside ? 0.78 + 0.22 * (0.5 + 0.5 * Math.sin(t * beat * Math.PI * 2 + s.rand * 6.28)) : 0;
      col = starCol;
    } else if (m === 'waves') {
      const X = s.us * 1.1;
      const Y = (0.5 - s.vs) * 2.0;
      const sw = 0.5 + 0.5 * Math.sin((X * 1.8 + Y * 2.4 - t * beat * 1.3) * Math.PI);
      on = 0.12 + 0.88 * Math.pow(sw, 2.0);
      col = baseCol;
    } else if (m === 'ripple') {
      const X = s.us * 1.1;
      const Y = (0.5 - s.vs) * 2.0;
      const d = Math.hypot(X, Y);
      const sw = 0.5 + 0.5 * Math.sin(d * 7.0 - t * beat * 2.0 * Math.PI);
      on = 0.07 + 0.93 * Math.pow(sw, 2.4);
      col = baseCol;
    } else if (m === 'rainbow') {
      const hue = (((s.us + 1) * 0.24 + s.vs * 0.3 + t * 0.07) % 1 + 1) % 1;
      col = tmpColor2.setHSL(hue, 1, 0.56, T.SRGBColorSpace);
      on = 0.88 + 0.12 * Math.sin(t * beat * Math.PI * 2 + s.us * 3);
    } else if (m === 'check') {
      const cell = s.col + s.row;
      const flip = Math.floor(t * beat * 2) % 2;
      on = (cell + flip) % 2 === 0 ? 1 : 0;
      col = baseCol;
    } else if (m === 'text' && grid) {
      const gv = grid[s.row * TEXT_GRID.cols + s.col];
      on = gv > 110 ? 1 : 0;
      col = baseCol;
    }

    const eff = state.power ? clamp(on, 0, 1) * loc : 0;
    if (eff > 0.002) tmpColor.copy(col).multiplyScalar(0.1 + 1.55 * eff);
    else tmpColor.setRGB(0.006, 0.007, 0.009);
    headMesh.setColorAt(i, tmpColor);
    haloArr[i * 3] = col.r * eff * 0.95;
    haloArr[i * 3 + 1] = col.g * eff * 0.95;
    haloArr[i * 3 + 2] = col.b * eff * 0.95;
  }
  headMesh.instanceColor.needsUpdate = true;
  haloGeo.attributes.color.needsUpdate = true;

  // 무대 엣지 조명
  let pulse = 0.75 + 0.25 * Math.sin(t * beat * Math.PI);
  if (state.pattern === 'strobe') pulse = ((t * beat * 4) % 1) < 0.32 ? 1 : 0.12;
  else if (state.pattern === 'heartbeat') {
    const p = (t * beat) % 1;
    pulse = Math.min(1, Math.exp(-Math.pow((p - 0.08) / 0.055, 2)) + 0.65 * Math.exp(-Math.pow((p - 0.30) / 0.06, 2)));
  }
  const edgeEff = state.power ? (state.dimmer / 100) * pulse : 0;
  const stageCol = m === 'heart' ? heartCol : m === 'star' ? starCol : baseCol;
  edgeMat.color.copy(stageCol).multiplyScalar(0.18 + 1.0 * edgeEff);

  // 무대 빔
  for (let i = 0; i < beamGroups.length; i++) {
    const bg = beamGroups[i];
    const ph = i * 1.37;
    const sweep = state.pattern === 'strobe' ? 2.4 : state.pattern === 'wave' ? 1.0 : 0.55;
    const tiltZ = Math.sin(t * sweep * Math.PI * 0.5 + ph) * 0.42;
    const tiltX = -0.42 + Math.sin(t * 0.33 + ph * 0.8) * 0.2;
    bg.rotation.set(tiltX, 0, tiltZ);
    let bcol = stageCol;
    if (state.pattern === 'rainbow') bcol = tmpColor2.setHSL((t * 0.15 + i * 0.2) % 1, 1, 0.55, T.SRGBColorSpace);
    beamMats[i].uniforms.uColor.value.copy(bcol);
    beamMats[i].uniforms.uOpacity.value = 0.15 * edgeEff;
    beamLensMats[i].color.copy(bcol).multiplyScalar(0.2 + 1.3 * edgeEff);
  }

  drawStageScreen(t);
}

function animate(now) {
  requestAnimationFrame(animate);
  if (!threeReady) return;
  const t = now / 1000;
  const dt = Math.min(0.12, Math.max(0, (now - lastNow) / 1000));
  lastNow = now;

  if (state.auto) {
    state.autoBeats += dt * (state.bpm / 60);
    const cue = CUES[state.autoCue];
    if (state.autoBeats >= cue.beats) {
      const over = state.autoBeats - cue.beats;
      applyCue((state.autoCue + 1) % CUES.length);
      state.autoBeats = over;
    }
    if (now - lastUi > 90) {
      lastUi = now;
      updateShowStatus();
    }
  }

  if (state.view === 'single') updateSingle(t);
  else updateArena(t);

  if (camTween) {
    const k = Math.min(1, (now - camTween.start) / camTween.dur);
    const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    camera.position.lerpVectors(camTween.p0, camTween.p1, e);
    controls.target.lerpVectors(camTween.t0, camTween.t1, e);
    if (k >= 1) camTween = null;
  }

  controls.update();
  renderer.render(scene, camera);

  if (!firstFrameDone) {
    firstFrameDone = true;
    $('vpLoading').hidden = true;
  }
}

/* ---------- 시작 ---------- */
buildPresets();
buildPatterns();
buildHeads();
buildMatrix();
buildCues();
bindEvents();
refreshUI();
setTab('console');
loadThree();
