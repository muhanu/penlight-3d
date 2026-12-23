/* =========================================================
   3D 응원봉 제어 시뮬레이터 — app.js
   UI 상태 · 색 계산 · 일본어 문장 · 제어 패킷 · Three.js 장면
   ========================================================= */

const $ = (id) => document.getElementById(id);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

/* ---------- 상수 ---------- */
const PRESETS = [
  { name: '화이트', hex: '#FFFFFF' },
  { name: '블루', hex: '#2F7DF6' },
  { name: '레드', hex: '#FF3B30' },
  { name: '옐로', hex: '#FFD23F' },
  { name: '그린', hex: '#28C76F' },
  { name: '핑크', hex: '#FF5FA2' },
  { name: '퍼플', hex: '#8B5CF6' },
  { name: '오렌지', hex: '#FF8A1F' }
];

const PATTERNS = [
  { id: 'static', ko: '상시 점등', en: 'STATIC', jp: '常時点灯', kana: 'じょうじてんとう' },
  { id: 'breath', ko: '호흡', en: 'BREATH', jp: '呼吸', kana: 'こきゅう' },
  { id: 'strobe', ko: '스트로브', en: 'STROBE', jp: 'ストロボ', kana: '' },
  { id: 'wave', ko: '컬러 웨이브', en: 'WAVE', jp: 'カラーウェーブ', kana: '' },
  { id: 'rainbow', ko: '레인보우', en: 'RAINBOW', jp: 'レインボー', kana: '' },
  { id: 'heartbeat', ko: '심박', en: 'HEARTBEAT', jp: '心拍', kana: 'しんぱく' }
];
const MODE_CODES = { static: 0, breath: 1, strobe: 2, wave: 3, rainbow: 4, heartbeat: 5 };

const CUES = [
  { id: 'intro', label: 'INTRO', hex: '#FFFFFF', pattern: 'breath', bpm: 72, dimmer: 65 },
  { id: 'verse', label: 'VERSE', hex: '#2F7DF6', pattern: 'wave', bpm: 96, dimmer: 80 },
  { id: 'chorus', label: 'CHORUS', hex: '#FF5FA2', pattern: 'strobe', bpm: 128, dimmer: 100 },
  { id: 'encore', label: 'ENCORE', hex: '#FFD23F', pattern: 'rainbow', bpm: 140, dimmer: 95 }
];

const state = {
  power: true,
  hex: '#2F7DF6', r: 47, g: 125, b: 246,
  pattern: 'breath',
  bpm: 120,
  dimmer: 85,
  waveDir: 'lr',
  motion: false,
  view: 'single',
  seq: 1,
  artist: '', song: '', venue: '',
  furigana: true, showKo: true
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

function jpColorName(r, g, b) {
  const { h, s, v } = rgbToHsv(r, g, b);
  if (v >= 92 && s <= 8) return { base: '白', kana: 'しろ', ko: '흰색' };
  if (s <= 10) return { base: 'グレー', kana: '', ko: '회색' };
  if (h < 15 || h >= 345) return { base: '赤', kana: 'あか', ko: '빨강' };
  if (h < 42) return { base: 'オレンジ', kana: '', ko: '오렌지' };
  if (h < 70) return { base: '黄色', kana: 'きいろ', ko: '노랑' };
  if (h < 165) return { base: '緑', kana: 'みどり', ko: '초록' };
  if (h < 200) return { base: '水色', kana: 'みずいろ', ko: '하늘색' };
  if (h < 260) return { base: '青', kana: 'あお', ko: '파랑' };
  if (h < 305) return { base: '紫', kana: 'むらさき', ko: '보라' };
  return { base: 'ピンク', kana: '', ko: '핑크' };
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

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

function buildCues() {
  const wrap = $('cueGrid');
  CUES.forEach((c) => {
    const pat = PATTERNS.find((p) => p.id === c.pattern);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'cue';
    b.dataset.cue = c.id;
    b.title = c.label + ' 큐 적용';
    b.innerHTML = `<b><i style="background:${c.hex}"></i>${c.label}</b><span>${pat.ko} · ${c.bpm} BPM<br>밝기 ${c.dimmer}%</span>`;
    b.addEventListener('click', () => {
      state.power = true;
      state.pattern = c.pattern;
      state.bpm = c.bpm;
      state.dimmer = c.dimmer;
      state.r = parseInt(c.hex.slice(1, 3), 16);
      state.g = parseInt(c.hex.slice(3, 5), 16);
      state.b = parseInt(c.hex.slice(5, 7), 16);
      state.hex = c.hex;
      bumpSeq();
      refreshUI();
    });
    wrap.appendChild(b);
  });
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

  $('bpmRange').addEventListener('input', (e) => { state.bpm = +e.target.value; refreshUI(); });
  $('bpmRange').addEventListener('change', () => bumpSeq());
  $('dimRange').addEventListener('input', (e) => { state.dimmer = +e.target.value; refreshUI(); });
  $('dimRange').addEventListener('change', () => bumpSeq());

  $('waveDir').addEventListener('change', (e) => { state.waveDir = e.target.value; bumpSeq(); refreshUI(); });
  $('powerBtn').addEventListener('click', () => { state.power = !state.power; bumpSeq(); refreshUI(); });
  $('motionChk').addEventListener('change', (e) => { state.motion = e.target.checked; updateJapanese(); });

  $('modeSingle').addEventListener('click', () => setView('single'));
  $('modeAudience').addEventListener('click', () => setView('audience'));
  $('camReset').addEventListener('click', () => resetCamera());

  [['artistInput', 'artist'], ['songInput', 'song'], ['venueInput', 'venue']].forEach(([id, key]) => {
    $(id).addEventListener('input', (e) => {
      state[key] = e.target.value;
      updateJapanese();
    });
  });

  $('furiganaChk').addEventListener('change', (e) => {
    state.furigana = e.target.checked;
    document.body.classList.toggle('hide-furigana', !state.furigana);
  });
  $('koChk').addEventListener('change', (e) => {
    state.showKo = e.target.checked;
    updateJapanese();
  });

  $('copyJp').addEventListener('click', (e) => copyText(buildJp('plain').join('\n'), e.currentTarget));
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
  const sim = tab === 'sim';
  $('tabSim').hidden = !sim;
  $('tabLearn').hidden = sim;
  $$('.tab').forEach((b) => {
    const on = b.dataset.tab === tab;
    b.classList.toggle('active', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  });
}

/* ---------- 패킷 ---------- */
function packetObject() {
  const dmxDim = state.power ? Math.round(state.dimmer / 100 * 255) : 0;
  return {
    protocol: 'penlight-ctrl/1',
    seq: state.seq,
    power: state.power,
    color: { r: state.r, g: state.g, b: state.b, hex: state.hex },
    dimmer: dmxDim,
    mode: state.pattern,
    modeCode: MODE_CODES[state.pattern],
    bpm: state.bpm,
    waveDirection: state.waveDir,
    zone: 'ALL'
  };
}

function packetBytes(o) {
  const bytes = [
    0xAA, 0x55, 0x0C,
    o.power ? 1 : 0,
    o.modeCode,
    o.color.r, o.color.g, o.color.b,
    o.dimmer,
    o.bpm,
    o.seq & 0xFF
  ];
  let xor = 0;
  for (let i = 2; i < bytes.length; i++) xor ^= bytes[i];
  bytes.push(xor);
  return bytes;
}

/* ---------- UI 갱신 ---------- */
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

  // 전원
  const pb = $('powerBtn');
  pb.textContent = state.power ? '전원 ON' : '전원 OFF';
  pb.classList.toggle('on', state.power);
  pb.classList.toggle('off', !state.power);
  $('headPower').textContent = state.power ? 'POWER ON' : 'POWER OFF';
  $('headPower').classList.toggle('off', !state.power);

  // 큐 활성 표시
  $$('.cue').forEach((b) => {
    const c = CUES.find((x) => x.id === b.dataset.cue);
    const on = state.power && state.hex.toUpperCase() === c.hex && state.pattern === c.pattern && state.bpm === c.bpm && state.dimmer === c.dimmer;
    b.classList.toggle('active', on);
  });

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

  updateJapanese();
}

/* ---------- 일본어 문장 ---------- */
function buildJp(mode) {
  const rich = mode === 'rich';
  const R = (base, kana) => (rich && kana) ? `<ruby>${base}<rt>${kana}</rt></ruby>` : base;
  const E = (s) => (rich ? esc(s) : s);

  const artist = state.artist.trim() || 'アーティスト（未定）';
  const song = state.song.trim() || '曲名（未定）';
  const venue = state.venue.trim() || '未定';
  const pat = PATTERNS.find((p) => p.id === state.pattern);
  const col = jpColorName(state.r, state.g, state.b);

  const colHtml = R(col.base, col.kana);
  const patHtml = (pat.kana ? R(pat.jp, pat.kana) : pat.jp) + 'モード';

  const P = [];
  P.push(`「${E(artist)}」の「${E(song)}」のコンサート（${R('会場', 'かいじょう')}：${E(venue)}）で使うペンライトの${R('設定', 'せってい')}です。`);
  P.push(`${R('色', 'いろ')}は${colHtml}（HEX ${state.hex} / RGB ${state.r}, ${state.g}, ${state.b}）、${R('明', 'あか')}るさは${state.dimmer}％、${R('点灯', 'てんとう')}パターンは「${patHtml}」、テンポは${state.bpm}BPMです。`);

  if (state.power) {
    P.push(`${R('現在', 'げんざい')}は${R('電源', 'でんげん')}ONで、${R('会場', 'かいじょう')}の${R('観客席', 'かんきゃくせき')}${R('全体', 'ぜんたい')}が${R('同', 'おな')}じ${R('色', 'いろ')}とタイミングで${R('光', 'ひか')}ります。`);
  } else {
    P.push(`${R('現在', 'げんざい')}は${R('電源', 'でんげん')}OFFで、ペンライトは${R('消灯', 'しょうとう')}しています。`);
  }

  switch (state.pattern) {
    case 'static':
      P.push(`${R('少', 'すこ')}しも${R('変', 'か')}わらず、${R('同', 'おな')}じ${R('明', 'あか')}るさで${R('点灯', 'てんとう')}し${R('続', 'つづ')}けます。`);
      break;
    case 'breath':
      P.push(`ゆっくりと${R('明', 'あか')}るくなったり${R('暗', 'くら')}くなったりします。`);
      break;
    case 'strobe':
      P.push(`${R('速', 'はや')}い${R('点滅', 'てんめつ')}で、リズムに${R('合', 'あ')}わせて${R('光', 'ひか')}ります。`);
      break;
    case 'wave':
      if (state.waveDir === 'lr') {
        P.push(`${R('客席', 'きゃくせき')}は${R('左', 'ひだり')}から${R('右', 'みぎ')}へ、${R('波', 'なみ')}のように${R('順番', 'じゅんばん')}に${R('光', 'ひか')}ります。`);
      } else if (state.waveDir === 'rl') {
        P.push(`${R('客席', 'きゃくせき')}は${R('右', 'みぎ')}から${R('左', 'ひだり')}へ、${R('波', 'なみ')}のように${R('順番', 'じゅんばん')}に${R('光', 'ひか')}ります。`);
      } else {
        P.push(`${R('客席', 'きゃくせき')}は${R('中央', 'ちゅうおう')}から${R('外側', 'そとがわ')}へ、${R('波', 'なみ')}のように${R('順番', 'じゅんばん')}に${R('光', 'ひか')}ります。`);
      }
      break;
    case 'rainbow':
      P.push(`${R('色', 'いろ')}が${R('時間', 'じかん')}とともに${R('虹', 'にじ')}のように${R('変', 'か')}わります。`);
      break;
    case 'heartbeat':
      P.push(`${R('心臓', 'しんぞう')}の${R('鼓動', 'こどう')}のように「ドクン、ドクン」と${R('二回', 'にかい')}ずつ${R('光', 'ひか')}ります。`);
      break;
  }

  P.push(state.motion
    ? `ペンライトはリズムに${R('合', 'あ')}わせて${R('左右', 'さゆう')}に${R('揺', 'ゆ')}れています。`
    : `ペンライトは${R('動', 'うご')}かさずに${R('光', 'ひか')}っています。`);

  return P;
}

function buildKo() {
  const artist = state.artist.trim() || '아티스트(미정)';
  const song = state.song.trim() || '곡 제목(미정)';
  const venue = state.venue.trim() || '미정';
  const pat = PATTERNS.find((p) => p.id === state.pattern);
  const col = jpColorName(state.r, state.g, state.b);

  const P = [];
  P.push(`「${artist}」의 「${song}」 콘서트(공연장: ${venue})에서 사용하는 응원봉 설정입니다.`);
  P.push(`색은 ${col.ko}(HEX ${state.hex} / RGB ${state.r}, ${state.g}, ${state.b}), 밝기는 ${state.dimmer}%, 점등 패턴은 "${pat.ko} 모드", 템포는 ${state.bpm}BPM입니다.`);
  P.push(state.power
    ? '현재 전원 ON이며, 공연장 객석 전체가 같은 색과 타이밍으로 빛납니다.'
    : '현재 전원 OFF이며, 응원봉은 소등 상태입니다.');
  switch (state.pattern) {
    case 'static': P.push('같은 밝기로 계속 점등합니다.'); break;
    case 'breath': P.push('천천히 밝아졌다 어두워지기를 반복합니다.'); break;
    case 'strobe': P.push('빠른 점멸로 리듬에 맞춰 빛납니다.'); break;
    case 'wave':
      P.push(state.waveDir === 'lr' ? '객석이 왼쪽에서 오른쪽으로 물결처럼 차례로 빛납니다.'
        : state.waveDir === 'rl' ? '객석이 오른쪽에서 왼쪽으로 물결처럼 차례로 빛납니다.'
          : '객석이 중앙에서 바깥쪽으로 물결처럼 차례로 빛납니다.');
      break;
    case 'rainbow': P.push('색이 시간에 따라 무지개처럼 변합니다.'); break;
    case 'heartbeat': P.push('심장 박동처럼 "쿵, 쿵" 두 번씩 빛납니다.'); break;
  }
  P.push(state.motion ? '응원봉은 리듬에 맞춰 좌우로 흔들립니다.' : '응원봉은 움직이지 않고 빛납니다.');
  return P;
}

function updateJapanese() {
  $('jpOut').innerHTML = '<p>' + buildJp('rich').join('</p><p>') + '</p>';
  const koEl = $('koOut');
  koEl.innerHTML = buildKo().map((p) => `<p>${esc(p)}</p>`).join('');
  koEl.hidden = !state.showKo;
}

/* =========================================================
   Three.js 3D 장면
   ========================================================= */
let T = null;
let OrbitControls = null;
let threeReady = false;
let renderer = null, scene = null, camera = null, controls = null, vpEl = null;
let singleGroup = null, audienceGroup = null, penRig = null;
let globeMat = null, coreMat = null, glowMat = null, glowSprite = null, innerLight = null, indicatorMat = null;
let seats = [];
let baseCol = null, tmpCol = null;
let firstFrameDone = false;

const CAM = {
  single: { pos: [4.3, 1.9, 10.3], target: [0, -0.2, 0] },
  audience: { pos: [0, 8.8, 15.2], target: [0, -0.5, -1.2] }
};

function showVpError(message) {
  const err = $('vpError');
  if (!err) return;
  $('vpErrMsg').textContent = message;
  err.hidden = false;
  $('vpLoading').hidden = true;
}

/* CDN이 하나 실패해도 다른 CDN으로 이어서 시도한다.
   (jsdelivr +esm / esm.sh는 내부 import까지 다시 써 주므로 importmap 없이도 동작) */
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

let loadingThree = false;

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
    showVpError('Three.js 모듈을 불러오지 못했습니다' + detail + '. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.');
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
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  const grd = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.16, 'rgba(255,255,255,0.86)');
  grd.addColorStop(0.42, 'rgba(255,255,255,0.28)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

function buildSingle(glowTex) {
  const g = new T.Group();

  const matBody = new T.MeshStandardMaterial({ color: 0xe7ecf1, roughness: 0.42, metalness: 0.3 });
  const matDark = new T.MeshStandardMaterial({ color: 0x2a323c, roughness: 0.55, metalness: 0.4 });
  const matMetal = new T.MeshStandardMaterial({ color: 0xb9c4cf, roughness: 0.24, metalness: 0.9 });
  const matNavy = new T.MeshStandardMaterial({ color: 0x17688f, roughness: 0.45, metalness: 0.25 });

  // 바닥 디스크
  const disc = new T.Mesh(new T.CylinderGeometry(2.2, 2.3, 0.09, 72), new T.MeshStandardMaterial({ color: 0x161e27, roughness: 0.86, metalness: 0.15 }));
  disc.position.y = -3.02;
  g.add(disc);
  const discRing = new T.Mesh(new T.TorusGeometry(1.98, 0.013, 8, 120), new T.MeshBasicMaterial({ color: 0x2c4053 }));
  discRing.rotation.x = Math.PI / 2;
  discRing.position.y = -2.965;
  g.add(discRing);

  const rig = new T.Group();
  g.add(rig);

  const radiusAt = (y) => 0.43 + ((-0.1 - y) / 2.5) * 0.07;

  // 손잡이
  const handle = new T.Mesh(new T.CylinderGeometry(0.43, 0.5, 2.5, 56), matBody);
  handle.position.y = -1.35;
  rig.add(handle);

  // 그립 홈
  [-2.2, -2.02, -1.84].forEach((yy) => {
    const groove = new T.Mesh(new T.TorusGeometry(radiusAt(yy) + 0.006, 0.011, 6, 72), matDark);
    groove.rotation.x = Math.PI / 2;
    groove.position.y = yy;
    rig.add(groove);
  });

  // 바닥 캡 · 스트랩 링
  const cap = new T.Mesh(new T.CylinderGeometry(0.505, 0.49, 0.1, 56), matDark);
  cap.position.y = -2.65;
  rig.add(cap);
  const strap = new T.Mesh(new T.TorusGeometry(0.2, 0.042, 12, 48), matMetal);
  strap.position.set(0, -2.83, 0);
  rig.add(strap);

  // 네이비 포인트 밴드
  const band = new T.Mesh(new T.CylinderGeometry(0.447, 0.452, 0.16, 56), matNavy);
  band.position.y = -0.34;
  rig.add(band);

  // 전원 버튼
  const btnRing = new T.Mesh(new T.TorusGeometry(0.155, 0.017, 8, 40), matMetal);
  btnRing.position.set(0, -0.78, 0.447);
  rig.add(btnRing);
  const btn = new T.Mesh(new T.CylinderGeometry(0.13, 0.13, 0.075, 32), matDark);
  btn.rotation.x = Math.PI / 2;
  btn.position.set(0, -0.78, 0.455);
  rig.add(btn);

  // 상태 표시 LED
  indicatorMat = new T.MeshBasicMaterial({ color: 0x2f7df6, toneMapped: false });
  const led = new T.Mesh(new T.SphereGeometry(0.034, 12, 10), indicatorMat);
  led.position.set(0, -1.06, 0.463);
  rig.add(led);

  // 넥 · 칼라
  const neck = new T.Mesh(new T.CylinderGeometry(0.5, 0.43, 0.34, 56), matDark);
  neck.position.y = 0.07;
  rig.add(neck);
  const collar = new T.Mesh(new T.TorusGeometry(0.545, 0.055, 12, 72), matMetal);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.265;
  rig.add(collar);

  // 반투명 아크릴 글로브
  globeMat = new T.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.06,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    emissive: new T.Color(state.hex),
    emissiveIntensity: 0.8
  });
  const globe = new T.Mesh(new T.CapsuleGeometry(0.78, 0.9, 16, 56), globeMat);
  globe.position.y = 1.52;
  globe.renderOrder = 2;
  rig.add(globe);

  // 내부 LED 코어
  coreMat = new T.MeshBasicMaterial({ color: 0x2f7df6, toneMapped: false });
  const core = new T.Mesh(new T.CapsuleGeometry(0.27, 0.84, 12, 32), coreMat);
  core.position.y = 1.52;
  rig.add(core);

  // 발광 글로우 스프라이트
  glowMat = new T.SpriteMaterial({
    map: glowTex,
    color: 0x2f7df6,
    blending: T.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    opacity: 0.8
  });
  glowSprite = new T.Sprite(glowMat);
  glowSprite.position.y = 1.52;
  glowSprite.scale.set(4.5, 4.5, 1);
  glowSprite.renderOrder = 3;
  rig.add(glowSprite);

  // 내부 포인트 라이트
  innerLight = new T.PointLight(0x2f7df6, 12, 10, 2);
  innerLight.position.y = 1.52;
  rig.add(innerLight);

  return { group: g, rig };
}

function buildAudience(glowTex) {
  const g = new T.Group();

  const floor = new T.Mesh(new T.PlaneGeometry(50, 50), new T.MeshStandardMaterial({ color: 0x0f141b, roughness: 0.95 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -1.45;
  g.add(floor);

  // 무대
  const stage = new T.Mesh(new T.BoxGeometry(17, 1.1, 4.4), new T.MeshStandardMaterial({ color: 0x1c2733, roughness: 0.8, metalness: 0.15 }));
  stage.position.set(0, -0.95, -9.2);
  g.add(stage);

  // 무대 간판
  const sc = document.createElement('canvas');
  sc.width = 1024;
  sc.height = 256;
  const c2 = sc.getContext('2d');
  c2.fillStyle = '#0c1117';
  c2.fillRect(0, 0, 1024, 256);
  c2.strokeStyle = '#1b6890';
  c2.lineWidth = 8;
  c2.strokeRect(12, 12, 1000, 232);
  c2.fillStyle = '#dbeaf3';
  c2.font = 'bold 104px Arial, Helvetica, sans-serif';
  c2.textAlign = 'center';
  c2.textBaseline = 'middle';
  c2.fillText('LIVE STAGE', 512, 132);
  const signTex = new T.CanvasTexture(sc);
  signTex.colorSpace = T.SRGBColorSpace;
  const sign = new T.Mesh(new T.PlaneGeometry(11, 2.75), new T.MeshBasicMaterial({ map: signTex, toneMapped: false }));
  sign.position.set(0, 1.0, -6.94);
  g.add(sign);

  // 무대 앞 라인 라이트
  const lip = new T.Mesh(new T.BoxGeometry(17.2, 0.09, 0.12), new T.MeshBasicMaterial({ color: 0x2a7fb0, toneMapped: false }));
  lip.position.set(0, -0.42, -6.96);
  g.add(lip);

  // 객석 77석 (11열 × 7행)
  const cols = 11, rows = 7;
  const handleGeo = new T.CylinderGeometry(0.032, 0.042, 0.55, 8);
  const headGeo = new T.SphereGeometry(0.17, 16, 12);
  const handleMat = new T.MeshStandardMaterial({ color: 0x9aa6b2, roughness: 0.6, metalness: 0.3 });
  const headBaseMat = new T.MeshStandardMaterial({ color: 0x0a0d11, emissive: new T.Color(state.hex), emissiveIntensity: 1, roughness: 0.4 });

  seats = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const nx = (c - (cols - 1) / 2) / ((cols - 1) / 2); // -1 .. 1
      const x = (c - (cols - 1) / 2) * 1.05;
      const z = -4.2 + r * 1.55 + Math.pow(Math.abs(nx), 1.6) * 0.75;

      const seat = new T.Group();
      const hd = new T.Mesh(handleGeo, handleMat);
      hd.position.y = 0.28;
      seat.add(hd);

      const hm = headBaseMat.clone();
      const head = new T.Mesh(headGeo, hm);
      head.position.y = 0.62;
      seat.add(head);

      const sm = new T.SpriteMaterial({
        map: glowTex,
        color: 0x2f7df6,
        blending: T.AdditiveBlending,
        transparent: true,
        depthWrite: false,
        opacity: 0.8
      });
      const sp = new T.Sprite(sm);
      sp.position.y = 0.62;
      sp.scale.set(0.95, 0.95, 1);
      sp.renderOrder = 3;
      seat.add(sp);

      seat.position.set(x, -1.45, z);
      g.add(seat);

      seats.push({
        group: seat,
        headMat: hm,
        spMat: sm,
        sprite: sp,
        phaseLR: c / (cols - 1),
        phaseRL: 1 - c / (cols - 1),
        phaseCO: Math.abs(nx),
        swayPhase: c * 0.55 + r * 0.4
      });
    }
  }

  return g;
}

function init3D() {
  vpEl = $('viewport');
  const canvas = $('gl');

  renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.outputColorSpace = T.SRGBColorSpace;

  scene = new T.Scene();
  scene.background = new T.Color(0x11161d);

  camera = new T.PerspectiveCamera(38, 1, 0.1, 200);
  camera.position.set(...CAM.single.pos);

  controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.minDistance = 2.2;
  controls.maxDistance = 34;
  controls.minPolarAngle = 0.1;
  controls.maxPolarAngle = Math.PI * 0.62;
  controls.target.set(...CAM.single.target);
  controls.update();

  // 조명
  scene.add(new T.HemisphereLight(0xa9c7e4, 0x0a0e13, 0.65));
  const key = new T.DirectionalLight(0xffffff, 1.5);
  key.position.set(6, 9, 7);
  scene.add(key);
  const rim = new T.DirectionalLight(0x4d8fd6, 0.7);
  rim.position.set(-7, 3, -5);
  scene.add(rim);
  const fill = new T.DirectionalLight(0xffffff, 0.35);
  fill.position.set(-3, -4, 5);
  scene.add(fill);

  const glowTex = makeGlowTexture();

  const single = buildSingle(glowTex);
  singleGroup = single.group;
  penRig = single.rig;
  scene.add(singleGroup);

  audienceGroup = buildAudience(glowTex);
  audienceGroup.visible = false;
  scene.add(audienceGroup);

  baseCol = new T.Color(state.hex);
  tmpCol = new T.Color();

  const ro = new ResizeObserver(resize3D);
  ro.observe(vpEl);
  resize3D();

  threeReady = true;
  setView(state.view);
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

function setView(view) {
  state.view = view;
  const isSingle = view === 'single';
  $('modeSingle').classList.toggle('active', isSingle);
  $('modeAudience').classList.toggle('active', !isSingle);
  $('vpLabel').textContent = isSingle ? 'VIEW 01 · SINGLE PENLIGHT' : 'VIEW 02 · AUDIENCE WAVE — 77 SEATS';
  if (threeReady) {
    singleGroup.visible = isSingle;
    audienceGroup.visible = !isSingle;
    resetCamera();
  }
}

function resetCamera() {
  if (!threeReady) return;
  const c = CAM[state.view];
  camera.position.set(...c.pos);
  controls.target.set(...c.target);
  controls.update();
}

/* ---------- 패턴 함수 ---------- */
function evalPattern(t, phase) {
  const beat = state.bpm / 60;
  switch (state.pattern) {
    case 'static':
      return { intensity: 1, hueShift: null };
    case 'breath': {
      const w = 0.5 - 0.5 * Math.cos(Math.PI * beat * t); // 2박자 주기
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

function updateSingle(t) {
  const beat = state.bpm / 60;
  baseCol.set(state.hex);

  if (state.power) {
    const res = evalPattern(t, 0);
    tmpCol.copy(baseCol);
    if (res.hueShift != null) tmpCol.setHSL(res.hueShift, 1.0, 0.5, T.SRGBColorSpace);
    const eff = res.intensity * (state.dimmer / 100);

    coreMat.color.copy(tmpCol).multiplyScalar(0.18 + 2.5 * eff);
    globeMat.emissive.copy(tmpCol);
    globeMat.emissiveIntensity = 0.08 + 1.6 * eff;
    glowMat.color.copy(tmpCol);
    glowMat.opacity = 0.06 + 0.9 * eff;
    const gs = 2.6 + 2.9 * eff;
    glowSprite.scale.set(gs, gs, 1);
    innerLight.color.copy(tmpCol);
    innerLight.intensity = 16 * eff;
    indicatorMat.color.copy(tmpCol).multiplyScalar(0.5 + 1.6 * eff);
  } else {
    coreMat.color.setRGB(0.012, 0.016, 0.022);
    globeMat.emissiveIntensity = 0;
    glowMat.opacity = 0;
    innerLight.intensity = 0;
    indicatorMat.color.setRGB(0.07, 0.08, 0.09);
  }

  if (state.motion && state.power) {
    penRig.rotation.z = Math.sin(t * beat * Math.PI) * 0.24;
    penRig.rotation.x = Math.sin(t * beat * Math.PI * 0.5) * 0.06;
    penRig.position.x = Math.sin(t * beat * Math.PI) * 0.15;
  } else {
    penRig.rotation.z = 0;
    penRig.rotation.x = 0;
    penRig.position.x = 0;
  }
}

function updateAudience(t) {
  const beat = state.bpm / 60;
  baseCol.set(state.hex);

  for (const s of seats) {
    const phase = state.waveDir === 'lr' ? s.phaseLR : state.waveDir === 'rl' ? s.phaseRL : s.phaseCO;
    const res = evalPattern(t, phase);

    if (state.power) {
      tmpCol.copy(baseCol);
      if (res.hueShift != null) tmpCol.setHSL(res.hueShift, 1.0, 0.5, T.SRGBColorSpace);
      const eff = res.intensity * (state.dimmer / 100);

      s.headMat.emissive.copy(tmpCol);
      s.headMat.emissiveIntensity = 0.06 + 2.4 * eff;
      s.spMat.color.copy(tmpCol);
      s.spMat.opacity = 0.03 + 0.92 * eff;
      const sc = 0.45 + 0.95 * eff;
      s.sprite.scale.set(sc, sc, 1);
    } else {
      s.headMat.emissiveIntensity = 0.02;
      s.spMat.opacity = 0;
      s.sprite.scale.set(0.3, 0.3, 1);
    }

    if (state.motion) {
      s.group.rotation.z = Math.sin(t * beat * Math.PI + s.swayPhase) * 0.16;
      s.group.rotation.x = Math.sin(t * beat * Math.PI * 0.5 + s.swayPhase) * 0.05;
    } else {
      s.group.rotation.z = 0;
      s.group.rotation.x = 0;
    }
  }
}

function animate(now) {
  requestAnimationFrame(animate);
  if (!threeReady) return;
  const t = now / 1000;

  if (state.view === 'single') updateSingle(t);
  else updateAudience(t);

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
buildCues();
bindEvents();
refreshUI();
setTab('sim');
loadThree();
