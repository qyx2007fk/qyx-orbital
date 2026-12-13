/* ============================================================
   QYX — High-FPS Interactive 3D Sphere Atelier & Playground
   4 Morphing Models · Gravity Pulse · Web Audio Synth ·
   Spectrum Skins · Exploration Warp · Orbit Catcher Mini-Game
   ============================================================ */
(function () {
  'use strict';

  var canvas = document.getElementById('sphereCanvas');
  var viewport = document.getElementById('sphereViewport');
  var nodesLayer = document.getElementById('sphereNodes');
  var appEl = document.getElementById('sphereApp');
  var inspector = document.getElementById('inspector');
  var insKicker = document.getElementById('insKicker');
  var insBody = document.getElementById('insBody');
  var insClose = document.getElementById('insClose');
  var insPrev = document.getElementById('insPrev');
  var insNext = document.getElementById('insNext');
  var morphBtn = document.getElementById('morphBtn');
  var morphLabel = document.getElementById('morphLabel');
  var pulseBtn = document.getElementById('pulseBtn');
  var paletteBtn = document.getElementById('paletteBtn');
  var paletteSwatch = document.getElementById('paletteSwatch');
  var spinToggle = document.getElementById('spinToggle');
  var zoomInBtn = document.getElementById('zoomIn');
  var zoomOutBtn = document.getElementById('zoomOut');
  var telemetryEl = document.getElementById('telemetryReadout');
  var soundToggle = document.getElementById('soundToggle');
  var playModeBtn = document.getElementById('playModeBtn');
  var playModeLabel = document.getElementById('playModeLabel');
  var warpBtn = document.getElementById('warpBtn');
  var exploreCountEl = document.getElementById('exploreCount');
  var exploreFillEl = document.getElementById('exploreFill');
  var dockBtns = Array.prototype.slice.call(document.querySelectorAll('.dock-btn[data-cat]'));
  var railBtns = Array.prototype.slice.call(document.querySelectorAll('.rail-item[data-focus-id]'));
  var brandReset = document.getElementById('brandReset');

  // Mini-game HUD elements
  var gameHud = document.getElementById('gameHud');
  var gmScoreEl = document.getElementById('gmScore');
  var gmComboEl = document.getElementById('gmCombo');
  var gmBestEl = document.getElementById('gmBest');
  var gmTimeEl = document.getElementById('gmTime');
  var gmTipEl = document.getElementById('gmTip');
  var gmExitBtn = document.getElementById('gmExit');

  if (!canvas || !canvas.getContext || !nodesLayer) return;
  var ctx = canvas.getContext('2d', { alpha: true });
  var root = document.documentElement;

  /* ---------------------------------------------------------
     0. Web Audio Spatial Pentatonic Synthesizer (Zero Files!)
     --------------------------------------------------------- */
  var soundEnabled = false;
  var audioCtx = null;
  var PENTATONIC = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99, 880.0, 987.77, 1174.66];

  function ensureAudio() {
    if (!audioCtx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  }

  function playTone(freq, dur, vol, type) {
    if (!soundEnabled) return;
    ensureAudio();
    if (!audioCtx) return;
    try {
      var now = audioCtx.currentTime;
      var osc = audioCtx.createOscillator();
      var gain = audioCtx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(vol || 0.06, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + (dur || 0.36));
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + (dur || 0.36) + 0.02);
    } catch (e) {}
  }

  function playNoteIdx(idx, vol) {
    var f = PENTATONIC[Math.abs(idx) % PENTATONIC.length];
    playTone(f, 0.42, vol || 0.055, 'sine');
    playTone(f * 2, 0.22, (vol || 0.055) * 0.25, 'triangle');
  }

  function playPulseSound() {
    if (!soundEnabled) return;
    ensureAudio();
    if (!audioCtx) return;
    try {
      var now = audioCtx.currentTime;
      var osc = audioCtx.createOscillator();
      var gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.45);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.11, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.5);
    } catch (e) {}
  }

  function playChordSweep() {
    if (!soundEnabled) return;
    [0, 2, 4, 6].forEach(function (n, idx) {
      window.setTimeout(function () { playNoteIdx(n, 0.045); }, idx * 55);
    });
  }

  function setSound(on) {
    soundEnabled = on;
    if (soundToggle) {
      soundToggle.classList.toggle('is-on', on);
      soundToggle.title = on ? '空间音效：开' : '空间音效：关';
      var onI = soundToggle.querySelector('.icon-snd-on');
      var offI = soundToggle.querySelector('.icon-snd-off');
      if (onI) onI.hidden = !on;
      if (offI) offI.hidden = on;
    }
    if (on) {
      ensureAudio();
      playChordSweep();
      if (window.QYX) window.QYX.toast('♪ 空间合成音效已开启 — 悬停/点击节点可弹奏音阶');
    } else if (window.QYX) {
      window.QYX.toast('空间音效已静音');
    }
  }

  if (soundToggle) {
    soundToggle.addEventListener('click', function () { setSound(!soundEnabled); });
  }

  /* ---------------------------------------------------------
     1. 4 Real-Time Spectrum Palettes
     --------------------------------------------------------- */
  var PALETTES = [
    { name: '香槟曜石', primary: '#d6b882', bright: '#ecd5a7', secondary: '#6fa8ff', ringA: 'rgba(214,184,130,0.24)', ringB: 'rgba(111,168,255,0.18)', pulseA: '#ecd5a7', pulseB: '#7cb4ff', orbRimA: 'rgba(243,245,248,0.44)', orbRimB: 'rgba(214,184,130,0.32)', aura: 'rgba(111,168,255,0.16)' },
    { name: '冰蓝星际', primary: '#60a5fa', bright: '#93c5fd', secondary: '#c084fc', ringA: 'rgba(96,165,250,0.26)', ringB: 'rgba(192,132,252,0.18)', pulseA: '#93c5fd', pulseB: '#d8b4fe', orbRimA: 'rgba(191,219,254,0.46)', orbRimB: 'rgba(96,165,250,0.34)', aura: 'rgba(96,165,250,0.2)' },
    { name: '翡翠极光', primary: '#34d399', bright: '#6ee7b7', secondary: '#38bdf8', ringA: 'rgba(52,211,153,0.24)', ringB: 'rgba(56,189,248,0.18)', pulseA: '#6ee7b7', pulseB: '#7dd3fc', orbRimA: 'rgba(209,250,229,0.42)', orbRimB: 'rgba(52,211,153,0.32)', aura: 'rgba(52,211,153,0.16)' },
    { name: '赤金熔岩', primary: '#f59e0b', bright: '#fcd34d', secondary: '#fb7185', ringA: 'rgba(245,158,11,0.24)', ringB: 'rgba(251,113,133,0.18)', pulseA: '#fcd34d', pulseB: '#fda4af', orbRimA: 'rgba(254,243,199,0.44)', orbRimB: 'rgba(251,113,133,0.32)', aura: 'rgba(245,158,11,0.16)' }
  ];
  var paletteIdx = 0;

  function applyPalette(idx) {
    paletteIdx = idx % PALETTES.length;
    var p = PALETTES[paletteIdx];
    root.style.setProperty('--gold', p.primary);
    root.style.setProperty('--gold-bright', p.bright);
    root.style.setProperty('--gold-line', p.primary + '66');
    root.style.setProperty('--gold-soft', p.primary + '22');
    root.style.setProperty('--sapphire', p.secondary);
    if (paletteSwatch) {
      paletteSwatch.style.background = p.primary;
      paletteSwatch.style.boxShadow = '0 0 8px ' + p.primary;
    }
    orbCacheRadius = 0; // force instant orb rebuild
  }

  if (paletteBtn) {
    paletteBtn.addEventListener('click', function () {
      applyPalette(paletteIdx + 1);
      playNoteIdx(paletteIdx * 2 + 2, 0.05);
      if (window.QYX) window.QYX.toast('✦ 光谱主题：' + PALETTES[paletteIdx].name);
    });
  }

  /* ---------------------------------------------------------
     2. Complete 16-Node Content Graph
     --------------------------------------------------------- */
  var ITEMS = [
    {
      id: 'tokyo-stroll', cat: 'work', tier: 'hero',
      kicker: 'WORK 01 / FLAGSHIP', label: '东京漫步', sub: 'THREE.JS · 3D', en: 'TOKYO STROLL',
      cover: 'assets/tokyo.webp', url: 'https://qyx2007fk.github.io/tokyo-stroll/', cta: '启动在线体验',
      tags: ['Three.js', 'OpenStreetMap', '3D 开放世界', '触屏可玩'],
      desc: '受 P5R 视觉美学启发的第三人称都市探索作品。基于 OpenStreetMap 实景街区数据生成涩谷、新宿、秋叶原与浅草城市空间，支持逛店、打工、日程推进与角色互动。',
      specs: [['体验形态', '单人自由探索'], ['操控方式', '键鼠 / 触屏'], ['核心引擎', 'Three.js WebGL'], ['运行状态', 'Online · 即开即玩']]
    },
    {
      id: 'lab-zero', cat: 'work', tier: 'hero',
      kicker: 'WORK 02 / MULTIPLAYER', label: '零号实验区', sub: 'CANVAS · PVE/PVP', en: 'LAB ZERO',
      cover: 'assets/lab-zero-boss.webp', url: 'https://qyx2007fk.github.io/lab-zero/', cta: '进入零号实验区',
      tags: ['Canvas 2D', '俯视角射击', '局域网联机', '5 名干员'],
      desc: '深空实验室第七区失守后的战术突围。内置五种模式、五名干员与三层收容关卡，支持单机闯关及局域网 PVE / PVP 联机对战。',
      specs: [['体验形态', '单机 · 局域网联机'], ['操控方式', '键鼠操作'], ['核心引擎', 'HTML5 Canvas'], ['运行状态', 'Online · 即开即玩']]
    },
    {
      id: 'toon-blaster', cat: 'work', tier: 'hero',
      kicker: 'WORK 03 / WEBGL FPS', label: '卡通大乱斗', sub: 'THREE.JS · FPS', en: 'TOON BLASTER',
      cover: 'assets/toon-blaster.webp', url: 'https://qyx2007fk.github.io/toon-blaster/', cta: '进入卡通大乱斗',
      tags: ['Three.js', '3D 第一人称', '5 大关卡', '三阶段 BOSS'],
      desc: '色彩明快的 3D 第一人称快节奏射击作品。涵盖五把特色武器、五个主题世界、三阶段 BOSS 机制与武器皮肤收集系统。',
      specs: [['体验形态', '单人 · 5 大关卡'], ['操控方式', '鼠标 + WASD'], ['核心引擎', 'Three.js WebGL'], ['运行状态', 'Online · 即开即玩']]
    },
    {
      id: 'photography', cat: 'photo', tier: 'hero',
      kicker: 'VISUAL ARCHIVE', label: '摄影画廊', sub: '88 FRAMES', en: 'PHOTOGRAPHY ARCHIVE',
      cover: '',
      desc: '按时间整理的随手拍与精选瞬间。点击下方缩略图可立即全屏查看，或进入独立画廊页面进行多列瀑布流与排序浏览。'
    },
    {
      id: 'about', cat: 'profile', tier: 'anchor', monogram: 'Q',
      kicker: 'PROFILE / ENGINEERING', label: '关于 qyx', sub: 'ATELIER', en: 'QYX · STUDIO PROFILE',
      quote: '把灵感做成打开即玩、点开即用的作品——克制冗余，专注实时交互性能与视觉质感。',
      desc: '我是 qyx，独立开发者与前端创作者。专注 Web 交互应用、浏览器端 2D/3D 实时图形、视觉摄影与效率工具。整座个人站采用零框架纯原生技术手写构建。',
      specs: [['核心领域', 'Web 互动 · 实时图形'], ['技术栈', 'JS / WebGL / Three.js / Web Audio'], ['常驻平台', 'GitHub · Bilibili'], ['架构原则', '零依赖 · 打开即用']]
    },
    {
      id: 'contact', cat: 'contact', tier: 'anchor', monogram: '@',
      kicker: 'INITIATE CONTACT', label: '保持联系', sub: 'CONNECT', en: 'CONNECT WITH QYX',
      desc: '无论是作品反馈、图形与前端技术探讨，还是新的创意与合作想法，欢迎随时通过 GitHub、Bilibili 或 QQ 联系我。'
    },
    { id: 'dmit', cat: 'tool', tier: 'tool', tone: 'blue', monogram: 'D', kicker: 'TOOL 01 / CLOUD', label: 'DMIT', sub: 'dmit.io', en: 'DMIT · CLOUD VPS', url: 'https://www.dmit.io/', badge: '云主机', desc: 'VPS 云主机服务商，提供美国、日本、香港等高质量机房线路。' },
    { id: 'rainyun', cat: 'tool', tier: 'tool', tone: 'blue', monogram: '雨', kicker: 'TOOL 02 / CLOUD', label: '雨云', sub: 'rainyun.com', en: 'RAINYUN · CLOUD', url: 'https://www.rainyun.com/', badge: '云服务', desc: '国内云服务器、虚拟主机与对象存储基础设施服务商。' },
    { id: 'tavily', cat: 'tool', tier: 'tool', tone: 'blue', monogram: 'T', kicker: 'TOOL 03 / AI API', label: 'Tavily', sub: 'tavily.com', en: 'TAVILY · AI SEARCH', url: 'https://tavily.com/', badge: 'AI 搜索', desc: '专为 AI Agent 设计的实时联网搜索与信息检索 API。' },
    { id: 'openrailwaymap', cat: 'tool', tier: 'tool', tone: 'violet', monogram: 'O', kicker: 'TOOL 04 / MAP', label: 'OpenRailwayMap', sub: 'RAIL MAP', en: 'OPENRAILWAYMAP', url: 'https://www.openrailwaymap.org/', badge: '铁路地图', desc: '基于 OpenStreetMap 的全球铁路拓扑图，完整呈现线路、信号与道岔。' },
    { id: 'flightradar24', cat: 'tool', tier: 'tool', tone: 'violet', monogram: 'F', kicker: 'TOOL 05 / RADAR', label: 'Flightradar24', sub: 'FLIGHTS', en: 'FLIGHTRADAR24', url: 'https://www.flightradar24.com/', badge: '航班追踪', desc: '全球实时航班追踪雷达地图，动态掌握航线、高度与机型状态。' },
    { id: 'dpreview', cat: 'tool', tier: 'tool', tone: 'gold', monogram: 'D', kicker: 'TOOL 06 / PHOTO', label: 'DPReview', sub: 'CAMERA', en: 'DPREVIEW · GEAR', url: 'https://www.dpreview.com/reviews/high-end-full-frame-roundup', badge: '器材评测', desc: '权威相机与光学器材评测社区，收藏条目为经典全画幅横评。' },
    { id: 'sonyalpha', cat: 'tool', tier: 'tool', tone: 'gold', monogram: 'S', kicker: 'TOOL 07 / LENS', label: 'Sony Alpha Blog', sub: 'OPTICS', en: 'SONY ALPHA BLOG', url: 'https://sonyalpha.blog/', badge: '镜头测试', desc: '索尼 Alpha 机身与镜头的长期光学分辨率实测与对比博客。' },
    { id: 'apkmirror', cat: 'tool', tier: 'tool', tone: 'mint', monogram: 'A', kicker: 'TOOL 08 / ANDROID', label: 'APKMirror', sub: 'APK', en: 'APKMIRROR', url: 'https://www.apkmirror.com/', badge: '软件存档', desc: '版本覆盖全面、数字签名校验清晰的 Android 应用存档站。' },
    { id: 'audiolibrary', cat: 'tool', tier: 'tool', tone: 'mint', monogram: 'A', kicker: 'TOOL 09 / AUDIO', label: 'Audio Library', sub: 'BGM', en: 'AUDIO LIBRARY', url: 'https://www.audiolibrary.com.co/', badge: '音乐素材', desc: '免版权背景音乐库，适合视频剪辑与多媒体内容配乐。' },
    { id: 'epidemicsound', cat: 'tool', tier: 'tool', tone: 'mint', monogram: 'E', kicker: 'TOOL 10 / AUDIO', label: 'Epidemic Sound', sub: 'SFX', en: 'EPIDEMIC SOUND', url: 'https://www.epidemicsound.com/', badge: '音效配乐', desc: '专业订阅制版权配乐与音效平台，提供高品质影视声音素材。' }
  ];

  /* ---------------------------------------------------------
     3. 4 Sculptural 3D Formations: SPHERE / TORUS / HELIX / GALAXY
     --------------------------------------------------------- */
  var SHAPE_NAMES = ['SPHERE', 'TORUS', 'HELIX', 'GALAXY'];
  var MESH_COUNT = 168;
  var meshT = [
    new Float32Array(MESH_COUNT * 3),
    new Float32Array(MESH_COUNT * 3),
    new Float32Array(MESH_COUNT * 3),
    new Float32Array(MESH_COUNT * 3)
  ];
  var meshC = new Float32Array(MESH_COUNT * 3);
  var projX = new Float32Array(MESH_COUNT);
  var projY = new Float32Array(MESH_COUNT);
  var projZ = new Float32Array(MESH_COUNT);
  var meshEdges = [];

  var golden = Math.PI * (3 - Math.sqrt(5));
  for (var i = 0; i < MESH_COUNT; i++) {
    var i3 = i * 3;
    // 0: Fibonacci Geodesic Sphere
    var y = 1 - (i / (MESH_COUNT - 1)) * 2;
    var r = Math.sqrt(Math.max(0, 1 - y * y));
    var th = golden * i;
    var sx = Math.cos(th) * r, sy = y, sz = Math.sin(th) * r;
    meshT[0][i3] = sx; meshT[0][i3 + 1] = sy; meshT[0][i3 + 2] = sz;
    meshC[i3] = sx; meshC[i3 + 1] = sy; meshC[i3 + 2] = sz;

    // 1: Torus
    var ring = Math.floor(i / 8), seg = i % 8;
    var u = (ring / 21) * Math.PI * 2;
    var v = (seg / 8) * Math.PI * 2;
    meshT[1][i3] = (0.88 + 0.34 * Math.cos(v)) * Math.cos(u);
    meshT[1][i3 + 1] = 0.34 * Math.sin(v) * 1.15;
    meshT[1][i3 + 2] = (0.88 + 0.34 * Math.cos(v)) * Math.sin(u);

    // 2: Double Helix
    var strand = (i & 1) === 0 ? 0 : Math.PI;
    var ht = (i / (MESH_COUNT - 1)) * 2 - 1;
    var ha = ht * Math.PI * 2.8 + strand;
    var hr = 0.72 + Math.sin(ht * Math.PI) * 0.15;
    meshT[2][i3] = Math.cos(ha) * hr;
    meshT[2][i3 + 1] = ht * 1.06;
    meshT[2][i3 + 2] = Math.sin(ha) * hr;

    // 3: 3-Arm Spiral Galaxy Disk
    var arm = i % 3;
    var gr = 0.14 + Math.pow(i / MESH_COUNT, 0.72) * 1.18;
    var ga = gr * 3.8 + (arm * Math.PI * 2) / 3 + ((i % 7) - 3) * 0.06;
    var gy = Math.sin(i * 1.7) * (0.14 * (1.25 - gr * 0.6));
    meshT[3][i3] = Math.cos(ga) * gr;
    meshT[3][i3 + 1] = gy;
    meshT[3][i3 + 2] = Math.sin(ga) * gr;
  }

  for (var a = 0; a < MESH_COUNT; a++) {
    var a3 = a * 3;
    var best1 = -1, best2 = -1, d1 = 9, d2 = 9;
    for (var b = a + 1; b < MESH_COUNT; b++) {
      var b3 = b * 3;
      var dx = meshT[0][a3] - meshT[0][b3];
      var dy = meshT[0][a3 + 1] - meshT[0][b3 + 1];
      var dz = meshT[0][a3 + 2] - meshT[0][b3 + 2];
      var dist = dx * dx + dy * dy + dz * dz;
      if (dist < d1) { d2 = d1; best2 = best1; d1 = dist; best1 = b; }
      else if (dist < d2) { d2 = dist; best2 = b; }
    }
    if (best1 !== -1 && d1 < 0.28) meshEdges.push(a, best1);
    if (best2 !== -1 && d2 < 0.28) meshEdges.push(a, best2);
  }

  var bgStars = new Float32Array(48 * 3);
  for (var si = 0; si < 48; si++) {
    bgStars[si * 3] = Math.random();
    bgStars[si * 3 + 1] = Math.random();
    bgStars[si * 3 + 2] = 0.4 + Math.random() * 0.9;
  }

  // Node 3D Coordinates across all 4 Formations
  var NODE_PRESETS = [
    [0.02, 0.08, 1.05],
    [-0.76, 0.3, 0.64],
    [0.74, 0.24, 0.66],
    [0.05, 0.78, 0.65],
    [-0.48, -0.58, 0.7],
    [0.5, -0.54, 0.72]
  ];

  var nodes = ITEMS.map(function (item, idx) {
    var sp;
    if (idx < NODE_PRESETS.length) {
      var p = NODE_PRESETS[idx];
      var len = Math.sqrt(p[0] * p[0] + p[1] * p[1] + p[2] * p[2]);
      sp = [p[0] / len * 1.06, p[1] / len * 1.06, p[2] / len * 1.06];
    } else {
      var ti = idx - NODE_PRESETS.length;
      var lat = ((ti % 3) - 1) * 0.56;
      var lon = Math.PI * 0.58 + (ti / 10) * Math.PI * 1.82;
      var cr = Math.cos(lat) * 1.06;
      sp = [Math.sin(lon) * cr, Math.sin(lat) * 1.06, Math.cos(lon) * cr];
    }

    var tu = (idx / ITEMS.length) * Math.PI * 2;
    var tv = (idx & 1) === 0 ? 0.48 : -0.52;
    var tp = [(0.94 + 0.38 * Math.cos(tv)) * Math.cos(tu), 0.38 * Math.sin(tv) * 1.25, (0.94 + 0.38 * Math.cos(tv)) * Math.sin(tu)];

    var ht = (idx / (ITEMS.length - 1)) * 1.82 - 0.91;
    var ha = idx * 0.78;
    var hp = [Math.cos(ha) * 0.88, ht, Math.sin(ha) * 0.88];

    // 3: Galaxy arm spiral positions
    var gArm = idx % 3;
    var gRad = 0.35 + (idx / ITEMS.length) * 0.92;
    var gAng = gRad * 3.4 + (gArm * Math.PI * 2) / 3;
    var gp = [Math.cos(gAng) * gRad, ((idx % 3) - 1) * 0.14, Math.sin(gAng) * gRad];

    return {
      item: item, idx: idx,
      targets: [sp, tp, hp, gp],
      pos: sp.slice(),
      sx: 0, sy: 0, sz: 0,
      lastZ: -999, lastBack: false, lastDim: false,
      el: null
    };
  });

  /* ---------------------------------------------------------
     4. Exploration Tracker + Rich Luxury DOM Nodes
     --------------------------------------------------------- */
  var exploredSet = {};
  try {
    var savedExp = JSON.parse(localStorage.getItem('qyx-explored') || '[]');
    if (Array.isArray(savedExp)) savedExp.forEach(function (id) { exploredSet[id] = true; });
  } catch (e) {}

  function updateExploreUI() {
    var count = Object.keys(exploredSet).length;
    if (exploreCountEl) exploreCountEl.textContent = count + ' / ' + nodes.length;
    if (exploreFillEl) exploreFillEl.style.width = Math.round((count / nodes.length) * 100) + '%';
    nodes.forEach(function (n) {
      if (n.el) n.el.classList.toggle('is-explored', !!exploredSet[n.item.id]);
    });
  }

  function markExplored(id) {
    if (exploredSet[id]) return;
    exploredSet[id] = true;
    try { localStorage.setItem('qyx-explored', JSON.stringify(Object.keys(exploredSet))); } catch (e) {}
    updateExploreUI();
    var c = Object.keys(exploredSet).length;
    if (c === nodes.length && window.QYX) {
      triggerGravityPulse(W * 0.5, H * 0.5, true);
      window.QYX.toast('✦ 成就达成：你已探索完 QYX 球体的全部 16 个节点！');
    }
  }

  var frag = document.createDocumentFragment();
  nodes.forEach(function (n) {
    var it = n.item;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 's-node s-node--' + it.tier;
    btn.setAttribute('data-cat', it.cat);
    if (it.tone) btn.setAttribute('data-tone', it.tone);
    btn.setAttribute('data-id', it.id);
    btn.setAttribute('data-cursor', 'INSPECT');

    if (it.tier === 'hero') {
      var thumbHtml = it.cover
        ? '<img class="s-thumb" src="' + it.cover + '" alt="" loading="eager" decoding="async" />'
        : '<span class="s-thumb s-thumb--photo" id="photoNodeThumb"></span>';
      btn.innerHTML =
        thumbHtml +
        '<span class="s-hero-meta">' +
          '<span class="s-hero-title"><i class="s-node-dot" aria-hidden="true"></i>' + it.label + '</span>' +
          '<span class="s-node-sub">' + it.sub + '</span>' +
        '</span>';
    } else if (it.tier === 'anchor') {
      btn.innerHTML =
        '<span class="s-medallion" aria-hidden="true">' + it.monogram + '</span>' +
        '<span class="s-hero-meta">' +
          '<span class="s-hero-title">' + it.label + '</span>' +
          '<span class="s-node-sub">' + it.sub + '</span>' +
        '</span>';
    } else {
      btn.innerHTML =
        '<span class="s-tool-badge" aria-hidden="true">' + it.monogram + '</span>' +
        '<span class="s-tool-label">' + it.label + '</span>' +
        '<i class="s-node-dot" aria-hidden="true"></i>';
    }

    btn.addEventListener('mouseenter', function () { playNoteIdx(n.idx, 0.032); });
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      playNoteIdx(n.idx + 2, 0.06);
      selectNode(n.idx);
    });
    n.el = btn;
    frag.appendChild(btn);
  });
  nodesLayer.appendChild(frag);
  updateExploreUI();

  /* ---------------------------------------------------------
     5. Live Gallery Loader & Lightbox
     --------------------------------------------------------- */
  var galleryPhotos = [];
  var lbEl = document.getElementById('homeLightbox');
  var lbImg = document.getElementById('lbImg');
  var lbMeta = document.getElementById('lbMeta');
  var lbClose = document.getElementById('lbClose');
  var lbPrev = document.getElementById('lbPrev');
  var lbNext = document.getElementById('lbNext');
  var lbIndex = 0;

  function photoStamp(p) {
    var m = String((p && p.file) || '').match(/photo-(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})/);
    if (m) return { stamp: m[1] + m[2] + m[3] + m[4] + m[5] + m[6], label: m[1] + '.' + m[2] + '.' + m[3] };
    var d = String((p && p.date) || '');
    return { stamp: d.replace(/\D/g, '').padEnd(14, '0'), label: d.replace(/-/g, '.') };
  }
  function openPhotoLb(idx) {
    if (!galleryPhotos.length || !lbEl) return;
    lbIndex = (idx + galleryPhotos.length) % galleryPhotos.length;
    var p = galleryPhotos[lbIndex];
    lbImg.src = 'gallery/' + encodeURIComponent(p.file);
    lbImg.alt = p.caption || '摄影作品 ' + (lbIndex + 1);
    lbMeta.textContent = photoStamp(p).label + '  ·  ' + (lbIndex + 1) + ' / ' + galleryPhotos.length;
    lbEl.hidden = false;
  }
  function closePhotoLb() { if (lbEl) lbEl.hidden = true; }
  if (lbEl) {
    lbClose.addEventListener('click', closePhotoLb);
    lbPrev.addEventListener('click', function () { openPhotoLb(lbIndex - 1); });
    lbNext.addEventListener('click', function () { openPhotoLb(lbIndex + 1); });
    lbEl.addEventListener('click', function (e) { if (e.target === lbEl) closePhotoLb(); });
  }

  fetch('gallery/index.json?v=' + Math.floor(Date.now() / 60000))
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (data) {
      var list = (data && Array.isArray(data.photos)) ? data.photos.filter(function (p) { return p && p.file; }) : [];
      if (!list.length) return;
      galleryPhotos = list.slice().sort(function (a, b) {
        var as = photoStamp(a).stamp, bs = photoStamp(b).stamp;
        return as < bs ? 1 : as > bs ? -1 : 0;
      });
      var n = galleryPhotos.length;
      var hudC = document.getElementById('hudPhotoCount');
      var dockC = document.getElementById('dockPhotoCount');
      var railM = document.getElementById('railPhotoMeta');
      if (hudC) hudC.textContent = String(n);
      if (dockC) dockC.textContent = String(n);
      if (railM) railM.textContent = n + ' 张视觉存档';

      var photoThumb = document.getElementById('photoNodeThumb');
      if (photoThumb && galleryPhotos[0]) {
        var img = document.createElement('img');
        img.className = 's-thumb';
        img.src = 'gallery/' + encodeURIComponent(galleryPhotos[0].file);
        img.alt = '';
        img.decoding = 'async';
        photoThumb.replaceWith(img);
      }
      var photoNode = nodes.find(function (nd) { return nd.item.id === 'photography'; });
      if (photoNode && photoNode.el) {
        var sub = photoNode.el.querySelector('.s-node-sub');
        if (sub) sub.textContent = n + ' FRAMES';
      }
      if (activeNodeIdx !== -1 && nodes[activeNodeIdx].item.id === 'photography') {
        renderInspector(nodes[activeNodeIdx]);
      }
    })
    .catch(function () {});

  /* ---------------------------------------------------------
     6. Inspector Renderer
     --------------------------------------------------------- */
  var activeNodeIdx = -1;
  var activeCat = 'all';

  function renderInspector(node) {
    var item = node.item;
    insKicker.textContent = item.kicker;

    if (item.cat === 'work') {
      var tagsHtml = item.tags.map(function (t) { return '<span>' + t + '</span>'; }).join('');
      var specsHtml = item.specs.map(function (s) { return '<div><span>' + s[0] + '</span><b>' + s[1] + '</b></div>'; }).join('');
      insBody.innerHTML =
        '<div class="ins-cover"><img src="' + item.cover + '" alt="' + item.label + '" /><span class="ins-cover-badge"><i></i>ONLINE</span></div>' +
        '<h2 class="ins-title">' + item.label + '</h2>' +
        '<p class="ins-en">' + item.en + '</p>' +
        '<div class="ins-tags">' + tagsHtml + '</div>' +
        '<p class="ins-desc">' + item.desc + '</p>' +
        '<div class="ins-specs">' + specsHtml + '</div>' +
        '<div class="ins-actions"><a class="btn btn-gold" href="' + item.url + '" target="_blank" rel="noopener noreferrer">' + item.cta + ' ↗</a></div>';
    } else if (item.cat === 'photo') {
      var thumbs = galleryPhotos.slice(0, 6).map(function (p, i) {
        return '<button class="ins-photo-thumb" type="button" data-lb-idx="' + i + '" aria-label="放大查看照片 ' + (i + 1) + '">' +
          '<img src="gallery/' + encodeURIComponent(p.file) + '" loading="lazy" alt="" /></button>';
      }).join('');
      insBody.innerHTML =
        '<h2 class="ins-title">' + item.label + '</h2>' +
        '<p class="ins-en">' + (galleryPhotos.length ? galleryPhotos.length + ' ARCHIVED FRAMES' : item.en) + '</p>' +
        '<p class="ins-desc">' + item.desc + '</p>' +
        (thumbs ? '<div class="ins-photo-grid">' + thumbs + '</div>' : '') +
        '<div class="ins-actions">' +
          '<a class="btn btn-gold" href="gallery.html">进入完整画廊 ↗</a>' +
          '<a class="btn btn-glass" href="upload.html">上传管理</a>' +
        '</div>';
      insBody.querySelectorAll('[data-lb-idx]').forEach(function (btn) {
        btn.addEventListener('click', function () { openPhotoLb(Number(btn.getAttribute('data-lb-idx'))); });
      });
    } else if (item.cat === 'tool') {
      var toolChips = nodes.filter(function (nd) { return nd.item.cat === 'tool'; }).map(function (nd) {
        var curCls = nd.item.id === item.id ? ' is-current' : '';
        return '<button class="ins-tool-chip' + curCls + '" type="button" data-jump-idx="' + nd.idx + '">' + nd.item.label + '</button>';
      }).join('');
      insBody.innerHTML =
        '<div class="ins-tool-hero"><span class="ins-tool-glyph">' + item.monogram + '</span><div><h2 class="ins-title">' + item.label + '</h2><p class="ins-en">' + item.en + '</p></div></div>' +
        '<div class="ins-tags"><span>' + item.badge + '</span><span>' + item.sub + '</span></div>' +
        '<p class="ins-desc">' + item.desc + '</p>' +
        '<div class="ins-actions"><a class="btn btn-gold" href="' + item.url + '" target="_blank" rel="noopener noreferrer">访问网站 ↗</a></div>' +
        '<div class="ins-tool-chips">' + toolChips + '</div>';
      insBody.querySelectorAll('[data-jump-idx]').forEach(function (btn) {
        btn.addEventListener('click', function () { selectNode(Number(btn.getAttribute('data-jump-idx'))); });
      });
    } else if (item.cat === 'profile') {
      var pSpecs = item.specs.map(function (s) { return '<div><span>' + s[0] + '</span><b>' + s[1] + '</b></div>'; }).join('');
      insBody.innerHTML =
        '<h2 class="ins-title">' + item.label + '</h2>' +
        '<p class="ins-en">' + item.en + '</p>' +
        '<blockquote class="ins-quote">' + item.quote + '</blockquote>' +
        '<p class="ins-desc">' + item.desc + '</p>' +
        '<div class="ins-specs">' + pSpecs + '</div>' +
        '<div class="ins-actions">' +
          '<a class="btn btn-gold" href="https://github.com/qyx2007fk" target="_blank" rel="noopener noreferrer">GitHub ↗</a>' +
          '<a class="btn btn-glass" href="https://space.bilibili.com/495846524" target="_blank" rel="noopener noreferrer">Bilibili ↗</a>' +
        '</div>';
    } else if (item.cat === 'contact') {
      insBody.innerHTML =
        '<h2 class="ins-title">' + item.label + '</h2>' +
        '<p class="ins-en">' + item.en + '</p>' +
        '<p class="ins-desc">' + item.desc + '</p>' +
        '<div class="ins-specs"><div><span>GitHub</span><b>@qyx2007fk</b></div><div><span>QQ</span><b>1545648604</b></div></div>' +
        '<div class="ins-actions">' +
          '<button class="btn btn-gold" type="button" id="insCopyQQ">复制 QQ 1545648604</button>' +
          '<a class="btn btn-glass" href="https://github.com/qyx2007fk" target="_blank" rel="noopener noreferrer">GitHub ↗</a>' +
          '<a class="btn btn-glass" href="https://space.bilibili.com/495846524" target="_blank" rel="noopener noreferrer">Bilibili ↗</a>' +
          '<button class="btn btn-glass" type="button" id="insCopyLink">复制本站链接</button>' +
        '</div>';
      var cqq = document.getElementById('insCopyQQ');
      var clink = document.getElementById('insCopyLink');
      if (cqq) cqq.addEventListener('click', function () { if (window.QYX) window.QYX.copy('1545648604', '已复制 QQ 号：1545648604'); });
      if (clink) clink.addEventListener('click', function () { if (window.QYX) window.QYX.copy(window.location.href.split('#')[0], '已复制本站链接'); });
    }
  }

  /* ---------------------------------------------------------
     7. Gravity Pulse Physics + Orbit Catcher Mini-Game State
     --------------------------------------------------------- */
  var pulses = [];      // { x, y, r, maxR, alpha, color }
  var sparks = [];      // { x, y, vx, vy, life, color }
  var popups = [];      // { x, y, text, life, color }
  var radialForce = 0;  // Elastic 3D vertex blast & spring recoil
  var radialVel = 0;

  function triggerGravityPulse(px, py, strong) {
    var pal = PALETTES[paletteIdx];
    pulses.push({ x: px, y: py, r: 8, maxR: strong ? 240 : 145, alpha: 0.95, color: pal.bright });
    radialVel += strong ? 0.085 : 0.048;
    velY += strong ? 0.018 : 0.008;
    playPulseSound();
  }

  // Orbit Catcher Mini-Game
  var playMode = false;
  var gmScore = 0;
  var gmCombo = 1;
  var gmBest = 0;
  var gmTimeLeft = 30;
  var gmTimerId = 0;
  var gmSpawnTimer = 0;
  var meteors = []; // { x, y, vx, vy, r, color, pts, trail: [] }

  try { gmBest = parseInt(localStorage.getItem('qyx-orbit-best') || '0', 10) || 0; } catch (e) {}
  if (gmBestEl) gmBestEl.textContent = String(gmBest);

  function syncGameHud() {
    if (gmScoreEl) gmScoreEl.textContent = String(gmScore);
    if (gmComboEl) gmComboEl.textContent = '×' + gmCombo;
    if (gmBestEl) gmBestEl.textContent = String(gmBest);
    if (gmTimeEl) gmTimeEl.textContent = gmTimeLeft + 's';
  }

  function spawnMeteor() {
    var cx = W * 0.5, cy = H * 0.5;
    var angle = Math.random() * Math.PI * 2;
    var dist = Math.max(W, H) * 0.46;
    var mx = cx + Math.cos(angle) * dist;
    var my = cy + Math.sin(angle) * dist;
    // Aim slightly tangent to the sphere so it arcs gracefully across the sphere
    var aimAngle = Math.atan2(cy - my, cx - mx) + (Math.random() - 0.5) * 0.55;
    var speed = 2.4 + Math.random() * 2.1;
    var isRare = Math.random() < 0.24;
    var pal = PALETTES[paletteIdx];
    meteors.push({
      x: mx, y: my,
      vx: Math.cos(aimAngle) * speed,
      vy: Math.sin(aimAngle) * speed,
      r: isRare ? 7.5 : 5.5,
      pts: isRare ? 200 : 100,
      color: isRare ? pal.bright : pal.secondary,
      life: 1
    });
  }

  function startPlayMode() {
    if (playMode) return;
    closeInspector();
    playMode = true;
    gmScore = 0;
    gmCombo = 1;
    gmTimeLeft = 30;
    meteors = [];
    appEl.classList.add('is-playing');
    if (gameHud) gameHud.hidden = false;
    if (playModeBtn) playModeBtn.classList.add('is-active');
    if (playModeLabel) playModeLabel.textContent = '退出玩法';
    if (gmTipEl) gmTipEl.textContent = '点击球面释放引力波，捕获飞掠的流星叠加连击！';
    syncGameHud();
    if (!soundEnabled) setSound(true);
    triggerGravityPulse(W * 0.5, H * 0.5, true);
    for (var m = 0; m < 3; m++) spawnMeteor();

    window.clearInterval(gmTimerId);
    gmTimerId = window.setInterval(function () {
      if (!playMode) return;
      gmTimeLeft--;
      syncGameHud();
      if (gmTimeLeft <= 0) {
        finishPlayRound();
      }
    }, 1000);
  }

  function finishPlayRound() {
    window.clearInterval(gmTimerId);
    if (gmScore > gmBest) {
      gmBest = gmScore;
      try { localStorage.setItem('qyx-orbit-best', String(gmBest)); } catch (e) {}
      syncGameHud();
      if (window.QYX) window.QYX.toast('✦ 新纪录！星轨捕手得分：' + gmScore);
    } else if (window.QYX) {
      window.QYX.toast('本局结束 · 得分 ' + gmScore + '（点击球面再来一局）');
    }
    if (gmTipEl) gmTipEl.textContent = '本局得分 ' + gmScore + ' · 点击任意处开始新一轮，或点右上退出';
    playChordSweep();
    gmTimeLeft = 0;
    meteors = [];
  }

  function stopPlayMode() {
    if (!playMode) return;
    playMode = false;
    window.clearInterval(gmTimerId);
    meteors = [];
    appEl.classList.remove('is-playing');
    if (gameHud) gameHud.hidden = true;
    if (playModeBtn) playModeBtn.classList.remove('is-active');
    if (playModeLabel) playModeLabel.textContent = '星轨捕手';
  }

  function handleGameShot(px, py) {
    if (gmTimeLeft <= 0) { startPlayMode(); return; }
    var pal = PALETTES[paletteIdx];
    pulses.push({ x: px, y: py, r: 10, maxR: 92, alpha: 0.95, color: pal.bright });
    radialVel += 0.035;
    var caught = 0;
    for (var i = meteors.length - 1; i >= 0; i--) {
      var m = meteors[i];
      var d = Math.hypot(m.x - px, m.y - py);
      if (d < 84) {
        caught++;
        var gain = m.pts * gmCombo;
        gmScore += gain;
        gmCombo = Math.min(12, gmCombo + 1);
        popups.push({ x: m.x, y: m.y, text: '+' + gain, life: 1, color: m.color });
        for (var sp = 0; sp < 8; sp++) {
          var ang = (Math.PI * 2 * sp) / 8 + Math.random() * 0.4;
          var spd = 1.6 + Math.random() * 2.8;
          sparks.push({ x: m.x, y: m.y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, life: 1, color: m.color });
        }
        meteors.splice(i, 1);
      }
    }
    if (caught > 0) {
      playNoteIdx(gmCombo, 0.075);
      if (gmScore > gmBest) {
        gmBest = gmScore;
        try { localStorage.setItem('qyx-orbit-best', String(gmBest)); } catch (e) {}
      }
      syncGameHud();
    } else {
      gmCombo = 1;
      syncGameHud();
      playTone(170, 0.14, 0.03, 'sine');
    }
  }

  if (playModeBtn) playModeBtn.addEventListener('click', function () { if (playMode) stopPlayMode(); else startPlayMode(); });
  if (gmExitBtn) gmExitBtn.addEventListener('click', stopPlayMode);

  /* ---------------------------------------------------------
     8. Camera Controls, Warp, Morph & Cached Offscreen Orb
     --------------------------------------------------------- */
  var shapeIdx = 0;
  var autoSpin = true;
  var rotX = 0.14;
  var rotY = -0.16;
  var velX = 0;
  var velY = 0.0022;
  var zoom = 1.0;
  var targetZoom = 1.0;
  var focusActive = false;
  var targetRotX = 0;
  var targetRotY = 0;
  var centerOffsetX = 0;

  var orbCache = document.createElement('canvas');
  var orbCacheRadius = 0;
  var orbCacheKey = '';

  function buildOrbCache(rad, isLight) {
    var size = Math.ceil(rad * 2.6);
    if (size < 32) return;
    var pal = PALETTES[paletteIdx];
    orbCache.width = size;
    orbCache.height = size;
    orbCacheRadius = rad;
    orbCacheKey = (isLight ? 'L' : 'D') + paletteIdx;
    var octx = orbCache.getContext('2d');
    var c = size * 0.5;

    var outer = octx.createRadialGradient(c, c, rad * 0.82, c, c, rad * 1.28);
    outer.addColorStop(0, isLight ? 'rgba(30,58,138,0.08)' : pal.aura);
    outer.addColorStop(0.55, isLight ? 'rgba(180,146,86,0.04)' : pal.ringA);
    outer.addColorStop(1, 'rgba(0,0,0,0)');
    octx.fillStyle = outer;
    octx.beginPath();
    octx.arc(c, c, rad * 1.28, 0, Math.PI * 2);
    octx.fill();

    var body = octx.createRadialGradient(c - rad * 0.34, c - rad * 0.36, rad * 0.06, c, c, rad * 1.02);
    if (isLight) {
      body.addColorStop(0, 'rgba(255,255,255,0.94)');
      body.addColorStop(0.6, 'rgba(232,236,246,0.56)');
      body.addColorStop(1, 'rgba(160,174,204,0.18)');
    } else {
      body.addColorStop(0, 'rgba(34,42,66,0.58)');
      body.addColorStop(0.48, 'rgba(10,13,22,0.74)');
      body.addColorStop(0.88, 'rgba(24,32,54,0.56)');
      body.addColorStop(1, pal.ringA);
    }
    octx.fillStyle = body;
    octx.beginPath();
    octx.arc(c, c, rad, 0, Math.PI * 2);
    octx.fill();

    var rim = octx.createLinearGradient(c - rad, c - rad, c + rad, c + rad);
    rim.addColorStop(0, isLight ? 'rgba(255,255,255,0.95)' : pal.orbRimA);
    rim.addColorStop(0.5, pal.orbRimB);
    rim.addColorStop(1, pal.ringB);
    octx.strokeStyle = rim;
    octx.lineWidth = 1.4;
    octx.beginPath();
    octx.arc(c, c, rad, 0, Math.PI * 2);
    octx.stroke();
  }

  function angleShortestDiff(from, to) {
    var d = (to - from) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  function focusOnPoint(pt) {
    var x = pt[0], y = pt[1], z = pt[2];
    var desiredY = Math.atan2(-x, z);
    var zAfterY = Math.sqrt(x * x + z * z);
    var desiredX = Math.atan2(y, zAfterY);
    targetRotY = rotY + angleShortestDiff(rotY, desiredY);
    targetRotX = Math.max(-1.12, Math.min(1.12, desiredX));
    focusActive = true;
    velX = 0;
    velY = 0;
  }

  function selectNode(idx) {
    if (idx < 0 || idx >= nodes.length) return;
    if (playMode) stopPlayMode();
    activeNodeIdx = idx;
    markExplored(nodes[idx].item.id);
    nodes.forEach(function (n, i) { n.el.classList.toggle('is-active', i === idx); });
    railBtns.forEach(function (b) { b.classList.toggle('is-active', b.getAttribute('data-focus-id') === nodes[idx].item.id); });
    renderInspector(nodes[idx]);
    inspector.hidden = false;
    appEl.classList.add('is-inspecting');
    focusOnPoint(nodes[idx].targets[shapeIdx]);
  }

  function closeInspector() {
    activeNodeIdx = -1;
    nodes.forEach(function (n) { n.el.classList.remove('is-active'); });
    railBtns.forEach(function (b) { b.classList.remove('is-active'); });
    inspector.hidden = true;
    appEl.classList.remove('is-inspecting');
    focusActive = false;
  }

  function stepNode(delta) {
    var pool = activeCat === 'all' ? nodes : nodes.filter(function (n) { return n.item.cat === activeCat; });
    if (!pool.length) return;
    var curPos = pool.findIndex(function (n) { return n.idx === activeNodeIdx; });
    var nextNode = pool[(curPos + delta + pool.length) % pool.length];
    playNoteIdx(nextNode.idx, 0.05);
    selectNode(nextNode.idx);
  }

  function randomWarp() {
    var unseen = nodes.filter(function (n) { return !exploredSet[n.item.id] && n.idx !== activeNodeIdx; });
    var pool = unseen.length ? unseen : nodes.filter(function (n) { return n.idx !== activeNodeIdx; });
    var pick = pool[Math.floor(Math.random() * pool.length)];
    if (!pick) return;
    triggerGravityPulse(W * 0.5 + centerOffsetX, H * 0.5, false);
    rotY += 1.4; // Dramatic warp spin before locking onto target
    selectNode(pick.idx);
    if (window.QYX) window.QYX.toast('✦ 已跃迁至：' + pick.item.label);
  }

  if (insClose) insClose.addEventListener('click', closeInspector);
  if (insPrev) insPrev.addEventListener('click', function () { stepNode(-1); });
  if (insNext) insNext.addEventListener('click', function () { stepNode(1); });
  if (warpBtn) warpBtn.addEventListener('click', randomWarp);

  railBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var id = btn.getAttribute('data-focus-id');
      var nd = nodes.find(function (n) { return n.item.id === id; });
      if (nd) { playNoteIdx(nd.idx, 0.05); selectNode(nd.idx); }
    });
  });

  function setCategory(cat) {
    activeCat = cat;
    dockBtns.forEach(function (b) { b.classList.toggle('is-active', b.getAttribute('data-cat') === cat); });
    if (cat === 'all') { closeInspector(); return; }
    var first = nodes.find(function (n) { return n.item.cat === cat; });
    if (first) { playNoteIdx(first.idx, 0.05); selectNode(first.idx); }
  }

  dockBtns.forEach(function (btn) {
    btn.addEventListener('click', function () { setCategory(btn.getAttribute('data-cat') || 'all'); });
  });

  function morphShape() {
    shapeIdx = (shapeIdx + 1) % SHAPE_NAMES.length;
    if (morphLabel) morphLabel.textContent = SHAPE_NAMES[shapeIdx];
    playChordSweep();
    radialVel += 0.04;
    if (activeNodeIdx !== -1) focusOnPoint(nodes[activeNodeIdx].targets[shapeIdx]);
    else { velY += 0.024; velX += 0.007; }
    if (window.QYX) window.QYX.toast('✦ 模型形态：' + SHAPE_NAMES[shapeIdx]);
  }
  if (morphBtn) morphBtn.addEventListener('click', morphShape);
  if (pulseBtn) pulseBtn.addEventListener('click', function () { triggerGravityPulse(W * 0.5 + centerOffsetX, H * 0.5, true); });

  if (spinToggle) {
    spinToggle.addEventListener('click', function () {
      autoSpin = !autoSpin;
      var ip = spinToggle.querySelector('.icon-pause');
      var il = spinToggle.querySelector('.icon-play');
      if (ip) ip.hidden = !autoSpin;
      if (il) il.hidden = autoSpin;
    });
  }
  if (zoomInBtn) zoomInBtn.addEventListener('click', function () { targetZoom = Math.min(1.38, targetZoom + 0.14); });
  if (zoomOutBtn) zoomOutBtn.addEventListener('click', function () { targetZoom = Math.max(0.76, targetZoom - 0.14); });

  if (brandReset) {
    brandReset.addEventListener('click', function (e) {
      e.preventDefault();
      if (playMode) stopPlayMode();
      setCategory('all');
      targetZoom = 1.0;
      focusActive = false;
      autoSpin = true;
      velY = 0.003;
      velX = 0;
    });
  }

  /* ---------------------------------------------------------
     9. Pointer Drag, Double-Click Pulse, Wheel Zoom & Keys
     --------------------------------------------------------- */
  var dragging = false, moved = false, lastX = 0, lastY = 0;

  viewport.addEventListener('pointerdown', function (e) {
    if (playMode) {
      handleGameShot(e.clientX, e.clientY);
      return;
    }
    if (e.target.closest('.s-node')) return;
    dragging = true;
    moved = false;
    focusActive = false;
    lastX = e.clientX;
    lastY = e.clientY;
    viewport.classList.add('is-dragging');
    if (viewport.setPointerCapture) viewport.setPointerCapture(e.pointerId);
  });

  viewport.addEventListener('pointermove', function (e) {
    if (!dragging) return;
    var dx = e.clientX - lastX;
    var dy = e.clientY - lastY;
    if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
    lastX = e.clientX;
    lastY = e.clientY;
    velY = dx * 0.0052;
    velX = -dy * 0.0052;
    rotY += velY;
    rotX = Math.max(-1.3, Math.min(1.3, rotX + velX));
  });

  viewport.addEventListener('pointerup', function () {
    if (!dragging) return;
    dragging = false;
    viewport.classList.remove('is-dragging');
    if (!moved && activeNodeIdx !== -1) closeInspector();
  });

  viewport.addEventListener('dblclick', function (e) {
    if (playMode || e.target.closest('.s-node')) return;
    triggerGravityPulse(e.clientX, e.clientY, true);
  });

  viewport.addEventListener('wheel', function (e) {
    e.preventDefault();
    targetZoom = Math.max(0.76, Math.min(1.38, targetZoom - e.deltaY * 0.00055));
  }, { passive: false });

  window.addEventListener('keydown', function (e) {
    if (lbEl && !lbEl.hidden) {
      if (e.key === 'Escape') closePhotoLb();
      else if (e.key === 'ArrowLeft') openPhotoLb(lbIndex - 1);
      else if (e.key === 'ArrowRight') openPhotoLb(lbIndex + 1);
      return;
    }
    var cmdk = document.getElementById('cmdkModal');
    if (cmdk && !cmdk.hidden) return;
    if (e.key === 'Escape') {
      if (playMode) stopPlayMode();
      else if (activeNodeIdx !== -1) closeInspector();
    } else if (e.code === 'Space' && !e.target.closest('input, textarea, button')) {
      e.preventDefault();
      triggerGravityPulse(W * 0.5 + centerOffsetX, H * 0.5, true);
    } else if (e.key === 'ArrowRight' && activeNodeIdx !== -1) stepNode(1);
    else if (e.key === 'ArrowLeft' && activeNodeIdx !== -1) stepNode(-1);
  });

  /* ---------------------------------------------------------
     10. Batched 60–120 FPS Render Loop
     --------------------------------------------------------- */
  var W = 0, H = 0, dpr = 1;
  var raf = 0;
  var frameCount = 0;

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    orbCacheRadius = 0;
  }
  window.addEventListener('resize', resize, { passive: true });
  resize();

  function drawOrbitalRing(cx, cy, radius, tiltX, tiltZ, pulseAngle, strokeCol, pulseCol) {
    var steps = 56;
    var rRing = radius * 1.26;
    var cosTX = Math.cos(tiltX), sinTX = Math.sin(tiltX);
    var cosTZ = Math.cos(tiltZ), sinTZ = Math.sin(tiltZ);

    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (var s = 0; s <= steps; s++) {
      var a = (s / steps) * Math.PI * 2;
      var rx = Math.cos(a) * rRing;
      var rz = Math.sin(a) * rRing;
      var y1 = -rz * sinTX;
      var z1 = rz * cosTX;
      var x2 = rx * cosTZ - y1 * sinTZ;
      var y2 = rx * sinTZ + y1 * cosTZ;
      var persp = 3.2 / (3.2 - z1 / radius);
      var px = cx + x2 * persp;
      var py = cy + y2 * persp;
      if (s === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();

    var prx = Math.cos(pulseAngle) * rRing, prz = Math.sin(pulseAngle) * rRing;
    var py1 = -prz * sinTX, pz1 = prz * cosTX;
    var px2 = prx * cosTZ - py1 * sinTZ, py2 = prx * sinTZ + py1 * cosTZ;
    var pp = 3.2 / (3.2 - pz1 / radius);
    ctx.fillStyle = pulseCol;
    ctx.beginPath();
    ctx.arc(cx + px2 * pp, cy + py2 * pp, 2.5 * pp, 0, Math.PI * 2);
    ctx.fill();
  }

  function render(ts) {
    frameCount++;
    ctx.clearRect(0, 0, W, H);
    var isLight = root.dataset.theme === 'light';
    var pal = PALETTES[paletteIdx];
    var cacheKey = (isLight ? 'L' : 'D') + paletteIdx;

    // Elastic spring recoil for Gravity Pulse
    radialVel += -radialForce * 0.14;
    radialVel *= 0.84;
    radialForce += radialVel;

    zoom += (targetZoom - zoom) * 0.085;
    var idleOffset = (W > 1100 && !playMode) ? Math.min(W * 0.095, 118) : 0;
    var inspectOffset = W > 820 ? -Math.min(W * 0.16, 205) : 0;
    var targetShift = playMode ? 0 : (activeNodeIdx !== -1 ? inspectOffset : idleOffset);
    centerOffsetX += (targetShift - centerOffsetX) * 0.085;

    if (focusActive) {
      rotY += (targetRotY - rotY) * 0.095;
      rotX += (targetRotX - rotX) * 0.095;
    } else if (!dragging) {
      velX *= 0.93;
      var cruise = autoSpin ? (playMode ? 0.0055 : 0.0022) : 0;
      velY += (cruise - velY) * 0.035;
      rotY += velY;
      rotX = Math.max(-1.22, Math.min(1.22, rotX + velX));
    }

    var cx = W * 0.5 + centerOffsetX;
    var cy = H * 0.5 - (W <= 820 && activeNodeIdx !== -1 ? H * 0.15 : 0);
    var radius = Math.min(W, H) * (W <= 820 ? 0.34 : 0.315) * zoom * (1 + radialForce * 0.45);
    var cosX = Math.cos(rotX), sinX = Math.sin(rotX);
    var cosY = Math.cos(rotY), sinY = Math.sin(rotY);

    // 1. Batched ambient deep-space parallax dust
    ctx.fillStyle = isLight ? 'rgba(15,23,42,0.16)' : 'rgba(216,228,255,0.24)';
    ctx.beginPath();
    for (var s = 0; s < 48; s++) {
      var bx = ((bgStars[s * 3] * W - rotY * 22 * bgStars[s * 3 + 2]) % W + W) % W;
      var by = ((bgStars[s * 3 + 1] * H + rotX * 18 * bgStars[s * 3 + 2]) % H + H) % H;
      var br = bgStars[s * 3 + 2];
      ctx.moveTo(bx + br, by);
      ctx.arc(bx, by, br, 0, Math.PI * 2);
    }
    ctx.fill();

    // 2. Cached Volumetric Fresnel Glass Orb + Dual Orbital Rings
    if (shapeIdx === 0) {
      var roundedRad = Math.round(radius);
      if (Math.abs(roundedRad - orbCacheRadius) > 4 || orbCacheKey !== cacheKey) {
        buildOrbCache(roundedRad, isLight);
      }
      if (orbCache.width > 0) {
        var half = orbCache.width * 0.5;
        ctx.drawImage(orbCache, cx - half, cy - half);
      }
      var tSec = (ts || 0) * 0.0006;
      drawOrbitalRing(cx, cy, radius, 1.16 + rotX * 0.2, 0.36, tSec, pal.ringA, pal.pulseA);
      drawOrbitalRing(cx, cy, radius * 1.07, -1.08 + rotX * 0.18, -0.44, -tSec * 0.78 + 2.1, pal.ringB, pal.pulseB);
    }

    // 3. Project 168 geodesic vertices (with elastic radial shockwave expansion)
    var tMesh = meshT[shapeIdx];
    var blast = 1 + radialForce * 0.9;
    for (var i = 0; i < MESH_COUNT; i++) {
      var i3 = i * 3;
      meshC[i3] += (tMesh[i3] - meshC[i3]) * 0.08;
      meshC[i3 + 1] += (tMesh[i3 + 1] - meshC[i3 + 1]) * 0.08;
      meshC[i3 + 2] += (tMesh[i3 + 2] - meshC[i3 + 2]) * 0.08;

      var x = meshC[i3] * blast, y = meshC[i3 + 1] * blast, z = meshC[i3 + 2] * blast;
      var x1 = x * cosY + z * sinY;
      var z1 = -x * sinY + z * cosY;
      var y2 = y * cosX - z1 * sinX;
      var z2 = y * sinX + z1 * cosX;
      var p = 3.15 / (3.15 - z2);
      projX[i] = cx + x1 * radius * p;
      projY[i] = cy + y2 * radius * p;
      projZ[i] = z2;
    }

    // 4. Batched Edges (2 draw calls total)
    ctx.lineWidth = 0.75;
    ctx.strokeStyle = isLight ? 'rgba(15,23,42,0.06)' : 'rgba(196,214,255,0.065)';
    ctx.beginPath();
    for (var e = 0; e < meshEdges.length; e += 2) {
      var ea = meshEdges[e], eb = meshEdges[e + 1];
      if (projZ[ea] + projZ[eb] <= 0) { ctx.moveTo(projX[ea], projY[ea]); ctx.lineTo(projX[eb], projY[eb]); }
    }
    ctx.stroke();

    ctx.strokeStyle = isLight ? 'rgba(15,23,42,0.16)' : 'rgba(214,226,255,0.2)';
    ctx.beginPath();
    for (var e2 = 0; e2 < meshEdges.length; e2 += 2) {
      var fa = meshEdges[e2], fb = meshEdges[e2 + 1];
      if (projZ[fa] + projZ[fb] > 0) { ctx.moveTo(projX[fa], projY[fa]); ctx.lineTo(projX[fb], projY[fb]); }
    }
    ctx.stroke();

    // 5. Batched Vertices (2 draw calls total)
    ctx.fillStyle = isLight ? 'rgba(15,23,42,0.18)' : 'rgba(198,214,255,0.2)';
    ctx.beginPath();
    for (var v = 0; v < MESH_COUNT; v++) {
      if (projZ[v] <= 0) { ctx.moveTo(projX[v] + 1.1, projY[v]); ctx.arc(projX[v], projY[v], 1.1, 0, Math.PI * 2); }
    }
    ctx.fill();

    ctx.fillStyle = isLight ? 'rgba(15,23,42,0.52)' : pal.bright;
    ctx.globalAlpha = 0.65;
    ctx.beginPath();
    for (var v2 = 0; v2 < MESH_COUNT; v2++) {
      if (projZ[v2] > 0) { ctx.moveTo(projX[v2] + 1.65, projY[v2]); ctx.arc(projX[v2], projY[v2], 1.65, 0, Math.PI * 2); }
    }
    ctx.fill();
    ctx.globalAlpha = 1;

    // 6. Project Content Nodes + Constellation Arcs
    for (var ni = 0; ni < nodes.length; ni++) {
      var nd = nodes[ni];
      var nt = nd.targets[shapeIdx];
      nd.pos[0] += (nt[0] - nd.pos[0]) * 0.085;
      nd.pos[1] += (nt[1] - nd.pos[1]) * 0.085;
      nd.pos[2] += (nt[2] - nd.pos[2]) * 0.085;

      var nx = nd.pos[0] * blast, ny = nd.pos[1] * blast, nz = nd.pos[2] * blast;
      var nx1 = nx * cosY + nz * sinY;
      var nz1 = -nx * sinY + nz * cosY;
      var ny2 = ny * cosX - nz1 * sinX;
      var nz2 = ny * sinX + nz1 * cosX;
      var np = 3.15 / (3.15 - nz2);
      nd.sx = cx + nx1 * radius * np;
      nd.sy = cy + ny2 * radius * np;
      nd.sz = nz2;
    }

    if (!playMode) {
      ctx.strokeStyle = pal.ringA;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      var prevArc = null;
      for (var c = 0; c < nodes.length; c++) {
        var cn = nodes[c];
        var inArc = activeCat === 'all' ? cn.item.tier === 'hero' : cn.item.cat === activeCat;
        if (!inArc || cn.sz < -0.35) continue;
        if (prevArc) { ctx.moveTo(prevArc.sx, prevArc.sy); ctx.lineTo(cn.sx, cn.sy); }
        prevArc = cn;
      }
      ctx.stroke();

      if (activeNodeIdx !== -1) {
        var sel = nodes[activeNodeIdx];
        ctx.strokeStyle = pal.primary;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(sel.sx, sel.sy, 26, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = pal.ringA;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(sel.sx, sel.sy);
        ctx.stroke();
      }

      for (var k = 0; k < nodes.length; k++) {
        var node = nodes[k];
        var zNorm = (node.sz + 1.15) * 0.435;
        var isBack = node.sz < -0.15;
        var matchesCat = activeCat === 'all' || node.item.cat === activeCat;
        var isSelected = k === activeNodeIdx;

        var opacity = isSelected ? 1 : (isBack ? Math.max(0.1, zNorm * 0.3) : Math.min(1, 0.44 + zNorm * 0.62));
        if (!matchesCat && !isSelected) opacity *= 0.2;
        var sc = isSelected ? 1.06 : (0.72 + zNorm * 0.32);

        node.el.style.transform = 'translate3d(' + (node.sx | 0) + 'px,' + (node.sy | 0) + 'px,0) translate(-50%,-50%) scale(' + sc.toFixed(3) + ')';
        node.el.style.opacity = opacity.toFixed(2);

        var zInt = (100 + node.sz * 100) | 0;
        if (zInt !== node.lastZ) { node.lastZ = zInt; node.el.style.zIndex = String(zInt); }
        var backFlag = isBack && !isSelected;
        if (backFlag !== node.lastBack) { node.lastBack = backFlag; node.el.classList.toggle('is-back', backFlag); }
        var dimFlag = !matchesCat && !isSelected;
        if (dimFlag !== node.lastDim) { node.lastDim = dimFlag; node.el.classList.toggle('is-dimmed', dimFlag); }
      }
    }

    // 7. Orbit Catcher Mini-Game Meteors
    if (playMode && gmTimeLeft > 0) {
      gmSpawnTimer++;
      if (gmSpawnTimer >= 36 && meteors.length < 7) {
        gmSpawnTimer = 0;
        spawnMeteor();
      }
      for (var mi = meteors.length - 1; mi >= 0; mi--) {
        var m = meteors[mi];
        m.x += m.vx;
        m.y += m.vy;
        if (m.x < -80 || m.x > W + 80 || m.y < -80 || m.y > H + 80) {
          meteors.splice(mi, 1);
          continue;
        }
        // Meteor tail
        ctx.strokeStyle = m.color;
        ctx.lineWidth = 2;
        ctx.globalAlpha = 0.55;
        ctx.beginPath();
        ctx.moveTo(m.x, m.y);
        ctx.lineTo(m.x - m.vx * 11, m.y - m.vy * 11);
        ctx.stroke();
        // Luminous core + ring
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r * 0.65, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = m.color;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r * 1.85, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // 8. Expanding Gravity Shockwave Pulses, Sparks & Score Popups
    for (var pi = pulses.length - 1; pi >= 0; pi--) {
      var pl = pulses[pi];
      pl.r += (pl.maxR - pl.r) * 0.14 + 2.2;
      pl.alpha *= 0.91;
      if (pl.alpha < 0.03 || pl.r >= pl.maxR) { pulses.splice(pi, 1); continue; }
      ctx.strokeStyle = pl.color;
      ctx.globalAlpha = pl.alpha;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(pl.x, pl.y, pl.r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    for (var ski = sparks.length - 1; ski >= 0; ski--) {
      var sp = sparks[ski];
      sp.x += sp.vx; sp.y += sp.vy; sp.vx *= 0.94; sp.vy *= 0.94; sp.life -= 0.035;
      if (sp.life <= 0) { sparks.splice(ski, 1); continue; }
      ctx.fillStyle = sp.color;
      ctx.globalAlpha = sp.life;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    if (popups.length) {
      ctx.font = '600 13px "SF Mono", ui-monospace, monospace';
      ctx.textAlign = 'center';
      for (var ppi = popups.length - 1; ppi >= 0; ppi--) {
        var pp = popups[ppi];
        pp.y -= 1.1;
        pp.life -= 0.024;
        if (pp.life <= 0) { popups.splice(ppi, 1); continue; }
        ctx.fillStyle = pp.color;
        ctx.globalAlpha = pp.life;
        ctx.fillText(pp.text, pp.x, pp.y);
      }
      ctx.globalAlpha = 1;
    }

    // 9. Throttled Telemetry Readout (~5Hz)
    if (telemetryEl && (frameCount % 12 === 0)) {
      var latDeg = Math.round((rotX * 180) / Math.PI);
      var lonDeg = Math.round((((rotY * 180) / Math.PI) % 360 + 360) % 360);
      telemetryEl.textContent = 'LAT ' + latDeg + '° · LON ' + String(lonDeg).padStart(3, '0') + '° · ' + Math.round(zoom * 100) + '%';
    }

    raf = window.requestAnimationFrame(render);
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) window.cancelAnimationFrame(raf);
    else raf = window.requestAnimationFrame(render);
  });

  raf = window.requestAnimationFrame(render);

  /* ---------------------------------------------------------
     11. Sphere-Connected Command Palette (⌘K)
     --------------------------------------------------------- */
  (function sphereCmdK() {
    var modal = document.getElementById('cmdkModal');
    var input = document.getElementById('cmdkInput');
    var listEl = document.getElementById('cmdkList');
    var openBtn = document.getElementById('cmdkOpen');
    if (!modal || !input || !listEl) return;

    var commands = nodes.map(function (n) {
      return {
        title: n.item.label + (n.item.en ? ' · ' + n.item.en : ''),
        sub: n.item.desc ? n.item.desc.slice(0, 42) : n.item.sub,
        tag: n.item.cat.toUpperCase(),
        run: function () { selectNode(n.idx); }
      };
    }).concat([
      { title: '开启「星轨捕手」3D 流星捕获玩法', sub: '30 秒引力波捕获流星、连击加分与最高分记录', tag: 'PLAY', run: startPlayMode },
      { title: '随机星际跃迁 (WARP)', sub: '随机定位到一个未探索的球面节点', tag: 'WARP', run: randomWarp },
      { title: '释放引力脉冲冲击波 (Space)', sub: '让整颗 3D 球体弹性炸裂并回弹', tag: 'PULSE', run: function () { triggerGravityPulse(W * 0.5 + centerOffsetX, H * 0.5, true); } },
      { title: '切换 3D 空间模型形态 (球体 / 圆环 / 螺旋 / 银河)', sub: '全部 16 个节点同步实时形变', tag: '3D', run: morphShape },
      { title: '切换球体光谱配色', sub: '香槟曜石 / 冰蓝星际 / 翡翠极光 / 赤金熔岩', tag: 'SKIN', run: function () { applyPalette(paletteIdx + 1); } },
      { title: '开启 / 关闭空间五声音阶合成音效', sub: '纯 Web Audio 实时合成玻璃琴音', tag: 'AUDIO', run: function () { setSound(!soundEnabled); } },
      { title: '切换深色 / 浅色外观', sub: '曜石黑 / 铂金浅色', tag: 'THEME', run: function () { if (window.QYX) window.QYX.toggleTheme(); } },
      { title: '进入完整摄影画廊页面', sub: '独立瀑布流画廊 + 多列视图', tag: 'PAGE', run: function () { window.location.href = 'gallery.html'; } },
      { title: '复制 QQ 号 (1545648604)', sub: '一键复制到剪贴板', tag: 'COPY', run: function () { if (window.QYX) window.QYX.copy('1545648604', '已复制 QQ 号：1545648604'); } }
    ]);

    var filtered = commands.slice();
    var sel = 0;

    function renderList() {
      var q = input.value.trim().toLowerCase();
      filtered = !q ? commands.slice() : commands.filter(function (c) {
        return (c.title + ' ' + c.sub + ' ' + c.tag).toLowerCase().indexOf(q) !== -1;
      });
      sel = 0;
      listEl.innerHTML = '';
      if (!filtered.length) { listEl.innerHTML = '<p class="cmdk-empty">未找到匹配的球体节点或指令</p>'; return; }
      var f = document.createDocumentFragment();
      filtered.forEach(function (cmd, idx) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'cmdk-item' + (idx === 0 ? ' is-selected' : '');
        b.innerHTML =
          '<span class="cmdk-item-main"><span class="cmdk-item-title">' + cmd.title + '</span><span class="cmdk-item-sub">' + cmd.sub + '</span></span>' +
          '<span class="cmdk-item-tag">' + cmd.tag + '</span>';
        b.addEventListener('mouseenter', function () { setSel(idx); });
        b.addEventListener('click', function () { exec(idx); });
        f.appendChild(b);
      });
      listEl.appendChild(f);
    }

    function setSel(i) {
      if (!filtered.length) return;
      sel = (i + filtered.length) % filtered.length;
      listEl.querySelectorAll('.cmdk-item').forEach(function (n, idx) {
        n.classList.toggle('is-selected', idx === sel);
        if (idx === sel) n.scrollIntoView({ block: 'nearest' });
      });
    }
    function exec(i) { var c = filtered[i]; close(); if (c && c.run) c.run(); }
    function open() { modal.hidden = false; input.value = ''; renderList(); window.setTimeout(function () { input.focus(); }, 10); }
    function close() { modal.hidden = true; }

    if (openBtn) openBtn.addEventListener('click', open);
    modal.addEventListener('click', function (e) { if (e.target === modal) close(); });
    input.addEventListener('input', renderList);

    window.addEventListener('keydown', function (e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (modal.hidden) open(); else close();
        return;
      }
      if (modal.hidden) return;
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); setSel(sel + 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); setSel(sel - 1); }
      else if (e.key === 'Enter') { e.preventDefault(); exec(sel); }
    });
  })();
})();
