/* ============================================================
   QYX — High-FPS Audio-Reactive 3D Sphere Atelier & Playground
   18 Live Nodes · Playlist Player · Web/System Audio FFT ·
   64-Bar Circular Spectrum · 4 Morphing Models · Orbit Catcher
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
  var paletteLabel = document.getElementById('paletteLabel');
  var labelsToggle = document.getElementById('labelsToggle');
  var spinToggle = document.getElementById('spinToggle');
  var spinSpeedEl = document.getElementById('spinSpeed');
  var spinSpeedValEl = document.getElementById('spinSpeedVal');
  var zoomInBtn = document.getElementById('zoomIn');
  var zoomOutBtn = document.getElementById('zoomOut');
  var telemetryEl = document.getElementById('telemetryReadout');
  var soundToggle = document.getElementById('soundToggle');
  var audioReactBtn = document.getElementById('audioReactBtn');
  var audioReactLabel = document.getElementById('audioReactLabel');
  var playModeBtn = document.getElementById('playModeBtn');
  var playModeLabel = document.getElementById('playModeLabel');
  var warpBtn = document.getElementById('warpBtn');
  var exploreCountEl = document.getElementById('exploreCount');
  var exploreFillEl = document.getElementById('exploreFill');
  var dockBtns = Array.prototype.slice.call(document.querySelectorAll('.dock-btn[data-cat]'));
  var railBtns = Array.prototype.slice.call(document.querySelectorAll('.rail-item[data-focus-id]'));
  var brandReset = document.getElementById('brandReset');

  // Audio & Mini-Player elements
  var audioEl = document.getElementById('siteAudio');
  var miniPlayer = document.getElementById('miniPlayer');
  var mpPlayBtn = document.getElementById('mpPlayBtn');
  var mpNextBtn = document.getElementById('mpNextBtn');
  var mpOpenPlaylist = document.getElementById('mpOpenPlaylist');
  var mpTitle = document.getElementById('mpTitle');
  var mpMode = document.getElementById('mpMode');

  // Right Main-Page Playlist Dock elements
  var musicRail = document.getElementById('musicRail');
  var railTrackName = document.getElementById('railTrackName');
  var railTrackArtist = document.getElementById('railTrackArtist');
  var railPlayBtn = document.getElementById('railPlayBtn');
  var railPrevBtn = document.getElementById('railPrevBtn');
  var railNextBtn = document.getElementById('railNextBtn');
  var railSeek = document.getElementById('railSeek');
  var railCurTime = document.getElementById('railCurTime');
  var railDurTime = document.getElementById('railDurTime');
  var railVol = document.getElementById('railVol');
  var railReactBadge = document.getElementById('railReactBadge');
  var railModeBtn = document.getElementById('railModeBtn');
  var railModeLabel = document.getElementById('railModeLabel');
  var railTrackList = document.getElementById('railTrackList');
  var railPickLocal = document.getElementById('railPickLocal');
  var railLocalAudioInput = document.getElementById('railLocalAudioInput');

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
     0. Web Audio Context, Real-Time FFT Analyser & Synth Engine
     --------------------------------------------------------- */
  var soundEnabled = false;
  var audioCtx = null;
  var analyser = null;
  var freqData = new Uint8Array(128);
  var mediaElSource = null;
  var extStream = null;
  var extSource = null;
  var reactMode = 'web'; // 'web' | 'system' | 'off'

  // Mobile / iOS WebKit Audio Reactivity Support (Real Pre-Computed Envelopes + Zero-FFT Watchdog)
  var isIOS = /iP(ad|hone|od)/i.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1);
  var envFps = 12;
  var trackEnvelopes = {};
  var zeroFftFrames = 0;
  var useEnvelopeFallback = isIOS;

  function decodeB64Bytes(b64) {
    try {
      var bin = window.atob(b64);
      var out = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    } catch (e) { return null; }
  }

  fetch('music/envelopes.json?v=20261214', { cache: 'default' })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (data) {
      if (!data || !data.tracks) return;
      if (data.fps) envFps = Number(data.fps) || 12;
      Object.keys(data.tracks).forEach(function (file) {
        var bytes = decodeB64Bytes(data.tracks[file]);
        if (bytes && bytes.length >= 4) trackEnvelopes[file] = bytes;
      });
    })
    .catch(function () {});

  function fillFreqFromBands(b, lm, m, h, curTime) {
    for (var i = 0; i < 64; i++) {
      var val;
      if (i < 6) val = b;
      else if (i < 16) val = lm;
      else if (i < 38) val = m;
      else val = h;
      var ripple = 0.84 + 0.16 * Math.sin(i * 0.55 + curTime * 5.2);
      freqData[i] = Math.max(0, Math.min(255, Math.round(val * ripple * 255)));
    }
  }

  function sampleTrackFallback(outBands) {
    var curTrack = playlist[currentTrackIdx];
    var t = audioEl ? (audioEl.currentTime || 0) : 0;
    var env = (curTrack && curTrack.file) ? trackEnvelopes[curTrack.file] : null;
    if (env && env.length >= 4) {
      var totalFrames = (env.length >> 2);
      var fPos = Math.max(0, Math.min(totalFrames - 1, t * envFps));
      var i0 = Math.floor(fPos);
      var i1 = Math.min(totalFrames - 1, i0 + 1);
      var frac = fPos - i0;
      var o0 = i0 << 2, o1 = i1 << 2;
      var b  = ((env[o0]     + (env[o1]     - env[o0])     * frac) / 255);
      var lm = ((env[o0 + 1] + (env[o1 + 1] - env[o0 + 1]) * frac) / 255);
      var m  = ((env[o0 + 2] + (env[o1 + 2] - env[o0 + 2]) * frac) / 255);
      var h  = ((env[o0 + 3] + (env[o1 + 3] - env[o0 + 3]) * frac) / 255);
      outBands[0] = Math.min(1, b * 1.08);
      outBands[1] = Math.min(1, lm * 1.12);
      outBands[2] = Math.min(1, m * 1.2);
      outBands[3] = Math.min(1, h * 1.25);
    } else {
      // Smooth time-locked musical fallback for local/unindexed MP3s on iOS
      var beat = Math.pow(0.5 + 0.5 * Math.sin(t * Math.PI * 3.8), 2.4);
      var swell = 0.5 + 0.5 * Math.sin(t * 0.65);
      outBands[0] = Math.min(1, 0.24 + beat * 0.52 + swell * 0.16);
      outBands[1] = Math.min(1, 0.20 + (0.5 + 0.5 * Math.cos(t * 4.4)) * 0.36 + swell * 0.15);
      outBands[2] = Math.min(1, 0.18 + (0.5 + 0.5 * Math.sin(t * 6.3 + 1.1)) * 0.34 + swell * 0.16);
      outBands[3] = Math.min(1, 0.14 + (0.5 + 0.5 * Math.cos(t * 9.7)) * 0.32 + beat * 0.14);
    }
    fillFreqFromBands(outBands[0], outBands[1], outBands[2], outBands[3], t);
  }
  var fallbackBands = new Float32Array(4);

  // Pre-computed audio energy scalars (updated once per frame)
  var audioBass = 0;
  var audioLowMid = 0;
  var audioMid = 0;
  var audioHigh = 0;
  var audioPunch = 0;
  var prevBass = 0;
  var lastBeatAt = 0;
  var coronaAlpha = 0;
  var coronaPhase = 0;
  var WAVE_SEGS = 84;
  var waveCos = new Float32Array(WAVE_SEGS);
  var waveSin = new Float32Array(WAVE_SEGS);
  var waveX = new Float32Array(WAVE_SEGS);
  var waveY = new Float32Array(WAVE_SEGS);
  var auxX = new Float32Array(WAVE_SEGS);
  var auxY = new Float32Array(WAVE_SEGS);
  var aux2X = new Float32Array(WAVE_SEGS);
  var aux2Y = new Float32Array(WAVE_SEGS);
  for (var wti = 0; wti < WAVE_SEGS; wti++) {
    var wAng = (wti / WAVE_SEGS) * Math.PI * 2;
    waveCos[wti] = Math.cos(wAng);
    waveSin[wti] = Math.sin(wAng);
  }

  var PENTATONIC = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99, 880.0, 987.77, 1174.66];

  function ensureAudio() {
    if (!audioCtx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(function () {});
    }
    if (audioCtx && !analyser) {
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.88;
    }
    return audioCtx;
  }

  function connectAudioElement() {
    // On iOS WebKit, createMediaElementSource yields all-zero FFT on streaming <audio> and can silence playback.
    // Let iOS play <audio> natively via AVFoundation while driving visuals from real pre-computed FFT envelopes!
    if (isIOS) return;
    ensureAudio();
    if (!audioCtx || !analyser || !audioEl || mediaElSource) return;
    try {
      mediaElSource = audioCtx.createMediaElementSource(audioEl);
      // Parallel split: direct output to speakers + tap into analyser (analyser NEVER connects to destination -> zero system echo!)
      mediaElSource.connect(audioCtx.destination);
      mediaElSource.connect(analyser);
    } catch (e) {}
  }

  // Unlock Web Audio Context on first mobile touch/click gesture
  function unlockAudioGesture() {
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(function () {});
    }
  }
  window.addEventListener('touchstart', unlockAudioGesture, { passive: true });
  window.addEventListener('pointerdown', unlockAudioGesture, { passive: true });

  function stopExternalCapture() {
    if (extSource) {
      try { extSource.disconnect(); } catch (e) {}
      extSource = null;
    }
    if (extStream) {
      extStream.getTracks().forEach(function (t) { t.stop(); });
      extStream = null;
    }
  }

  function setReactMode(mode) {
    if (mode === 'off') {
      stopExternalCapture();
      reactMode = 'off';
      syncReactUI();
      if (window.QYX) window.QYX.toast('已关闭球体音频响应');
      return;
    }
    if (mode === 'web') {
      stopExternalCapture();
      if (audioEl && audioEl.getAttribute('data-src')) connectAudioElement();
      reactMode = 'web';
      syncReactUI();
      if (window.QYX) window.QYX.toast('✦ 球体已绑定：网页歌单音频');
      return;
    }
    if (mode === 'system') {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
        if (window.QYX) window.QYX.toast('当前浏览器不支持捕获标签页/系统音频，请使用网页歌单播放');
        return;
      }
      ensureAudio();
      navigator.mediaDevices.getDisplayMedia({
        video: { width: 1, height: 1, frameRate: 1 },
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
      }).then(function (stream) {
        var audioTracks = stream.getAudioTracks();
        // Stop dummy video track cleanly if possible, keep audio alive
        stream.getVideoTracks().forEach(function (vt) { vt.stop(); });
        if (!audioTracks.length) {
          if (window.QYX) window.QYX.toast('未勾选「分享音频」，请重新选择并勾选共享音频');
          return;
        }
        stopExternalCapture();
        extStream = new MediaStream(audioTracks);
        extSource = audioCtx.createMediaStreamSource(extStream);
        // Connect ONLY to analyser (NOT destination, to avoid audio echo!)
        extSource.connect(analyser);
        audioTracks[0].addEventListener('ended', function () {
          if (reactMode === 'system') { reactMode = 'web'; syncReactUI(); }
        });
        reactMode = 'system';
        syncReactUI();
        if (window.QYX) window.QYX.toast('✦ 已接入电脑 / 标签页音频，球体将随音乐实时跳动！');
      }).catch(function () {
        if (window.QYX) window.QYX.toast('已取消捕获电脑音频');
      });
      return;
    }
  }

  function syncReactUI() {
    var live = (reactMode === 'system' || (reactMode === 'web' && isTrackPlaying()));
    if (audioReactBtn) audioReactBtn.classList.toggle('is-live', live);
    if (audioReactLabel) {
      audioReactLabel.textContent = reactMode === 'system' ? '系统律动' :
        reactMode === 'off' ? '律动已关' : (isTrackPlaying() ? '网页律动' : '音频响应');
    }
    if (mpMode) {
      mpMode.textContent = reactMode === 'system' ? 'SYS' : 'WEB';
    }
    if (railReactBadge) {
      railReactBadge.textContent = reactMode === 'system' ? 'SYS LIVE' : reactMode === 'off' ? 'OFF' : (isTrackPlaying() ? 'WEB LIVE' : 'WEB');
    }
    if (musicRail) {
      musicRail.querySelectorAll('.react-mode-btn').forEach(function (b) {
        b.classList.toggle('is-active', b.getAttribute('data-react') === reactMode);
      });
    }
    if (activeNodeIdx >= 0 && Array.isArray(nodes) && nodes[activeNodeIdx] && nodes[activeNodeIdx].item.id === 'playlist') {
      var btns = insBody.querySelectorAll('.react-mode-btn');
      btns.forEach(function (b) { b.classList.toggle('is-active', b.getAttribute('data-react') === reactMode); });
      var st = document.getElementById('reactStateBadge');
      if (st) st.textContent = reactMode === 'system' ? 'SYSTEM LIVE' : reactMode === 'off' ? 'OFF' : 'WEB READY';
    }
  }

  if (audioReactBtn) {
    audioReactBtn.addEventListener('click', function () {
      var plNode = nodes.find(function (n) { return n.item.id === 'playlist'; });
      if (plNode) selectNode(plNode.idx);
    });
  }

  // Interactive UI Chime Synth
  function playTone(freq, dur, vol, type, toAnalyser) {
    if (!soundEnabled && !toAnalyser) return;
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
      if (toAnalyser && analyser) {
        gain.connect(analyser);
      }
      osc.start(now);
      osc.stop(now + (dur || 0.36) + 0.03);
    } catch (e) {}
  }

  function playNoteIdx(idx, vol) {
    var f = PENTATONIC[Math.abs(idx) % PENTATONIC.length];
    playTone(f, 0.42, vol || 0.055, 'sine', false);
    playTone(f * 2, 0.22, (vol || 0.055) * 0.25, 'triangle', false);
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

  function setSound(on, silentToast) {
    soundEnabled = Boolean(on);
    if (soundToggle) {
      soundToggle.classList.toggle('is-on', soundEnabled);
      soundToggle.setAttribute('aria-pressed', String(soundEnabled));
      soundToggle.title = soundEnabled ? '交互音效：开' : '交互音效：关';
    }
    if (soundEnabled) {
      var ctxRef = ensureAudio();
      if (ctxRef && ctxRef.state === 'suspended') {
        ctxRef.resume().then(playChordSweep).catch(function () {});
      } else {
        playChordSweep();
      }
      if (!silentToast && window.QYX) window.QYX.toast('♪ 交互合成音效已开启');
    } else if (!silentToast && window.QYX) {
      window.QYX.toast('交互合成音效已关闭');
    }
  }
  if (soundToggle) soundToggle.addEventListener('click', function () { setSound(!soundEnabled, false); });

  /* ---------------------------------------------------------
     0.5 Playlist Audio Player Engine
     --------------------------------------------------------- */
  var EMPTY_TRACK = {
    title: '暂无歌曲',
    artist: '点击上传或本地试听',
    duration: '--:--',
    isEmpty: true
  };
  var playlist = [];
  var currentTrackIdx = 0;
  var masterVol = 0.78;
  var playReqId = 0;
  var trackLoading = false;
  var playerActivated = false;
  var isSeeking = false;
  var LOOP_MODES = ['list', 'one', 'shuffle'];
  var LOOP_META = {
    list: { name: '列表循环', short: '列表' },
    one: { name: '单曲循环', short: '单曲' },
    shuffle: { name: '随机播放', short: '随机' }
  };
  var loopMode = 'list';
  try {
    var savedLoop = localStorage.getItem('qyx-play-mode-v1');
    if (savedLoop && LOOP_META[savedLoop]) loopMode = savedLoop;
  } catch (e) {}

  function syncLoopModeUI() {
    var meta = LOOP_META[loopMode] || LOOP_META.list;
    var tip = '播放模式：' + meta.name + '（点击切换）';
    if (railModeBtn) {
      railModeBtn.setAttribute('data-mode', loopMode);
      railModeBtn.title = tip;
    }
    if (railModeLabel) railModeLabel.textContent = meta.short;
    var deckModeBtn = document.getElementById('deckModeBtn');
    if (deckModeBtn) {
      deckModeBtn.setAttribute('data-mode', loopMode);
      deckModeBtn.title = tip;
      deckModeBtn.setAttribute('aria-label', tip);
    }
  }

  function setLoopMode(mode, persist, showToast) {
    if (!LOOP_META[mode]) mode = 'list';
    loopMode = mode;
    syncLoopModeUI();
    if (persist !== false) {
      try { localStorage.setItem('qyx-play-mode-v1', loopMode); } catch (e) {}
    }
    if (showToast && window.QYX) {
      window.QYX.toast('♪ 播放模式：' + LOOP_META[loopMode].name);
    }
  }

  function cycleLoopMode() {
    var nextIdx = (LOOP_MODES.indexOf(loopMode) + 1) % LOOP_MODES.length;
    setLoopMode(LOOP_MODES[nextIdx], true, true);
    playNoteIdx(nextIdx * 2 + 2, 0.04);
  }

  function pickRandomTrackIdx() {
    if (playlist.length <= 1) return 0;
    var next = currentTrackIdx;
    for (var tries = 0; tries < 8 && next === currentTrackIdx; tries++) {
      next = Math.floor(Math.random() * playlist.length);
    }
    if (next === currentTrackIdx) next = (currentTrackIdx + 1) % playlist.length;
    return next;
  }

  function stepTrack(delta, fromEnded) {
    if (!playlist.length) return;
    if (fromEnded && loopMode === 'one') {
      if (audioEl) audioEl.currentTime = 0;
      playTrackAt(currentTrackIdx, false);
      return;
    }
    if (loopMode === 'shuffle') {
      playTrackAt(pickRandomTrackIdx(), false);
      return;
    }
    playTrackAt(currentTrackIdx + delta, false);
  }

  if (audioEl) audioEl.volume = masterVol;

  function getTrackSrc(track) {
    if (!track || track.isEmpty) return '';
    return track.localUrl || ('music/' + encodeURIComponent(track.file));
  }

  function isTrackPlaying() {
    return Boolean(audioEl && !audioEl.paused && !audioEl.ended && audioEl.getAttribute('data-src'));
  }

  function formatSec(sec) {
    if (!isFinite(sec) || sec < 0) return '00:00';
    var m = Math.floor(sec / 60);
    var s = Math.floor(sec % 60);
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  function resetSeekDisplay(durLabel) {
    var seek = document.getElementById('deckSeek');
    var curEl = document.getElementById('deckCurTime');
    var durEl = document.getElementById('deckDurTime');
    if (seek) {
      seek.value = '0';
      seek.disabled = !playlist.length;
    }
    if (curEl) curEl.textContent = '00:00';
    if (durEl && durLabel) durEl.textContent = durLabel;
    if (railSeek) {
      railSeek.value = '0';
      railSeek.disabled = !playlist.length;
    }
    if (railCurTime) railCurTime.textContent = '00:00';
    if (railDurTime && durLabel) railDurTime.textContent = durLabel;
  }

  function playTrackAt(index, forceReload) {
    if (!playlist.length) {
      if (window.QYX) window.QYX.toast('歌单暂无歌曲，可点击上传或本地试听');
      return;
    }
    currentTrackIdx = (index + playlist.length) % playlist.length;
    var track = playlist[currentTrackIdx];
    playerActivated = true;

    var reqId = ++playReqId;
    var src = getTrackSrc(track);
    if (!audioEl || !src) return;

    var needLoad = Boolean(forceReload) || audioEl.getAttribute('data-src') !== src || Boolean(audioEl.error);
    if (needLoad) {
      audioEl.pause();
      audioEl.setAttribute('data-src', src);
      audioEl.src = src;
      audioEl.load();
      resetSeekDisplay(track.duration || '--:--');
    }

    connectAudioElement();
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(function () {});
    }

    audioEl.volume = masterVol;
    trackLoading = audioEl.readyState < 3;
    syncPlayerUI();

    var p = audioEl.play();
    if (p && typeof p.then === 'function') {
      p.then(function () {
        if (reqId !== playReqId) return;
        trackLoading = false;
        syncPlayerUI();
      }).catch(function (err) {
        if (reqId !== playReqId) return;
        trackLoading = false;
        if (err && err.name === 'AbortError') {
          syncPlayerUI();
          return;
        }
        // Clear cached data-src on real playback failure so next click cleanly reloads
        audioEl.removeAttribute('data-src');
        syncPlayerUI();
        if (window.QYX) {
          var msg = (err && err.name === 'NotAllowedError')
            ? '浏览器拦截了自动播放，请再次点击播放按钮'
            : '音频加载或播放失败，请稍后重试';
          window.QYX.toast(msg);
        }
      });
    }
  }

  function togglePlayPause() {
    var track = playlist[currentTrackIdx];
    if (!track) {
      if (window.QYX) window.QYX.toast('歌单暂无歌曲，可点击上传或本地试听');
      return;
    }
    var expectedSrc = getTrackSrc(track);
    if (!audioEl || audioEl.getAttribute('data-src') !== expectedSrc || audioEl.error) {
      playTrackAt(currentTrackIdx, true);
      return;
    }
    if (audioEl.paused) {
      playTrackAt(currentTrackIdx, false);
    } else {
      playReqId++;
      trackLoading = false;
      audioEl.pause();
      syncPlayerUI();
    }
  }

  function renderMusicRail() {
    if (!railTrackList) return;
    if (!playlist.length) {
      railTrackList.innerHTML = '<p style="font-size:11.5px;color:var(--text-muted);text-align:center;padding:12px 6px;">正在载入歌单…</p>';
      return;
    }
    railTrackList.innerHTML = playlist.map(function (t, i) {
      var activeCls = i === currentTrackIdx ? ' is-active' : '';
      return '<button class="track-row' + activeCls + '" type="button" role="listitem" data-tidx="' + i + '">' +
        '<span class="track-row-left"><span class="track-no">' + String(i + 1).padStart(2, '0') + '</span>' +
        '<span class="track-meta"><b>' + escHtml(t.title) + '</b><small>' + escHtml(t.artist || 'QYX') + '</small></span></span>' +
        '<span class="track-dur">' + escHtml(t.duration || 'AUDIO') + '</span></button>';
    }).join('');
    railTrackList.querySelectorAll('.track-row').forEach(function (row) {
      row.addEventListener('click', function () {
        var idx = Number(row.getAttribute('data-tidx'));
        if (idx === currentTrackIdx && playerActivated) togglePlayPause();
        else playTrackAt(idx, false);
      });
    });
  }

  function syncPlayerUI() {
    var playing = isTrackPlaying();
    var track = playlist[currentTrackIdx] || EMPTY_TRACK;
    var playGlyph = trackLoading ? '···' : (playing ? '❚❚' : '▶');
    var artistText = trackLoading ? '正在缓冲音频…' : (track.artist || 'QYX Playlist');

    if (miniPlayer) {
      miniPlayer.hidden = !playerActivated && !playing && reactMode !== 'system';
      miniPlayer.classList.toggle('is-playing', playing);
    }
    if (mpTitle) mpTitle.textContent = trackLoading ? ('加载中 · ' + track.title) : track.title;
    if (mpPlayBtn) {
      mpPlayBtn.classList.toggle('is-playing', playing);
      mpPlayBtn.setAttribute('aria-pressed', String(playing));
    }

    var deckBtn = document.getElementById('deckPlayBtn');
    if (deckBtn) {
      deckBtn.textContent = playGlyph;
      deckBtn.classList.toggle('is-loading', trackLoading);
    }
    var dn = document.getElementById('deckTrackName');
    var da = document.getElementById('deckTrackArtist');
    if (dn) dn.textContent = track.title;
    if (da) da.textContent = artistText;
    var seek = document.getElementById('deckSeek');
    if (seek) seek.disabled = Boolean(track.isEmpty);
    insBody.querySelectorAll('.track-row').forEach(function (row) {
      row.classList.toggle('is-active', Number(row.getAttribute('data-tidx')) === currentTrackIdx);
    });

    // Sync Right Main-Page Playlist Dock
    if (railPlayBtn) {
      railPlayBtn.textContent = playGlyph;
      railPlayBtn.classList.toggle('is-loading', trackLoading);
    }
    if (railTrackName) railTrackName.textContent = track.title;
    if (railTrackArtist) railTrackArtist.textContent = artistText;
    if (railSeek) railSeek.disabled = Boolean(track.isEmpty);
    if (railDurTime && (!audioEl || !isFinite(audioEl.duration) || track.isEmpty)) {
      railDurTime.textContent = track.duration || '--:--';
    }
    if (railTrackList) {
      railTrackList.querySelectorAll('.track-row').forEach(function (row) {
        row.classList.toggle('is-active', Number(row.getAttribute('data-tidx')) === currentTrackIdx);
      });
    }

    syncReactUI();
  }

  if (audioEl) {
    audioEl.addEventListener('loadstart', function () {
      if (!audioEl.paused) { trackLoading = true; syncPlayerUI(); }
    });
    audioEl.addEventListener('waiting', function () {
      if (!audioEl.paused) { trackLoading = true; syncPlayerUI(); }
    });
    audioEl.addEventListener('canplay', function () {
      trackLoading = false;
      syncPlayerUI();
    });
    audioEl.addEventListener('playing', function () {
      trackLoading = false;
      if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(function () {});
      syncPlayerUI();
    });
    audioEl.addEventListener('play', function () {
      if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(function () {});
      syncPlayerUI();
    });
    audioEl.addEventListener('pause', function () {
      trackLoading = false;
      syncPlayerUI();
    });
    audioEl.addEventListener('loadedmetadata', function () {
      if (isFinite(audioEl.duration) && audioEl.duration > 0) {
        var durText = formatSec(audioEl.duration);
        var durEl = document.getElementById('deckDurTime');
        if (durEl) durEl.textContent = durText;
        if (railDurTime) railDurTime.textContent = durText;
      }
    });
    audioEl.addEventListener('error', function () {
      trackLoading = false;
      audioEl.removeAttribute('data-src');
      syncPlayerUI();
      if (playerActivated && window.QYX) {
        window.QYX.toast('音频文件加载失败，请稍后重试或检查网络');
      }
    });
    audioEl.addEventListener('ended', function () {
      trackLoading = false;
      stepTrack(1, true);
    });
    audioEl.addEventListener('timeupdate', function () {
      if (isSeeking) return;
      var curTrack = playlist[currentTrackIdx];
      if (!curTrack) return;
      var pct = (isFinite(audioEl.duration) && audioEl.duration > 0)
        ? String((audioEl.currentTime / audioEl.duration) * 100)
        : null;
      var curText = formatSec(audioEl.currentTime);
      var durText = (isFinite(audioEl.duration) && audioEl.duration > 0) ? formatSec(audioEl.duration) : null;
      var seek = document.getElementById('deckSeek');
      var curEl = document.getElementById('deckCurTime');
      var durEl = document.getElementById('deckDurTime');
      if (seek && pct !== null) seek.value = pct;
      if (curEl) curEl.textContent = curText;
      if (durEl && durText) durEl.textContent = durText;
      if (railSeek && pct !== null) railSeek.value = pct;
      if (railCurTime) railCurTime.textContent = curText;
      if (railDurTime && durText) railDurTime.textContent = durText;
    });
  }

  if (mpPlayBtn) mpPlayBtn.addEventListener('click', togglePlayPause);
  if (mpNextBtn) mpNextBtn.addEventListener('click', function () { stepTrack(1, false); });
  if (mpOpenPlaylist) {
    mpOpenPlaylist.addEventListener('click', function () {
      var plNode = nodes.find(function (n) { return n.item.id === 'playlist'; });
      if (plNode) selectNode(plNode.idx);
    });
  }

  // Bind Right Main-Page Playlist Dock controls
  if (railModeBtn) railModeBtn.addEventListener('click', cycleLoopMode);
  if (railPlayBtn) railPlayBtn.addEventListener('click', togglePlayPause);
  if (railPrevBtn) railPrevBtn.addEventListener('click', function () { stepTrack(-1, false); });
  if (railNextBtn) railNextBtn.addEventListener('click', function () { stepTrack(1, false); });
  syncLoopModeUI();
  if (railSeek) {
    railSeek.addEventListener('pointerdown', function () { isSeeking = true; });
    railSeek.addEventListener('pointerup', function () { isSeeking = false; });
    railSeek.addEventListener('pointercancel', function () { isSeeking = false; });
    railSeek.addEventListener('blur', function () { isSeeking = false; });
    railSeek.addEventListener('input', function () {
      var ct = playlist[currentTrackIdx];
      if (!ct) return;
      if (audioEl && isFinite(audioEl.duration) && audioEl.duration > 0) {
        var targetTime = (Number(railSeek.value) / 100) * audioEl.duration;
        if (railCurTime) railCurTime.textContent = formatSec(targetTime);
        audioEl.currentTime = targetTime;
      }
    });
    railSeek.addEventListener('change', function () { isSeeking = false; });
  }
  if (railVol) {
    railVol.value = String(masterVol);
    railVol.addEventListener('input', function () {
      masterVol = Number(railVol.value);
      if (audioEl) audioEl.volume = masterVol;
      var dvl = document.getElementById('deckVol');
      if (dvl) dvl.value = String(masterVol);
    });
  }
  if (musicRail) {
    musicRail.querySelectorAll('.react-mode-btn').forEach(function (b) {
      b.addEventListener('click', function () { setReactMode(b.getAttribute('data-react')); });
    });
  }
  if (railPickLocal && railLocalAudioInput) {
    railPickLocal.addEventListener('click', function () { railLocalAudioInput.click(); });
    railLocalAudioInput.addEventListener('change', function () {
      addLocalAudioFiles(railLocalAudioInput.files);
      railLocalAudioInput.value = '';
    });
  }

  function addLocalAudioFiles(fileList) {
    var added = 0;
    Array.prototype.slice.call(fileList || []).forEach(function (file) {
      var isAud = file && ((file.type && file.type.indexOf('audio/') === 0) || /\.(mp3|m4a|wav|ogg|flac|aac|webm)$/i.test(file.name || ''));
      if (!isAud) return;
      var cleanName = file.name.replace(/\.[^.]+$/, '');
      playlist.push({
        id: 'local-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        title: cleanName,
        artist: '本地音频',
        duration: 'LOCAL',
        localUrl: URL.createObjectURL(file)
      });
      added++;
    });
    if (added > 0) {
      updateMusicCounts();
      renderMusicRail();
      if (activeNodeIdx >= 0 && Array.isArray(nodes) && nodes[activeNodeIdx] && nodes[activeNodeIdx].item.id === 'playlist') {
        renderInspector(nodes[activeNodeIdx]);
      }
      playTrackAt(playlist.length - added, true);
      if (window.QYX) window.QYX.toast('♪ 已载入 ' + added + ' 首本地音频并开始律动播放');
    }
  }

  function updateMusicCounts() {
    var realCount = playlist.length;
    var dockM = document.getElementById('dockMusicCount');
    var railM = document.getElementById('railMusicMeta');
    if (dockM) dockM.textContent = realCount > 0 ? String(realCount) : '♪';
    if (railM) railM.textContent = realCount > 0 ? (realCount + ' 首歌曲 · 音频律动') : '音频律动 · 可上传歌曲';
    var plNode = Array.isArray(nodes) ? nodes.find(function (n) { return n.item.id === 'playlist'; }) : null;
    if (plNode && plNode.el) {
      var sub = plNode.el.querySelector('.s-node-sub');
      if (sub) sub.textContent = realCount > 0 ? (realCount + ' TRACKS') : 'AUDIO REACTIVE';
    }
  }

  renderMusicRail();
  syncPlayerUI();

  // Fetch uploaded tracks from music/index.json (preserve any local or currently playing track)
  fetch('music/index.json?v=' + Date.now(), { cache: 'no-cache' })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (data) {
      var tracks = (data && Array.isArray(data.tracks)) ? data.tracks.filter(function (t) { return t && t.file; }) : [];
      var prevTrack = playlist[currentTrackIdx];
      var localTracks = playlist.filter(function (t) { return Boolean(t.localUrl); });
      playlist = tracks.concat(localTracks);
      if (playerActivated && prevTrack) {
        var keepIdx = playlist.indexOf(prevTrack);
        currentTrackIdx = keepIdx >= 0 ? keepIdx : 0;
      } else {
        currentTrackIdx = 0;
      }
      updateMusicCounts();
      renderMusicRail();
      if (activeNodeIdx >= 0 && Array.isArray(nodes) && nodes[activeNodeIdx] && nodes[activeNodeIdx].item.id === 'playlist') {
        renderInspector(nodes[activeNodeIdx]);
      }
      syncPlayerUI();
    })
    .catch(function () {});

  /* ---------------------------------------------------------
     1. 5 Real-Time Spectrum Palettes (Including Full RGB Holographic Skin!)
     --------------------------------------------------------- */
  var PALETTES = [
    { name: '香槟曜石', short: '曜石金', primary: '#d6b882', bright: '#ecd5a7', secondary: '#6fa8ff', ringA: 'rgba(214,184,130,0.24)', ringB: 'rgba(111,168,255,0.18)', pulseA: '#ecd5a7', pulseB: '#7cb4ff', orbRimA: 'rgba(243,245,248,0.44)', orbRimB: 'rgba(214,184,130,0.32)', aura: 'rgba(111,168,255,0.16)' },
    { name: '炫彩 RGB 流光', short: 'RGB', isRGB: true, primary: '#00f5a0', bright: '#00d9f5', secondary: '#ff2a85', ringA: 'rgba(0,217,245,0.34)', ringB: 'rgba(255,42,133,0.3)', pulseA: '#00f5a0', pulseB: '#ff2a85', orbRimA: 'rgba(0,245,160,0.6)', orbRimB: 'rgba(255,42,133,0.52)', aura: 'rgba(139,92,246,0.24)' },
    { name: '冰蓝星际', short: '冰蓝', primary: '#60a5fa', bright: '#93c5fd', secondary: '#c084fc', ringA: 'rgba(96,165,250,0.26)', ringB: 'rgba(192,132,252,0.18)', pulseA: '#93c5fd', pulseB: '#d8b4fe', orbRimA: 'rgba(191,219,254,0.46)', orbRimB: 'rgba(96,165,250,0.34)', aura: 'rgba(96,165,250,0.2)' },
    { name: '翡翠极光', short: '翡翠', primary: '#34d399', bright: '#6ee7b7', secondary: '#38bdf8', ringA: 'rgba(52,211,153,0.24)', ringB: 'rgba(56,189,248,0.18)', pulseA: '#6ee7b7', pulseB: '#7dd3fc', orbRimA: 'rgba(209,250,229,0.42)', orbRimB: 'rgba(52,211,153,0.32)', aura: 'rgba(52,211,153,0.16)' },
    { name: '赤金熔岩', short: '熔岩', primary: '#f59e0b', bright: '#fcd34d', secondary: '#fb7185', ringA: 'rgba(245,158,11,0.24)', ringB: 'rgba(251,113,133,0.18)', pulseA: '#fcd34d', pulseB: '#fda4af', orbRimA: 'rgba(254,243,199,0.44)', orbRimB: 'rgba(251,113,133,0.32)', aura: 'rgba(245,158,11,0.16)' }
  ];
  var paletteIdx = 1;
  var rgbHue = 0;

  function applyPalette(idx, persist) {
    paletteIdx = ((idx % PALETTES.length) + PALETTES.length) % PALETTES.length;
    var p = PALETTES[paletteIdx];
    root.style.setProperty('--gold', p.primary);
    root.style.setProperty('--gold-bright', p.bright);
    root.style.setProperty('--gold-line', p.primary + '66');
    root.style.setProperty('--gold-soft', p.primary + '22');
    root.style.setProperty('--sapphire', p.secondary);
    if (p.isRGB) root.dataset.skin = 'rgb';
    else delete root.dataset.skin;

    if (paletteSwatch) {
      paletteSwatch.classList.toggle('is-rgb', Boolean(p.isRGB));
      if (!p.isRGB) {
        paletteSwatch.style.background = p.primary;
        paletteSwatch.style.boxShadow = '0 0 8px ' + p.primary;
      }
    }
    if (paletteLabel) paletteLabel.textContent = p.short || p.name;
    orbCacheRadius = 0;
    if (persist !== false) {
      try { localStorage.setItem('qyx-palette-v2', String(paletteIdx)); } catch (e) {}
    }
  }

  if (paletteBtn) {
    paletteBtn.addEventListener('click', function () {
      applyPalette(paletteIdx + 1, true);
      playNoteIdx(paletteIdx * 2 + 2, 0.05);
      if (window.QYX) window.QYX.toast('✦ 光谱皮肤：' + PALETTES[paletteIdx].name);
    });
  }

  /* ---------------------------------------------------------
     2. Complete 18-Node Content Graph (Now Including Playlist!)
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
      id: 'stronghold-protocol', cat: 'work', tier: 'hero',
      kicker: 'WORK 04 / AUTO-CHESS TD', label: '卫戍协议', sub: 'AUTO-CHESS · TD', en: 'STRONGHOLD PROTOCOL',
      cover: 'assets/stronghold-protocol.png', url: 'https://qyx2007fk.github.io/arknights-stronghold-protocol/', cta: '启动卫戍协议',
      tags: ['自走棋 × 塔防', '28 名干员', '四大叠层盟约', '14 波领袖战'],
      desc: '明日方舟「卫戍协议：盟约」高质量独立网页复刻版。融合 Lv.1–Lv.6 自走棋经济运营、三连【精锐】晋升、装备二合一进阶、四大核心叠层盟约（28 名标志性干员）与 2.5D 全自动塔防战场，含 3 张战术地图、14 波敌军与三大领袖战。',
      specs: [['体验形态', '单人策略 · 自走棋塔防'], ['操控方式', '键鼠 / 快捷键'], ['核心引擎', '纯原生零依赖 Web'], ['运行状态', 'Online · 即开即玩']]
    },
    {
      id: 'photography', cat: 'photo', tier: 'hero',
      kicker: 'VISUAL ARCHIVE', label: '摄影画廊', sub: '88 FRAMES', en: 'PHOTOGRAPHY ARCHIVE',
      cover: '',
      desc: '按时间整理的随手拍与精选瞬间。点击下方缩略图可立即全屏查看，或进入独立画廊页面进行多列瀑布流与排序浏览。'
    },
    {
      id: 'playlist', cat: 'music', tier: 'hero', isMusic: true,
      kicker: 'AUDIO / PLAYLIST & VISUALIZER', label: '我的歌单', sub: 'AUDIO REACTIVE', en: 'QYX AUDIO DECK',
      desc: '在线播放你上传的歌曲，或直接接入电脑 / 标签页音频，驱动 3D 球体与液态流光日冕随节奏实时跳动。'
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
  var SHAPE_SUBTITLES = ['液态流光日冕', '电磁环流光带', '双螺旋频谱光链', '旋臂星云脉冲'];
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
    var y = 1 - (i / (MESH_COUNT - 1)) * 2;
    var r = Math.sqrt(Math.max(0, 1 - y * y));
    var th = golden * i;
    var sx = Math.cos(th) * r, sy = y, sz = Math.sin(th) * r;
    meshT[0][i3] = sx; meshT[0][i3 + 1] = sy; meshT[0][i3 + 2] = sz;
    meshC[i3] = sx; meshC[i3 + 1] = sy; meshC[i3 + 2] = sz;

    var ring = Math.floor(i / 8), seg = i % 8;
    var u = (ring / 21) * Math.PI * 2;
    var v = (seg / 8) * Math.PI * 2;
    meshT[1][i3] = (0.88 + 0.34 * Math.cos(v)) * Math.cos(u);
    meshT[1][i3 + 1] = 0.34 * Math.sin(v) * 1.15;
    meshT[1][i3 + 2] = (0.88 + 0.34 * Math.cos(v)) * Math.sin(u);

    var strand = (i & 1) === 0 ? 0 : Math.PI;
    var ht = (i / (MESH_COUNT - 1)) * 2 - 1;
    var ha = ht * Math.PI * 2.8 + strand;
    var hr = 0.72 + Math.sin(ht * Math.PI) * 0.15;
    meshT[2][i3] = Math.cos(ha) * hr;
    meshT[2][i3 + 1] = ht * 1.06;
    meshT[2][i3 + 2] = Math.sin(ha) * hr;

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

  var NODE_PRESETS = [
    [0.0, 0.14, 1.05],      // 0: 东京漫步
    [-0.78, 0.24, 0.62],    // 1: 零号实验区
    [0.78, 0.22, 0.62],     // 2: 卡通大乱斗
    [0.56, 0.72, 0.48],     // 3: 卫戍协议
    [-0.12, 0.84, 0.56],    // 4: 摄影画廊
    [0.0, -0.66, 0.78],     // 5: 我的歌单 (front lower centerpiece!)
    [-0.70, -0.44, 0.58],   // 6: 关于 qyx
    [0.70, -0.42, 0.58]     // 7: 保持联系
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
    var ha = idx * 0.74;
    var hp = [Math.cos(ha) * 0.88, ht, Math.sin(ha) * 0.88];

    var gArm = idx % 3;
    var gRad = 0.34 + (idx / ITEMS.length) * 0.92;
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
    if (Object.keys(exploredSet).length === nodes.length && window.QYX) {
      triggerGravityPulse(W * 0.5, H * 0.5, true);
      window.QYX.toast('✦ 成就达成：你已探索完 QYX 球体的全部 ' + nodes.length + ' 个节点！');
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

    if (it.tier === 'hero') {
      var thumbHtml = it.isMusic
        ? '<span class="s-thumb s-thumb--music" aria-hidden="true">♪</span>'
        : (it.cover
            ? '<img class="s-thumb" src="' + it.cover + '" alt="" loading="eager" decoding="async" />'
            : '<span class="s-thumb s-thumb--photo" id="photoNodeThumb"></span>');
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
     6. Inspector Renderer (Including Full Music Deck!)
     --------------------------------------------------------- */
  var activeNodeIdx = -1;
  var activeCat = 'all';

  function escHtml(s) {
    return String(s || '').replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function renderInspector(node) {
    var item = node.item;
    insKicker.textContent = item.kicker;

    if (item.cat === 'music') {
      var curTrack = playlist[currentTrackIdx] || EMPTY_TRACK;
      var playing = isTrackPlaying();
      var hasLiveAudio = !curTrack.isEmpty && audioEl && audioEl.getAttribute('data-src') === getTrackSrc(curTrack);
      var initPct = (hasLiveAudio && isFinite(audioEl.duration) && audioEl.duration > 0)
        ? ((audioEl.currentTime / audioEl.duration) * 100).toFixed(2)
        : '0';
      var initCur = hasLiveAudio ? formatSec(audioEl.currentTime) : '00:00';
      var initDur = (hasLiveAudio && isFinite(audioEl.duration) && audioEl.duration > 0)
        ? formatSec(audioEl.duration)
        : (curTrack.duration || '--:--');
      var rowsHtml = playlist.map(function (t, i) {
        var activeCls = i === currentTrackIdx ? ' is-active' : '';
        return '<button class="track-row' + activeCls + '" type="button" data-tidx="' + i + '">' +
          '<span class="track-row-left"><span class="track-no">' + String(i + 1).padStart(2, '0') + '</span>' +
          '<span class="track-meta"><b>' + escHtml(t.title) + '</b><small>' + escHtml(t.artist || 'QYX') + '</small></span></span>' +
          '<span class="track-dur">' + escHtml(t.duration || 'AUDIO') + '</span></button>';
      }).join('');

      insBody.innerHTML =
        '<h2 class="ins-title">' + item.label + '</h2>' +
        '<p class="ins-en">' + item.en + '</p>' +
        '<div class="music-deck">' +
          '<div class="deck-now">' +
            '<div style="min-width:0;">' +
              '<div class="deck-track-name" id="deckTrackName">' + escHtml(curTrack.title) + '</div>' +
              '<div class="deck-track-artist" id="deckTrackArtist">' + escHtml(trackLoading ? '正在缓冲音频…' : (curTrack.artist || 'QYX Playlist')) + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="deck-progress-wrap">' +
            '<input class="deck-seek" id="deckSeek" type="range" min="0" max="100" step="0.1" value="' + initPct + '"' + (curTrack.isEmpty ? ' disabled' : '') + ' aria-label="播放进度" />' +
            '<div class="deck-times"><span id="deckCurTime">' + initCur + '</span><span id="deckDurTime">' + escHtml(initDur) + '</span></div>' +
          '</div>' +
          '<div class="deck-controls">' +
            '<div class="deck-btns">' +
              '<button class="deck-btn deck-btn--mode" id="deckModeBtn" type="button" data-mode="' + loopMode + '" title="播放模式：' + (LOOP_META[loopMode] ? LOOP_META[loopMode].name : '列表循环') + '（点击切换）" aria-label="切换播放模式">' +
                '<svg class="icon icon-mode-list" aria-hidden="true"><use href="#i-repeat"/></svg>' +
                '<svg class="icon icon-mode-one" aria-hidden="true"><use href="#i-repeat-one"/></svg>' +
                '<svg class="icon icon-mode-shuffle" aria-hidden="true"><use href="#i-shuffle"/></svg>' +
              '</button>' +
              '<button class="deck-btn" id="deckPrevBtn" type="button" aria-label="上一首">⏮</button>' +
              '<button class="deck-btn deck-btn--main' + (trackLoading ? ' is-loading' : '') + '" id="deckPlayBtn" type="button" aria-label="播放或暂停">' + (trackLoading ? '···' : (playing ? '❚❚' : '▶')) + '</button>' +
              '<button class="deck-btn" id="deckNextBtn" type="button" aria-label="下一首">⏭</button>' +
            '</div>' +
            '<label class="deck-vol">VOL <input id="deckVol" type="range" min="0" max="1" step="0.02" value="' + masterVol + '" /></label>' +
          '</div>' +
        '</div>' +
        '<div class="react-box">' +
          '<div class="react-box-head"><span>球体音频响应源</span><b id="reactStateBadge">' + (reactMode === 'system' ? 'SYSTEM LIVE' : reactMode === 'off' ? 'OFF' : 'WEB READY') + '</b></div>' +
          '<div class="react-modes">' +
            '<button class="react-mode-btn' + (reactMode === 'web' ? ' is-active' : '') + '" type="button" data-react="web">网页歌单</button>' +
            '<button class="react-mode-btn' + (reactMode === 'system' ? ' is-active' : '') + '" type="button" data-react="system">电脑/标签音</button>' +
          '</div>' +
        '</div>' +
        '<div class="track-list">' + rowsHtml + '</div>' +
        '<div class="local-drop-bar">' +
          '<button class="btn btn-glass" id="pickLocalAudio" type="button">本地试听</button>' +
          '<a class="btn btn-gold" href="upload.html#music">上传歌曲 ↗</a>' +
          '<input type="file" id="localAudioInput" accept="audio/*" multiple hidden />' +
        '</div>';

      var dmd = document.getElementById('deckModeBtn');
      var dp = document.getElementById('deckPlayBtn');
      var dpr = document.getElementById('deckPrevBtn');
      var dnx = document.getElementById('deckNextBtn');
      var dsk = document.getElementById('deckSeek');
      var dvl = document.getElementById('deckVol');
      var pla = document.getElementById('pickLocalAudio');
      var lai = document.getElementById('localAudioInput');

      if (dmd) dmd.addEventListener('click', cycleLoopMode);
      if (dp) dp.addEventListener('click', togglePlayPause);
      if (dpr) dpr.addEventListener('click', function () { stepTrack(-1, false); });
      if (dnx) dnx.addEventListener('click', function () { stepTrack(1, false); });
      if (dsk) {
        dsk.addEventListener('pointerdown', function () { isSeeking = true; });
        dsk.addEventListener('pointerup', function () { isSeeking = false; });
        dsk.addEventListener('blur', function () { isSeeking = false; });
        dsk.addEventListener('input', function () {
          var ct = playlist[currentTrackIdx];
          if (!ct) return;
          if (audioEl && isFinite(audioEl.duration) && audioEl.duration > 0) {
            var targetTime = (Number(dsk.value) / 100) * audioEl.duration;
            var curEl = document.getElementById('deckCurTime');
            if (curEl) curEl.textContent = formatSec(targetTime);
            audioEl.currentTime = targetTime;
          }
        });
        dsk.addEventListener('change', function () { isSeeking = false; });
      }
      if (dvl) dvl.addEventListener('input', function () {
        masterVol = Number(dvl.value);
        if (audioEl) audioEl.volume = masterVol;
        if (railVol) railVol.value = String(masterVol);
      });
      if (pla && lai) {
        pla.addEventListener('click', function () { lai.click(); });
        lai.addEventListener('change', function () { addLocalAudioFiles(lai.files); lai.value = ''; });
      }
      insBody.querySelectorAll('.track-row').forEach(function (row) {
        row.addEventListener('click', function () {
          var idx = Number(row.getAttribute('data-tidx'));
          if (idx === currentTrackIdx && playerActivated) togglePlayPause();
          else playTrackAt(idx, false);
        });
      });
      insBody.querySelectorAll('.react-mode-btn').forEach(function (b) {
        b.addEventListener('click', function () { setReactMode(b.getAttribute('data-react')); });
      });
      return;
    }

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
          '<a class="btn btn-glass" href="upload.html#photos">上传管理</a>' +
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
     7. Gravity Pulse + Orbit Catcher Mini-Game
     --------------------------------------------------------- */
  var pulses = [], sparks = [], popups = [];
  var radialForce = 0, radialVel = 0;

  function triggerGravityPulse(px, py, strong, silent) {
    var pal = PALETTES[paletteIdx];
    var colA = pal.isRGB ? ('hsl(' + Math.round(rgbHue) + ',98%,66%)') : pal.bright;
    pulses.push({ x: px, y: py, r: 8, maxR: strong ? 250 : 145, alpha: strong ? 0.92 : 0.55, color: colA });
    if (pal.isRGB && strong) {
      var colB = 'hsl(' + Math.round((rgbHue + 145) % 360) + ',98%,64%)';
      pulses.push({ x: px, y: py, r: 22, maxR: 285, alpha: 0.72, color: colB });
    }
    radialVel += strong ? 0.08 : 0.036;
    if (!silent) {
      velY += strong ? 0.016 : 0.006;
      playPulseSound();
    }
  }

  var playMode = false, gmScore = 0, gmCombo = 1, gmBest = 0, gmTimeLeft = 30, gmTimerId = 0, gmSpawnTimer = 0;
  var meteors = [];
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
    var mx = cx + Math.cos(angle) * dist, my = cy + Math.sin(angle) * dist;
    var aimAngle = Math.atan2(cy - my, cx - mx) + (Math.random() - 0.5) * 0.55;
    var speed = 2.4 + Math.random() * 2.1;
    var isRare = Math.random() < 0.24;
    var pal = PALETTES[paletteIdx];
    var mCol = pal.isRGB
      ? ('hsl(' + Math.round((rgbHue + Math.random() * 240) % 360) + ',96%,65%)')
      : (isRare ? pal.bright : pal.secondary);
    meteors.push({ x: mx, y: my, vx: Math.cos(aimAngle) * speed, vy: Math.sin(aimAngle) * speed, r: isRare ? 7.5 : 5.5, pts: isRare ? 200 : 100, color: mCol });
  }

  function startPlayMode() {
    if (playMode) return;
    closeInspector();
    playMode = true; gmScore = 0; gmCombo = 1; gmTimeLeft = 30; meteors = [];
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
      if (gmTimeLeft <= 0) finishPlayRound();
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
      window.QYX.toast('本局结束 · 得分 ' + gmScore);
    }
    if (gmTipEl) gmTipEl.textContent = '本局得分 ' + gmScore + ' · 点击任意处开始新一轮，或点右上退出';
    playChordSweep();
    gmTimeLeft = 0; meteors = [];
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
      if (Math.hypot(m.x - px, m.y - py) < 84) {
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
      if (gmScore > gmBest) { gmBest = gmScore; try { localStorage.setItem('qyx-orbit-best', String(gmBest)); } catch (e) {} }
      syncGameHud();
    } else {
      gmCombo = 1;
      syncGameHud();
      playTone(170, 0.14, 0.03, 'sine', false);
    }
  }

  if (playModeBtn) playModeBtn.addEventListener('click', function () { if (playMode) stopPlayMode(); else startPlayMode(); });
  if (gmExitBtn) gmExitBtn.addEventListener('click', stopPlayMode);

  /* ---------------------------------------------------------
     8. Camera Controls, Speed Regulator, Morphing & Cached Orb
     --------------------------------------------------------- */
  var shapeIdx = 0, autoSpin = true, spinSpeed = 1.0, labelsVisible = true;
  var rotX = 0.14, rotY = -0.16, velX = 0, velY = 0.0022;
  var zoom = 1.0, targetZoom = 1.0;
  var focusActive = false, targetRotX = 0, targetRotY = 0, centerOffsetX = 0;
  var ringPhase = 0, lastFrameTs = 0;

  var SPEED_PRESETS = [1.0, 2.0, 3.5, -1.5, 0.4];

  function setLabelsVisible(show, persist, showToast) {
    labelsVisible = Boolean(show);
    if (appEl) appEl.classList.toggle('is-labels-hidden', !labelsVisible);
    if (labelsToggle) {
      labelsToggle.classList.toggle('is-labels-off', !labelsVisible);
      labelsToggle.setAttribute('aria-pressed', String(!labelsVisible));
      labelsToggle.title = labelsVisible ? '隐藏星球标签' : '显示星球标签';
    }
    if (uiPrefs) {
      uiPrefs.sphereLabels = labelsVisible;
      var cb = document.querySelector('#settingsList input[data-ui-key="sphereLabels"]');
      if (cb) cb.checked = labelsVisible;
    }
    if (persist !== false) {
      try {
        localStorage.setItem('qyx-labels-visible-v1', labelsVisible ? '1' : '0');
        if (uiPrefs) localStorage.setItem('qyx-ui-prefs-v1', JSON.stringify(uiPrefs));
      } catch (e) {}
    }
    if (showToast && window.QYX) {
      window.QYX.toast(labelsVisible ? '✦ 已显示星球标签' : '✦ 已隐藏星球标签（纯净视角）');
    }
  }

  function syncSpinIcons() {
    if (!spinToggle) return;
    var paused = !autoSpin || spinSpeed === 0;
    spinToggle.classList.toggle('is-paused', paused);
    spinToggle.setAttribute('aria-pressed', String(paused));
    spinToggle.title = paused ? '恢复星球自转' : '暂停星球自转';
  }

  function setSpinSpeed(val, persist, showToast) {
    var clamped = Math.max(-4, Math.min(4, Math.round(Number(val) * 10) / 10));
    if (!isFinite(clamped)) clamped = 1.0;
    spinSpeed = clamped;
    if (spinSpeedEl) spinSpeedEl.value = String(spinSpeed);
    if (spinSpeedValEl) spinSpeedValEl.textContent = (spinSpeed === 0 ? '0.0' : spinSpeed.toFixed(1)) + '×';
    if (spinSpeed !== 0 && !autoSpin) {
      autoSpin = true;
    }
    syncSpinIcons();
    if (persist !== false) {
      try { localStorage.setItem('qyx-spin-speed-v1', String(spinSpeed)); } catch (e) {}
    }
    if (showToast && window.QYX) {
      var dir = spinSpeed < 0 ? '反向 ' : (spinSpeed === 0 ? '已静止 ' : '');
      window.QYX.toast('✦ 星球转速：' + dir + spinSpeed.toFixed(1) + '×');
    }
  }

  var orbCache = document.createElement('canvas');
  var orbCacheRadius = 0, orbCacheKey = '';

  function buildOrbCache(rad, isLight) {
    var size = Math.ceil(rad * 2.7);
    if (size < 32) return;
    var pal = PALETTES[paletteIdx];
    orbCache.width = size;
    orbCache.height = size;
    orbCacheRadius = rad;
    orbCacheKey = (isLight ? 'L' : 'D') + paletteIdx;
    var octx = orbCache.getContext('2d');
    var c = size * 0.5;

    if (pal.isRGB) {
      // Vibrant Holographic Full-Spectrum Rainbow Orb (cached once, rotated at 120fps!)
      var conic = octx.createConicGradient ? octx.createConicGradient(0, c, c) : octx.createLinearGradient(c - rad, c - rad, c + rad, c + rad);
      conic.addColorStop(0.0, 'rgba(255, 42, 133, 0.42)');
      conic.addColorStop(0.17, 'rgba(255, 158, 0, 0.36)');
      conic.addColorStop(0.34, 'rgba(0, 245, 160, 0.38)');
      conic.addColorStop(0.52, 'rgba(0, 217, 245, 0.44)');
      conic.addColorStop(0.72, 'rgba(139, 92, 246, 0.44)');
      conic.addColorStop(0.88, 'rgba(236, 72, 153, 0.42)');
      conic.addColorStop(1.0, 'rgba(255, 42, 133, 0.42)');

      // Soft outer neon rainbow aura masked smoothly by radial fade
      octx.save();
      octx.fillStyle = conic;
      octx.beginPath();
      octx.arc(c, c, rad * 1.3, 0, Math.PI * 2);
      octx.fill();
      octx.globalCompositeOperation = 'destination-in';
      var mask = octx.createRadialGradient(c, c, rad * 0.72, c, c, rad * 1.3);
      mask.addColorStop(0, 'rgba(0,0,0,0.85)');
      mask.addColorStop(0.55, 'rgba(0,0,0,0.42)');
      mask.addColorStop(1, 'rgba(0,0,0,0)');
      octx.fillStyle = mask;
      octx.beginPath();
      octx.arc(c, c, rad * 1.3, 0, Math.PI * 2);
      octx.fill();
      octx.restore();

      // Deep holographic glass sphere interior
      var rgbBody = octx.createRadialGradient(c - rad * 0.3, c - rad * 0.32, rad * 0.06, c, c, rad);
      if (isLight) {
        rgbBody.addColorStop(0, 'rgba(255,255,255,0.92)');
        rgbBody.addColorStop(0.55, 'rgba(232,238,255,0.52)');
        rgbBody.addColorStop(0.88, 'rgba(168,85,247,0.22)');
        rgbBody.addColorStop(1, 'rgba(0,217,245,0.34)');
      } else {
        rgbBody.addColorStop(0, 'rgba(42,30,78,0.62)');
        rgbBody.addColorStop(0.48, 'rgba(10,12,24,0.78)');
        rgbBody.addColorStop(0.84, 'rgba(22,34,66,0.58)');
        rgbBody.addColorStop(1, 'rgba(0,217,245,0.38)');
      }
      octx.fillStyle = rgbBody;
      octx.beginPath();
      octx.arc(c, c, rad, 0, Math.PI * 2);
      octx.fill();

      // Crisp luminous rainbow Fresnel rim
      var rimConic = octx.createConicGradient ? octx.createConicGradient(0, c, c) : octx.createLinearGradient(c - rad, c - rad, c + rad, c + rad);
      rimConic.addColorStop(0.0, '#ff2a85');
      rimConic.addColorStop(0.18, '#ffae00');
      rimConic.addColorStop(0.36, '#00f5a0');
      rimConic.addColorStop(0.55, '#00d9f5');
      rimConic.addColorStop(0.76, '#a855f7');
      rimConic.addColorStop(1.0, '#ff2a85');
      octx.strokeStyle = rimConic;
      octx.lineWidth = 2.2;
      octx.beginPath();
      octx.arc(c, c, rad, 0, Math.PI * 2);
      octx.stroke();
      return;
    }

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
    velX = 0; velY = 0;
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
    rotY += 1.4;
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
    if (window.QYX) window.QYX.toast('✦ 模型形态：' + SHAPE_NAMES[shapeIdx] + ' · ' + SHAPE_SUBTITLES[shapeIdx]);
  }
  if (morphBtn) morphBtn.addEventListener('click', morphShape);
  if (pulseBtn) pulseBtn.addEventListener('click', function () { triggerGravityPulse(W * 0.5 + centerOffsetX, H * 0.5, true); });

  if (labelsToggle) {
    labelsToggle.addEventListener('click', function () {
      setLabelsVisible(!labelsVisible, true, true);
      playNoteIdx(labelsVisible ? 5 : 2, 0.045);
    });
  }
  if (spinToggle) {
    spinToggle.addEventListener('click', function () {
      var wasPaused = !autoSpin || spinSpeed === 0;
      if (wasPaused) {
        autoSpin = true;
        if (spinSpeed === 0) setSpinSpeed(1.0, true, false);
        else syncSpinIcons();
        if (window.QYX) window.QYX.toast('▶ 已恢复星球自转');
      } else {
        autoSpin = false;
        syncSpinIcons();
        if (window.QYX) window.QYX.toast('❚❚ 已暂停星球自转');
      }
    });
  }
  if (spinSpeedEl) {
    spinSpeedEl.addEventListener('input', function () {
      setSpinSpeed(spinSpeedEl.value, true, false);
    });
  }
  if (spinSpeedValEl) {
    spinSpeedValEl.addEventListener('click', function () {
      var curIdx = SPEED_PRESETS.findIndex(function (v) { return Math.abs(v - spinSpeed) < 0.05; });
      var nextVal = SPEED_PRESETS[(curIdx + 1) % SPEED_PRESETS.length];
      setSpinSpeed(nextVal, true, true);
      playNoteIdx((curIdx + 3) % PENTATONIC.length, 0.045);
    });
  }
  if (zoomInBtn) zoomInBtn.addEventListener('click', function () { targetZoom = Math.min(1.38, targetZoom + 0.14); });
  if (zoomOutBtn) zoomOutBtn.addEventListener('click', function () { targetZoom = Math.max(0.76, targetZoom - 0.14); });

  if (brandReset) {
    brandReset.addEventListener('click', function (e) {
      e.preventDefault();
      if (playMode) stopPlayMode();
      setCategory('all');
      targetZoom = 1.0; focusActive = false; autoSpin = true; setSpinSpeed(1.0, true, false); velY = 0.003; velX = 0;
      syncSpinIcons();
    });
  }

  /* ---------------------------------------------------------
     8.5 Customizable UI Visibility Settings & Startup Onboarding Tour
     --------------------------------------------------------- */
  var UI_PREF_DEFAULTS = {
    introHeader: true,
    quickLocate: true,
    rightMusic: true,
    sphereLabels: true,
    ctrlDock: true,
    catDock: true,
    miniPlayer: true,
    clock: true,
    rightMeta: true
  };
  var uiPrefs = Object.assign({}, UI_PREF_DEFAULTS);
  var settingsBtn = document.getElementById('settingsBtn');
  var settingsModal = document.getElementById('settingsModal');
  var settingsClose = document.getElementById('settingsClose');
  var settingsZen = document.getElementById('settingsZen');
  var settingsReset = document.getElementById('settingsReset');
  var settingsReplayTour = document.getElementById('settingsReplayTour');
  var settingInputs = Array.prototype.slice.call(document.querySelectorAll('#settingsList input[data-ui-key]'));

  var UI_ATTR_MAP = {
    introHeader: 'data-hide-intro',
    quickLocate: 'data-hide-locate',
    rightMusic: 'data-hide-music',
    ctrlDock: 'data-hide-ctrl',
    catDock: 'data-hide-cat',
    miniPlayer: 'data-hide-mini',
    clock: 'data-hide-clock',
    rightMeta: 'data-hide-meta'
  };

  function applyUiPrefs(persist) {
    Object.keys(UI_ATTR_MAP).forEach(function (k) {
      if (!appEl) return;
      if (uiPrefs[k] === false) appEl.setAttribute(UI_ATTR_MAP[k], '1');
      else appEl.removeAttribute(UI_ATTR_MAP[k]);
    });
    setLabelsVisible(uiPrefs.sphereLabels !== false, false, false);
    settingInputs.forEach(function (inp) {
      var key = inp.getAttribute('data-ui-key');
      if (key && key in uiPrefs) inp.checked = uiPrefs[key] !== false;
    });
    if (persist !== false) {
      try {
        localStorage.setItem('qyx-ui-prefs-v1', JSON.stringify(uiPrefs));
        localStorage.setItem('qyx-labels-visible-v1', uiPrefs.sphereLabels !== false ? '1' : '0');
      } catch (e) {}
    }
  }

  function openSettings() {
    if (!settingsModal) return;
    settingInputs.forEach(function (inp) {
      var key = inp.getAttribute('data-ui-key');
      if (key && key in uiPrefs) inp.checked = uiPrefs[key] !== false;
    });
    settingsModal.hidden = false;
  }
  function closeSettings() {
    if (settingsModal) settingsModal.hidden = true;
  }

  if (settingsBtn) settingsBtn.addEventListener('click', openSettings);
  if (settingsClose) settingsClose.addEventListener('click', closeSettings);
  if (settingsModal) {
    settingsModal.addEventListener('click', function (e) {
      if (e.target === settingsModal) closeSettings();
    });
  }
  settingInputs.forEach(function (inp) {
    inp.addEventListener('change', function () {
      var key = inp.getAttribute('data-ui-key');
      if (!key) return;
      uiPrefs[key] = inp.checked;
      applyUiPrefs(true);
      playNoteIdx(inp.checked ? 5 : 2, 0.035);
    });
  });
  if (settingsZen) {
    settingsZen.addEventListener('click', function () {
      uiPrefs = Object.assign({}, UI_PREF_DEFAULTS, {
        introHeader: false,
        quickLocate: false,
        rightMusic: false,
        sphereLabels: false,
        ctrlDock: false,
        catDock: false,
        miniPlayer: false,
        rightMeta: false
      });
      applyUiPrefs(true);
      closeSettings();
      if (window.QYX) window.QYX.toast('✦ 已进入纯净沉浸模式，点右上设置图标可随时恢复');
    });
  }
  if (settingsReset) {
    settingsReset.addEventListener('click', function () {
      uiPrefs = Object.assign({}, UI_PREF_DEFAULTS);
      applyUiPrefs(true);
      playChordSweep();
      if (window.QYX) window.QYX.toast('✦ 已恢复全部界面模块显示');
    });
  }

  // Interactive Startup Onboarding Spotlight Tour
  var tourOverlay = document.getElementById('tourOverlay');
  var tourSpotlight = document.getElementById('tourSpotlight');
  var tourCard = document.getElementById('tourCard');
  var tourStepBadge = document.getElementById('tourStepBadge');
  var tourTitle = document.getElementById('tourTitle');
  var tourDesc = document.getElementById('tourDesc');
  var tourKeys = document.getElementById('tourKeys');
  var tourDots = document.getElementById('tourDots');
  var tourPrev = document.getElementById('tourPrev');
  var tourNext = document.getElementById('tourNext');
  var tourSkip = document.getElementById('tourSkip');

  var TOUR_ALL_STEPS = [
    {
      orbCenter: true,
      title: '欢迎来到 QYX 3D 交互空间站',
      desc: '全站作品、摄影存档、个人歌单与实用资源都凝聚在这颗实时 3D 星球上，支持自由拖拽、缩放与音频流光律动。',
      keys: [['拖拽', '旋转星球'], ['滚轮', '缩放视角'], ['双击 / Space', '引力冲击波'], ['点击节点', '展开详情']]
    },
    {
      selector: '.hud-actions',
      pad: 8,
      radius: 999,
      title: '顶部功能工具栏',
      desc: '这里集合了「音频响应」、「星轨捕手」3D 流星小游戏、全局检索、交互合成音效、界面显示设置与深浅主题切换。',
      keys: [['音频响应', '开启律动'], ['星轨捕手', '30s 小游戏'], ['⌘K', '全局搜索'], ['设置图标', '自定义界面']]
    },
    {
      selector: '#railIndex',
      pad: 8,
      radius: 18,
      title: '精选直达与球面探索进度',
      desc: '点击精选项目可直接旋转定位到对应节点；底部会记录 18 个球面节点的探索进度，点「随机跃迁」探索未发现内容。',
      keys: [['01–05', '一键直达'], ['探索进度', '收集全部节点'], ['随机跃迁', '探索未知']]
    },
    {
      selector: '#musicRail',
      fallback: '#audioReactBtn',
      pad: 8,
      radius: 18,
      title: '歌单播放与液态流光律动',
      desc: '直接点播你的歌单歌曲，或切换到「电脑音」捕捉系统/标签页音频，驱动星球与三层液态流光日冕随音乐实时律动。',
      keys: [['▶ 播放', '驱动星球律动'], ['电脑音', '跟随其他音乐'], ['本地试听', '支持拖入 MP3']]
    },
    {
      selector: '.ctrl-dock',
      pad: 8,
      radius: 999,
      title: '星球操控舱与纯净视角',
      desc: '切换 4 种 3D 空间形态、炫彩 RGB 流光皮肤、一键隐藏/显示球面全部标签、暂停自转与无级调节转速倍率。',
      keys: [['SPHERE', '4 种 3D 形态'], ['RGB', '炫彩流光皮肤'], ['👁 图标', '隐藏全部标签'], ['❚❚ / 1.0×', '暂停与调速']]
    }
  ];

  var activeTourSteps = [];
  var tourIdx = 0;

  function resolveTourTarget(step) {
    if (step.orbCenter) return null;
    var el = step.selector ? document.querySelector(step.selector) : null;
    if (el) {
      var r = el.getBoundingClientRect();
      if (r.width > 8 && r.height > 8) return el;
    }
    if (step.fallback) {
      var fb = document.querySelector(step.fallback);
      if (fb) {
        var fr = fb.getBoundingClientRect();
        if (fr.width > 8 && fr.height > 8) return fb;
      }
    }
    return null;
  }

  function positionTourStep() {
    if (!tourOverlay || tourOverlay.hidden || !activeTourSteps.length) return;
    var step = activeTourSteps[tourIdx];
    var vw = window.innerWidth;
    var vh = window.innerHeight;
    var rect;

    if (step.orbCenter) {
      var orbD = Math.min(vw, vh) * (vw <= 640 ? 0.68 : 0.6);
      rect = {
        left: vw * 0.5 - orbD * 0.5,
        top: vh * 0.5 - orbD * 0.5,
        width: orbD,
        height: orbD,
        radius: 999
      };
    } else {
      var targetEl = resolveTourTarget(step);
      if (targetEl) {
        var r = targetEl.getBoundingClientRect();
        var pad = step.pad || 8;
        rect = {
          left: Math.max(6, r.left - pad),
          top: Math.max(6, r.top - pad),
          width: Math.min(vw - 12, r.width + pad * 2),
          height: Math.min(vh - 12, r.height + pad * 2),
          radius: step.radius || 16
        };
      } else {
        rect = { left: vw * 0.5 - 120, top: vh * 0.5 - 120, width: 240, height: 240, radius: 999 };
      }
    }

    if (tourSpotlight) {
      tourSpotlight.style.left = Math.round(rect.left) + 'px';
      tourSpotlight.style.top = Math.round(rect.top) + 'px';
      tourSpotlight.style.width = Math.round(rect.width) + 'px';
      tourSpotlight.style.height = Math.round(rect.height) + 'px';
      tourSpotlight.style.borderRadius = (rect.radius === 999 ? '50%' : rect.radius + 'px');
    }

    if (tourCard) {
      var cardW = Math.min(370, vw - 28);
      var cardH = tourCard.offsetHeight || 225;
      var gap = 16;
      var left, top;

      if (vw <= 720) {
        left = (vw - cardW) * 0.5;
        var spotCenterY = rect.top + rect.height * 0.5;
        if (spotCenterY > vh * 0.52) {
          top = Math.max(14, rect.top - cardH - gap);
        } else {
          top = Math.min(vh - cardH - 18, rect.top + rect.height + gap);
        }
      } else if (step.orbCenter) {
        left = (vw - cardW) * 0.5;
        top = Math.min(vh - cardH - 22, rect.top + rect.height - cardH * 0.45);
      } else if (rect.left > cardW + gap + 24 && rect.height > vh * 0.32) {
        // Spotlight on right side -> place card to its left
        left = rect.left - cardW - gap;
        top = rect.top + (rect.height - cardH) * 0.35;
      } else if (vw - (rect.left + rect.width) > cardW + gap + 24 && rect.height > vh * 0.32) {
        // Spotlight on left side -> place card to its right
        left = rect.left + rect.width + gap;
        top = rect.top + (rect.height - cardH) * 0.35;
      } else if (rect.top > cardH + gap + 20) {
        // Spotlight near bottom -> place card above
        left = rect.left + rect.width * 0.5 - cardW * 0.5;
        top = rect.top - cardH - gap;
      } else {
        // Spotlight near top -> place card below
        left = rect.left + rect.width * 0.5 - cardW * 0.5;
        top = rect.top + rect.height + gap;
      }

      left = Math.max(14, Math.min(vw - cardW - 14, left));
      top = Math.max(14, Math.min(vh - cardH - 14, top));
      tourCard.style.left = Math.round(left) + 'px';
      tourCard.style.top = Math.round(top) + 'px';
    }
  }

  function renderTourStep() {
    if (!activeTourSteps.length) { endTour(true); return; }
    var step = activeTourSteps[tourIdx];
    var total = activeTourSteps.length;
    if (tourStepBadge) tourStepBadge.textContent = 'GUIDE ' + String(tourIdx + 1).padStart(2, '0') + ' / ' + String(total).padStart(2, '0');
    if (tourTitle) tourTitle.textContent = step.title;
    if (tourDesc) tourDesc.textContent = step.desc;
    if (tourKeys) {
      tourKeys.innerHTML = (step.keys || []).map(function (kv) {
        return '<span class="tour-key-chip"><b>' + escHtml(kv[0]) + '</b>' + escHtml(kv[1]) + '</span>';
      }).join('');
    }
    if (tourDots) {
      tourDots.innerHTML = activeTourSteps.map(function (_, i) {
        return '<i' + (i === tourIdx ? ' class="is-active"' : '') + '></i>';
      }).join('');
    }
    if (tourPrev) tourPrev.disabled = tourIdx === 0;
    if (tourNext) tourNext.textContent = tourIdx === total - 1 ? '开始探索 ✦' : '下一步 →';
    positionTourStep();
  }

  function startTour(force) {
    if (!tourOverlay) return;
    if (!force) {
      try { if (localStorage.getItem('qyx-tour-done-v1') === '1') return; } catch (e) {}
    }
    closeInspector();
    closeSettings();
    activeTourSteps = TOUR_ALL_STEPS.filter(function (step) {
      return step.orbCenter || Boolean(resolveTourTarget(step));
    });
    if (!activeTourSteps.length) return;
    tourIdx = 0;
    tourOverlay.hidden = false;
    renderTourStep();
    window.requestAnimationFrame(positionTourStep);
  }

  function endTour(markDone) {
    if (tourOverlay) tourOverlay.hidden = true;
    if (markDone !== false) {
      try { localStorage.setItem('qyx-tour-done-v1', '1'); } catch (e) {}
    }
  }

  if (tourPrev) tourPrev.addEventListener('click', function () {
    if (tourIdx > 0) { tourIdx--; renderTourStep(); }
  });
  if (tourNext) tourNext.addEventListener('click', function () {
    if (tourIdx < activeTourSteps.length - 1) { tourIdx++; renderTourStep(); }
    else { endTour(true); if (window.QYX) window.QYX.toast('✦ 欢迎探索 QYX 3D 空间站，右上设置可自定义界面'); }
  });
  if (tourSkip) tourSkip.addEventListener('click', function () { endTour(true); });
  if (tourOverlay) {
    tourOverlay.addEventListener('click', function (e) {
      if (e.target === tourOverlay) endTour(true);
    });
  }
  if (settingsReplayTour) {
    settingsReplayTour.addEventListener('click', function () {
      closeSettings();
      startTour(true);
    });
  }
  window.addEventListener('resize', positionTourStep, { passive: true });

  // Restore saved spectrum skin (default: RGB holographic skin = 1), planet spin speed & UI visibility preferences
  try {
    var savedPalRaw = localStorage.getItem('qyx-palette-v2');
    var savedPal = savedPalRaw !== null ? parseInt(savedPalRaw, 10) : 1;
    if (!isNaN(savedPal) && savedPal >= 0 && savedPal < PALETTES.length) applyPalette(savedPal, false);
    else applyPalette(1, false);
    var savedSpd = localStorage.getItem('qyx-spin-speed-v1');
    if (savedSpd !== null && savedSpd !== '') setSpinSpeed(Number(savedSpd), false, false);
    else setSpinSpeed(1.0, false, false);
    var savedPrefsRaw = localStorage.getItem('qyx-ui-prefs-v1');
    if (savedPrefsRaw) {
      var parsedPrefs = JSON.parse(savedPrefsRaw);
      if (parsedPrefs && typeof parsedPrefs === 'object') {
        Object.keys(UI_PREF_DEFAULTS).forEach(function (k) {
          if (typeof parsedPrefs[k] === 'boolean') uiPrefs[k] = parsedPrefs[k];
        });
      }
    } else {
      var savedLbl = localStorage.getItem('qyx-labels-visible-v1');
      if (savedLbl === '0') uiPrefs.sphereLabels = false;
    }
    applyUiPrefs(false);
  } catch (e) {
    applyPalette(1, false);
    setSpinSpeed(1.0, false, false);
    applyUiPrefs(false);
  }

  // Launch interactive onboarding tour automatically on first visit
  window.setTimeout(function () { startTour(false); }, 480);

  /* ---------------------------------------------------------
     9. Drag, Double-Click Pulse, Local Audio Drop & Keyboard
     --------------------------------------------------------- */
  var dragging = false, moved = false, lastX = 0, lastY = 0;

  viewport.addEventListener('pointerdown', function (e) {
    if (playMode) { handleGameShot(e.clientX, e.clientY); return; }
    if (e.target.closest('.s-node')) return;
    dragging = true; moved = false; focusActive = false;
    lastX = e.clientX; lastY = e.clientY;
    viewport.classList.add('is-dragging');
    if (viewport.setPointerCapture) viewport.setPointerCapture(e.pointerId);
  });

  viewport.addEventListener('pointermove', function (e) {
    if (!dragging) return;
    var dx = e.clientX - lastX, dy = e.clientY - lastY;
    if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
    lastX = e.clientX; lastY = e.clientY;
    velY = dx * 0.0052; velX = -dy * 0.0052;
    rotY += velY; rotX = Math.max(-1.3, Math.min(1.3, rotX + velX));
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

  // Allow dropping local MP3/WAV files directly onto the page to play immediately!
  window.addEventListener('dragover', function (e) { e.preventDefault(); });
  window.addEventListener('drop', function (e) {
    e.preventDefault();
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
      addLocalAudioFiles(e.dataTransfer.files);
    }
  });

  window.addEventListener('keydown', function (e) {
    if (tourOverlay && !tourOverlay.hidden) {
      if (e.key === 'Escape') { e.preventDefault(); endTour(true); }
      else if (e.key === 'ArrowRight' || e.key === 'Enter') {
        e.preventDefault();
        if (tourIdx < activeTourSteps.length - 1) { tourIdx++; renderTourStep(); }
        else endTour(true);
      } else if (e.key === 'ArrowLeft' && tourIdx > 0) {
        e.preventDefault();
        tourIdx--;
        renderTourStep();
      }
      return;
    }
    if (settingsModal && !settingsModal.hidden) {
      if (e.key === 'Escape') { e.preventDefault(); closeSettings(); }
      return;
    }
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
     10. Batched 60–120 FPS Audio-Reactive Render Loop
     --------------------------------------------------------- */
  var W = 0, H = 0, dpr = 1, raf = 0, frameCount = 0;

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
    ctx.lineWidth = 1 + audioBass * 1.2;
    ctx.beginPath();
    for (var s = 0; s <= steps; s++) {
      var a = (s / steps) * Math.PI * 2;
      var rx = Math.cos(a) * rRing, rz = Math.sin(a) * rRing;
      var y1 = -rz * sinTX, z1 = rz * cosTX;
      var x2 = rx * cosTZ - y1 * sinTZ, y2 = rx * sinTZ + y1 * cosTZ;
      var persp = 3.2 / (3.2 - z1 / radius);
      var px = cx + x2 * persp, py = cy + y2 * persp;
      if (s === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();

    var prx = Math.cos(pulseAngle) * rRing, prz = Math.sin(pulseAngle) * rRing;
    var py1 = -prz * sinTX, pz1 = prz * cosTX;
    var px2 = prx * cosTZ - py1 * sinTZ, py2 = prx * sinTZ + py1 * cosTZ;
    var pp = 3.2 / (3.2 - pz1 / radius);
    ctx.fillStyle = pulseCol;
    ctx.beginPath();
    ctx.arc(cx + px2 * pp, cy + py2 * pp, (2.5 + audioHigh * 2.5) * pp, 0, Math.PI * 2);
    ctx.fill();
  }

  function render(ts) {
    frameCount++;
    var dt = lastFrameTs ? Math.min(48, Math.max(4, (ts || 0) - lastFrameTs)) : 16.6;
    lastFrameTs = ts || 0;

    ctx.clearRect(0, 0, W, H);
    var isLight = root.dataset.theme === 'light';
    var pal = PALETTES[paletteIdx];
    var isRGB = Boolean(pal.isRGB);
    var cacheKey = (isLight ? 'L' : 'D') + paletteIdx;

    // 0. Sample Real-Time Audio FFT Spectrum (Live AnalyserNode + Seamless Mobile/iOS Real-Envelope Fallback, Zero GC!)
    var audioActive = reactMode !== 'off' && ((reactMode === 'web' && isTrackPlaying()) || (reactMode === 'system' && Boolean(analyser)));
    if (audioActive) {
      var bNow = 0, lmNow = 0, mNow = 0, hNow = 0;
      var readFromFallback = (reactMode === 'web' && useEnvelopeFallback);

      if (!readFromFallback && analyser) {
        analyser.getByteFrequencyData(freqData);
        var bSum = 0, lmSum = 0, mSum = 0, hSum = 0;
        for (var bi = 1; bi < 6; bi++) bSum += freqData[bi];
        for (var lmi = 6; lmi < 16; lmi++) lmSum += freqData[lmi];
        for (var mi = 16; mi < 38; mi++) mSum += freqData[mi];
        for (var hi = 38; hi < 84; hi++) hSum += freqData[hi];
        var rawTotal = bSum + lmSum + mSum + hSum;

        if (rawTotal > 0) {
          zeroFftFrames = 0;
          bNow = Math.min(1, (bSum / (5 * 255)) * 1.18);
          lmNow = Math.min(1, (lmSum / (10 * 255)) * 1.35);
          mNow = Math.min(1, (mSum / (22 * 255)) * 1.65);
          hNow = Math.min(1, (hSum / (46 * 255)) * 2.1);
        } else if (reactMode === 'web' && audioEl && audioEl.currentTime > 0.18) {
          // Watchdog: if mobile browser WebKit/WebView returns all-zero FFT while audio plays, engage real envelope!
          zeroFftFrames++;
          if (zeroFftFrames > 14) {
            useEnvelopeFallback = true;
            readFromFallback = true;
          }
        }
      }

      if (readFromFallback && !trackLoading) {
        sampleTrackFallback(fallbackBands);
        bNow = fallbackBands[0];
        lmNow = fallbackBands[1];
        mNow = fallbackBands[2];
        hNow = fallbackBands[3];
      }

      audioBass += (bNow - audioBass) * 0.14;
      audioLowMid += (lmNow - audioLowMid) * 0.13;
      audioMid += (mNow - audioMid) * 0.14;
      audioHigh += (hNow - audioHigh) * 0.16;

      var deltaB = bNow - prevBass;
      if (deltaB > 0.08 && bNow > 0.34) {
        audioPunch = Math.min(1, audioPunch + deltaB * 2.2);
      }
      audioPunch *= 0.89;

      // Expressive Beat Detection -> Radiant Shockwave Ring
      if (deltaB > 0.15 && bNow > 0.46 && (ts - lastBeatAt) > 540) {
        lastBeatAt = ts;
        var beatCol = isRGB ? ('hsl(' + Math.round(rgbHue) + ',98%,66%)') : pal.bright;
        pulses.push({ x: W * 0.5 + centerOffsetX, y: H * 0.5, r: Math.min(W, H) * 0.29 * zoom, maxR: Math.min(W, H) * 0.50 * zoom, alpha: 0.58, color: beatCol });
      }
      prevBass = bNow;
    } else {
      audioBass *= 0.9;
      audioLowMid *= 0.9;
      audioMid *= 0.9;
      audioHigh *= 0.9;
      audioPunch *= 0.86;
      prevBass = 0;
    }

    // Dynamic Full-Spectrum RGB Hue Progression
    if (isRGB) {
      rgbHue = (rgbHue + dt * (0.05 + audioBass * 0.06)) % 360;
      if (frameCount % 6 === 0) {
        var h1 = Math.round(rgbHue);
        var h2 = (h1 + 115) % 360;
        var h3 = (h1 + 225) % 360;
        root.style.setProperty('--gold', 'hsl(' + h1 + ',94%,62%)');
        root.style.setProperty('--gold-bright', 'hsl(' + h2 + ',96%,68%)');
        root.style.setProperty('--gold-line', 'hsla(' + h1 + ',94%,62%,0.52)');
        root.style.setProperty('--gold-soft', 'hsla(' + h1 + ',94%,62%,0.16)');
        root.style.setProperty('--sapphire', 'hsl(' + h3 + ',94%,66%)');
      }
    }

    // Spring recoil for Gravity Pulse
    radialVel += -radialForce * 0.14;
    radialVel *= 0.84;
    radialForce += radialVel;

    zoom += (targetZoom - zoom) * 0.085;
    var leftRailShown = W > 1120 && (uiPrefs.introHeader !== false || uiPrefs.quickLocate !== false);
    var rightRailShown = W > 1120 && uiPrefs.rightMusic !== false;
    var idleOffset = (!playMode && leftRailShown && !rightRailShown)
      ? Math.min(W * 0.085, 104)
      : ((!playMode && !leftRailShown && rightRailShown) ? -Math.min(W * 0.085, 104) : 0);
    var inspectOffset = W > 820 ? -Math.min(W * 0.16, 205) : 0;
    var targetShift = playMode ? 0 : (activeNodeIdx !== -1 ? inspectOffset : idleOffset);
    centerOffsetX += (targetShift - centerOffsetX) * 0.085;

    if (audioActive && autoSpin && !dragging) {
      focusActive = false;
    }

    if (focusActive) {
      rotY += (targetRotY - rotY) * 0.095;
      rotX += (targetRotX - rotX) * 0.095;
    } else if (!dragging) {
      velX *= 0.93;
      var baseSpin = (playMode ? 0.0055 : 0.0022) * spinSpeed;
      var audioSpinBoost = spinSpeed !== 0 ? (audioBass * 0.0025 * (spinSpeed < 0 ? -1 : 1)) : 0;
      var cruise = autoSpin ? (baseSpin + audioSpinBoost) : 0;
      velY += (cruise - velY) * 0.045;
      rotY += velY;
      rotX = Math.max(-1.22, Math.min(1.22, rotX + velX));
    }

    ringPhase += dt * (0.00055 + audioMid * 0.00022) * (autoSpin ? (spinSpeed === 0 ? 0.15 : spinSpeed) : 0);

    var cx = W * 0.5 + centerOffsetX;
    var cy = H * 0.5 - (W <= 820 && activeNodeIdx !== -1 ? H * 0.16 : 0) + (W <= 640 && activeNodeIdx === -1 ? 10 : 0);
    var baseRadius = Math.min(W, H) * (W <= 640 ? 0.355 : (W <= 820 ? 0.34 : 0.315)) * zoom;
    var radius = baseRadius * (1 + radialForce * 0.45 + audioBass * 0.095 + audioPunch * 0.04);
    var cosX = Math.cos(rotX), sinX = Math.sin(rotX);
    var cosY = Math.cos(rotY), sinY = Math.sin(rotY);

    // Pre-build 1 single RGB holographic linear gradient across the sphere (reused across mesh, dots & spectrum!)
    var rgbGrad = null;
    var rgbGradSoft = null;
    if (isRGB) {
      var gh = rgbHue;
      rgbGrad = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
      rgbGrad.addColorStop(0.0, 'hsl(' + Math.round(gh) + ', 96%, 64%)');
      rgbGrad.addColorStop(0.33, 'hsl(' + Math.round((gh + 95) % 360) + ', 96%, 62%)');
      rgbGrad.addColorStop(0.66, 'hsl(' + Math.round((gh + 195) % 360) + ', 96%, 64%)');
      rgbGrad.addColorStop(1.0, 'hsl(' + Math.round((gh + 290) % 360) + ', 96%, 66%)');

      rgbGradSoft = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
      rgbGradSoft.addColorStop(0.0, 'hsla(' + Math.round(gh) + ', 95%, 64%, 0.42)');
      rgbGradSoft.addColorStop(0.35, 'hsla(' + Math.round((gh + 110) % 360) + ', 95%, 62%, 0.42)');
      rgbGradSoft.addColorStop(0.7, 'hsla(' + Math.round((gh + 220) % 360) + ', 95%, 64%, 0.42)');
      rgbGradSoft.addColorStop(1.0, 'hsla(' + Math.round((gh + 320) % 360) + ', 95%, 66%, 0.42)');
    }

    // 1. Batched ambient deep-space parallax dust
    ctx.fillStyle = isRGB
      ? ('hsla(' + Math.round((rgbHue + 180) % 360) + ',90%,72%,0.34)')
      : (isLight ? 'rgba(15,23,42,0.16)' : 'rgba(216,228,255,0.24)');
    ctx.beginPath();
    for (var s = 0; s < 48; s++) {
      var bx = ((bgStars[s * 3] * W - rotY * 22 * bgStars[s * 3 + 2]) % W + W) % W;
      var by = ((bgStars[s * 3 + 1] * H + rotX * 18 * bgStars[s * 3 + 2]) % H + H) % H;
      var br = bgStars[s * 3 + 2] * (1 + audioHigh * 0.7);
      ctx.moveTo(bx + br, by);
      ctx.arc(bx, by, br, 0, Math.PI * 2);
    }
    ctx.fill();

    // 2. Cached Volumetric Fresnel Glass Orb + Dual Orbital Rings
    if (shapeIdx === 0) {
      var roundedRad = Math.round(baseRadius);
      if (Math.abs(roundedRad - orbCacheRadius) > 4 || orbCacheKey !== cacheKey) {
        buildOrbCache(roundedRad, isLight);
      }
      if (orbCache.width > 0) {
        var drawSize = orbCache.width * (radius / Math.max(1, orbCacheRadius));
        var half = drawSize * 0.5;
        if (isRGB) {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate((ts || 0) * 0.00075);
          ctx.drawImage(orbCache, -half, -half, drawSize, drawSize);
          ctx.restore();
        } else {
          ctx.drawImage(orbCache, cx - half, cy - half, drawSize, drawSize);
        }
      }
      var ringColA = isRGB ? rgbGradSoft : pal.ringA;
      var ringColB = isRGB ? ('hsla(' + Math.round((rgbHue + 150) % 360) + ',96%,64%,0.34)') : pal.ringB;
      var pulseColA = isRGB ? ('hsl(' + Math.round((rgbHue + 40) % 360) + ',98%,70%)') : pal.pulseA;
      var pulseColB = isRGB ? ('hsl(' + Math.round((rgbHue + 210) % 360) + ',98%,68%)') : pal.pulseB;
      drawOrbitalRing(cx, cy, radius, 1.16 + rotX * 0.2, 0.36, ringPhase, ringColA, pulseColA);
      drawOrbitalRing(cx, cy, radius * 1.07, -1.08 + rotX * 0.18, -0.44, -ringPhase * 0.78 + 2.1, ringColB, pulseColB);
    }

    // 2.5 Bespoke Shape-Specific Audio-Reactive Visualizers
    // 0: SPHERE (unchanged 3-Layer Liquid-Silk Aurora Corona)
    // 1: TORUS  (3D Electromagnetic Toroidal Plasma Portal & 16 Pulsing Flux Coils)
    // 2: HELIX  (3D Twin DNA Plasma Ribbons, 26 FFT Base-Pair Equalizer Rungs & Photons)
    // 3: GALAXY (3D Pulsar Galactic Core, 3 Flowing Spiral Nebula Arms & Acoustic Starbursts)
    var totalEnergy = audioBass + audioLowMid + audioMid + audioHigh;
    var targetCorona = (audioActive && totalEnergy > 0.01) ? Math.min(1, 0.52 + totalEnergy * 0.55) : 0;
    coronaAlpha += (targetCorona - coronaAlpha) * 0.1;
    if (coronaAlpha > 0.01) {
      coronaPhase += dt * (0.00105 + audioMid * 0.0024 + audioBass * 0.0018 + audioPunch * 0.002);
      ctx.save();
      if (!isLight) ctx.globalCompositeOperation = 'lighter';

      if (shapeIdx === 0) {
        // ── SPHERE: Keep Existing 3-Layer Liquid-Silk Aurora Corona Unchanged ──
        var rInner = radius * 0.985;
        var punchLift = audioPunch * 0.065;
        var maxReach = radius * (0.24 + audioBass * 0.28 + audioMid * 0.18 + punchLift);
        var baseSpinOff = rotY * 0.38;

        var layers = [
          [ 0.78, 0.085 + punchLift * 0.85, 0.125 * audioBass + 0.022, 0.098 * audioLowMid + 0.018, 0.052 * audioMid, 0.022 * audioHigh, 0.0,  isLight ? 0.28 : 0.34, 0.42, 1.25],
          [-1.08, 0.052 + punchLift * 0.65, 0.098 * audioLowMid + 0.016, 0.115 * audioBass + 0.018, 0.078 * audioMid, 0.036 * audioHigh, 2.09, isLight ? 0.34 : 0.40, 0.78, 1.85],
          [ 1.42, 0.028 + punchLift * 0.45, 0.065 * audioMid + 0.012, 0.082 * audioLowMid + 0.014, 0.088 * audioHigh + 0.014, 0.048 * audioMid, 4.18, isLight ? 0.30 : 0.36, 0.95, 1.5]
        ];

        for (var li = 0; li < 3; li++) {
          var L = layers[li];
          var ph = coronaPhase * L[0] + L[6] + baseSpinOff * (li === 1 ? -0.65 : 0.75);
          var ph2 = ph * 1.15;
          var ph3 = -ph * 0.88 + L[6];
          var ph5 = ph * 1.5 + 1.3;
          var ph7 = -ph * 1.75 + 2.6;
          var baseL = L[1], a2 = L[2], a3 = L[3], a5 = L[4], a7 = L[5];

          for (var wi = 0; wi < WAVE_SEGS; wi++) {
            var th = (wi / WAVE_SEGS) * Math.PI * 2;
            var harmonic =
              a2 * (0.52 + 0.48 * Math.sin(2 * th + ph2)) +
              a3 * (0.52 + 0.48 * Math.cos(3 * th + ph3)) +
              a5 * (0.50 + 0.50 * Math.sin(5 * th + ph5)) +
              a7 * (0.50 + 0.50 * Math.cos(7 * th + ph7));
            var rWave = rInner + radius * (baseL + harmonic) * (0.45 + coronaAlpha * 0.55);
            waveX[wi] = cx + waveCos[wi] * rWave;
            waveY[wi] = cy + waveSin[wi] * rWave;
          }

          var mx0 = (waveX[WAVE_SEGS - 1] + waveX[0]) * 0.5;
          var my0 = (waveY[WAVE_SEGS - 1] + waveY[0]) * 0.5;

          ctx.beginPath();
          ctx.moveTo(mx0, my0);
          for (var ci = 0; ci < WAVE_SEGS; ci++) {
            var cn = (ci + 1) % WAVE_SEGS;
            ctx.quadraticCurveTo(waveX[ci], waveY[ci], (waveX[ci] + waveX[cn]) * 0.5, (waveY[ci] + waveY[cn]) * 0.5);
          }
          ctx.closePath();
          ctx.moveTo(cx + rInner, cy);
          ctx.arc(cx, cy, rInner, 0, Math.PI * 2, true);

          var rOuterGrad = rInner + Math.max(36, maxReach * (1.38 - li * 0.14));
          var grad = ctx.createRadialGradient(cx, cy, rInner * 0.96, cx, cy, rOuterGrad);
          if (isRGB) {
            var hLayer = Math.round((rgbHue + li * 115) % 360);
            var hTip = (hLayer + 72) % 360;
            grad.addColorStop(0.0, 'hsla(' + hLayer + ', 98%, 64%, 0.95)');
            grad.addColorStop(0.55, 'hsla(' + hTip + ', 96%, 60%, 0.58)');
            grad.addColorStop(1.0, 'hsla(' + hTip + ', 95%, 56%, 0.04)');
          } else if (li === 0) {
            grad.addColorStop(0.0, pal.secondary);
            grad.addColorStop(0.6, pal.ringB);
            grad.addColorStop(1.0, 'rgba(0,0,0,0)');
          } else if (li === 1) {
            grad.addColorStop(0.0, pal.primary);
            grad.addColorStop(0.62, pal.ringA);
            grad.addColorStop(1.0, 'rgba(0,0,0,0)');
          } else {
            grad.addColorStop(0.0, pal.bright);
            grad.addColorStop(0.58, pal.ringA);
            grad.addColorStop(1.0, 'rgba(0,0,0,0)');
          }

          ctx.fillStyle = grad;
          ctx.globalAlpha = Math.min(0.62, (L[7] + audioBass * 0.14 + audioPunch * 0.1) * coronaAlpha);
          ctx.fill('evenodd');

          ctx.beginPath();
          ctx.moveTo(mx0, my0);
          for (var ci2 = 0; ci2 < WAVE_SEGS; ci2++) {
            var cn2 = (ci2 + 1) % WAVE_SEGS;
            ctx.quadraticCurveTo(waveX[ci2], waveY[ci2], (waveX[ci2] + waveX[cn2]) * 0.5, (waveY[ci2] + waveY[cn2]) * 0.5);
          }
          ctx.closePath();
          ctx.strokeStyle = isRGB
            ? (li === 0 ? ('hsl(' + Math.round((rgbHue + 210) % 360) + ', 96%, 66%)') : li === 1 ? rgbGrad : ('hsl(' + Math.round((rgbHue + 55) % 360) + ', 98%, 76%)'))
            : (li === 0 ? pal.secondary : li === 1 ? pal.primary : pal.bright);
          ctx.lineWidth = L[9] + audioBass * 0.7;
          ctx.globalAlpha = Math.min(1, L[8] * coronaAlpha * (isLight ? 0.72 : 1));
          ctx.stroke();
        }

        ctx.beginPath();
        ctx.arc(cx, cy, rInner + 0.8, 0, Math.PI * 2);
        ctx.strokeStyle = isRGB ? rgbGrad : pal.bright;
        ctx.lineWidth = 2.0 + audioBass * 4.2 + audioPunch * 2.4;
        ctx.globalAlpha = Math.min(0.95, (0.36 + audioBass * 0.46 + audioPunch * 0.25) * coronaAlpha);
        ctx.stroke();

      } else if (shapeIdx === 1) {
        // ── TORUS: 3D Electromagnetic Plasma Portal & 16 Pulsing Poloidal Flux Coils ──
        var tSegs = 72;
        var tPh = coronaPhase * 1.15;
        var rOutBase = 1.24 + audioBass * 0.18 + audioPunch * 0.10;
        var rMidBase = 0.88 + audioBass * 0.06;
        var rInBase = Math.max(0.32, 0.52 - audioBass * 0.10 - audioPunch * 0.05);

        for (var ti = 0; ti < tSegs; ti++) {
          var tu = (ti / tSegs) * Math.PI * 2;
          var binT = 2 + Math.floor((Math.abs((ti % 36) - 18) / 18) * 28);
          var fVal = (freqData[binT] || 0) / 255;
          var waveYOut = Math.sin(tu * 4 + tPh * 1.4) * (0.06 + audioMid * 0.24) + Math.cos(tu * 7 - tPh * 1.9) * (audioHigh * 0.14);
          var waveYIn = Math.cos(tu * 3 - tPh * 1.2) * (0.04 + audioLowMid * 0.16);
          var rOut = rOutBase + fVal * 0.22 + Math.sin(tu * 5 + tPh) * (audioMid * 0.09);
          var rIn = rInBase + Math.cos(tu * 4 - tPh) * (audioLowMid * 0.06);

          // Project Outer Ring
          var ox = Math.cos(tu) * rOut, oy = waveYOut, oz = Math.sin(tu) * rOut;
          var ox1 = ox * cosY + oz * sinY, oz1 = -ox * sinY + oz * cosY;
          var oy2 = oy * cosX - oz1 * sinX, oz2 = oy * sinX + oz1 * cosX;
          var op = 3.15 / (3.15 - oz2);
          waveX[ti] = cx + ox1 * radius * op;
          waveY[ti] = cy + oy2 * radius * op;

          // Project Inner Ring
          var ix = Math.cos(tu) * rIn, iy = waveYIn, iz = Math.sin(tu) * rIn;
          var ix1 = ix * cosY + iz * sinY, iz1 = -ix * sinY + iz * cosY;
          var iy2 = iy * cosX - iz1 * sinX, iz2 = iy * sinX + iz1 * cosX;
          var ip = 3.15 / (3.15 - iz2);
          auxX[ti] = cx + ix1 * radius * ip;
          auxY[ti] = cy + iy2 * radius * ip;

          // Project Central Spine Ring
          var mx = Math.cos(tu) * rMidBase, my = (waveYOut + waveYIn) * 0.35, mz = Math.sin(tu) * rMidBase;
          var mx1 = mx * cosY + mz * sinY, mz1 = -mx * sinY + mz * cosY;
          var my2 = my * cosX - mz1 * sinX, mz2 = my * sinX + mz1 * cosX;
          var mp = 3.15 / (3.15 - mz2);
          aux2X[ti] = cx + mx1 * radius * mp;
          aux2Y[ti] = cy + my2 * radius * mp;
        }

        // 1) Filled Translucent Toroidal Energy Sheet (between outer & inner 3D harmonic rings)
        ctx.beginPath();
        for (var tci = 0; tci < tSegs; tci++) {
          if (tci === 0) ctx.moveTo(waveX[0], waveY[0]);
          else ctx.lineTo(waveX[tci], waveY[tci]);
        }
        ctx.closePath();
        ctx.moveTo(auxX[tSegs - 1], auxY[tSegs - 1]);
        for (var tci2 = tSegs - 1; tci2 >= 0; tci2--) {
          ctx.lineTo(auxX[tci2], auxY[tci2]);
        }
        ctx.closePath();

        var torusGrad = ctx.createRadialGradient(cx, cy, radius * 0.35, cx, cy, radius * 1.48);
        if (isRGB) {
          torusGrad.addColorStop(0.0, 'hsla(' + Math.round((rgbHue + 200) % 360) + ', 96%, 62%, 0.12)');
          torusGrad.addColorStop(0.55, 'hsla(' + Math.round(rgbHue) + ', 96%, 62%, 0.56)');
          torusGrad.addColorStop(1.0, 'hsla(' + Math.round((rgbHue + 110) % 360) + ', 96%, 60%, 0.14)');
        } else {
          torusGrad.addColorStop(0.0, pal.ringB);
          torusGrad.addColorStop(0.52, pal.primary);
          torusGrad.addColorStop(1.0, pal.ringA);
        }
        ctx.fillStyle = torusGrad;
        ctx.globalAlpha = Math.min(0.46, (0.24 + audioBass * 0.22 + audioPunch * 0.12) * coronaAlpha) * (isLight ? 0.72 : 1);
        ctx.fill('evenodd');

        // 2) 16 Pulsing Poloidal Magnetic Flux Coils wrapping around the Torus tube
        var coilCount = 16;
        var coilPts = 14;
        ctx.strokeStyle = isRGB ? rgbGradSoft : pal.secondary;
        ctx.lineWidth = 1.2 + audioMid * 1.1;
        ctx.globalAlpha = Math.min(0.75, (0.28 + audioLowMid * 0.42) * coronaAlpha) * (isLight ? 0.65 : 1);
        ctx.beginPath();
        for (var ck = 0; ck < coilCount; ck++) {
          var cu = (ck / coilCount) * Math.PI * 2 + tPh * 0.22;
          var cCos = Math.cos(cu), cSin = Math.sin(cu);
          var cAmp = (freqData[2 + ck * 2] || 0) / 255;
          var cTube = 0.34 * (1.02 + cAmp * 0.65 + audioPunch * 0.24);
          for (var cp = 0; cp <= coilPts; cp++) {
            var cv = (cp / coilPts) * Math.PI * 2;
            var rLocal = rMidBase + cTube * Math.cos(cv);
            var qx = rLocal * cCos, qy = cTube * Math.sin(cv) * 1.15, qz = rLocal * cSin;
            var qx1 = qx * cosY + qz * sinY, qz1 = -qx * sinY + qz * cosY;
            var qy2 = qy * cosX - qz1 * sinX, qz2 = qy * sinX + qz1 * cosX;
            var qp = 3.15 / (3.15 - qz2);
            var sxp = cx + qx1 * radius * qp, syp = cy + qy2 * radius * qp;
            if (cp === 0) ctx.moveTo(sxp, syp); else ctx.lineTo(sxp, syp);
          }
        }
        ctx.stroke();

        // 3) 3 Crisp Luminous Standing-Wave Rings (Outer, Spine, Inner)
        var ringSets = [
          [waveX, waveY, isRGB ? rgbGrad : pal.bright, 2.2 + audioBass * 1.6, 0.92],
          [aux2X, aux2Y, isRGB ? ('hsl(' + Math.round((rgbHue + 130) % 360) + ', 96%, 68%)') : pal.primary, 1.5 + audioMid * 1.1, 0.72],
          [auxX, auxY, isRGB ? ('hsl(' + Math.round((rgbHue + 240) % 360) + ', 96%, 68%)') : pal.secondary, 1.8 + audioLowMid * 1.3, 0.85]
        ];
        for (var rs = 0; rs < 3; rs++) {
          var rxA = ringSets[rs][0], ryA = ringSets[rs][1];
          ctx.beginPath();
          for (var rpi = 0; rpi < tSegs; rpi++) {
            if (rpi === 0) ctx.moveTo(rxA[0], ryA[0]); else ctx.lineTo(rxA[rpi], ryA[rpi]);
          }
          ctx.closePath();
          ctx.strokeStyle = ringSets[rs][2];
          ctx.lineWidth = ringSets[rs][3];
          ctx.globalAlpha = ringSets[rs][4] * coronaAlpha * (isLight ? 0.72 : 1);
          ctx.stroke();
        }

      } else if (shapeIdx === 2) {
        // ── HELIX: Wide Velvety Dual-Strand Silk Aurora Ribbons & Luminous Pearls (Zero Sharp Lines or End-Cap Bars!) ──
        var hSegs = 64;
        var hPh = coronaPhase * 0.92;
        var hSwell = audioBass * 0.24 + audioLowMid * 0.14 + audioPunch * 0.12;
        var hTwist = 2.8 + audioMid * 0.18;

        for (var hi2 = 0; hi2 < hSegs; hi2++) {
          var fracH = hi2 / (hSegs - 1);
          var ht = fracH * 2 - 1;
          var env = Math.sin(fracH * Math.PI);
          var organic =
            (0.55 + 0.45 * Math.sin(fracH * Math.PI * 3.0 - hPh * 1.35)) * (audioBass * 0.22 + audioLowMid * 0.14) +
            (0.50 + 0.50 * Math.cos(fracH * Math.PI * 5.0 + hPh * 1.75)) * (audioMid * 0.16 + audioHigh * 0.10);
          var baseHr = 0.68 + env * 0.20;
          var hrLive = baseHr * (1 + (organic + hSwell * 0.45) * (0.35 + env * 0.65));
          var ha = ht * Math.PI * hTwist + hPh * 0.28;
          var hy = ht * (1.06 + audioBass * 0.08);

          // Strand A
          var ax = Math.cos(ha) * hrLive, az = Math.sin(ha) * hrLive;
          var ax1 = ax * cosY + az * sinY, az1 = -ax * sinY + az * cosY;
          var ay2 = hy * cosX - az1 * sinX, az2 = hy * sinX + az1 * cosX;
          var ap = 3.15 / (3.15 - az2);
          waveX[hi2] = cx + ax1 * radius * ap;
          waveY[hi2] = cy + ay2 * radius * ap;

          // Strand B (opposing harmonic silk strand)
          var bx3 = -ax, bz3 = -az;
          var bx1 = bx3 * cosY + bz3 * sinY, bz1 = -bx3 * sinY + bz3 * cosY;
          var by2 = hy * cosX - bz1 * sinX, bz2 = hy * sinX + bz1 * cosX;
          var bp = 3.15 / (3.15 - bz2);
          auxX[hi2] = cx + bx1 * radius * bp;
          auxY[hi2] = cy + by2 * radius * bp;
        }

        var helixGradA = ctx.createLinearGradient(cx, cy - radius * 1.2, cx, cy + radius * 1.2);
        var helixGradB = ctx.createLinearGradient(cx, cy - radius * 1.2, cx, cy + radius * 1.2);
        if (isRGB) {
          helixGradA.addColorStop(0.0, 'hsla(' + Math.round(rgbHue) + ', 96%, 64%, 0)');
          helixGradA.addColorStop(0.20, 'hsla(' + Math.round((rgbHue + 55) % 360) + ', 96%, 64%, 0.85)');
          helixGradA.addColorStop(0.50, 'hsla(' + Math.round((rgbHue + 150) % 360) + ', 96%, 64%, 0.95)');
          helixGradA.addColorStop(0.80, 'hsla(' + Math.round((rgbHue + 245) % 360) + ', 96%, 64%, 0.85)');
          helixGradA.addColorStop(1.0, 'hsla(' + Math.round((rgbHue + 310) % 360) + ', 96%, 64%, 0)');

          helixGradB.addColorStop(0.0, 'hsla(' + Math.round((rgbHue + 180) % 360) + ', 96%, 64%, 0)');
          helixGradB.addColorStop(0.20, 'hsla(' + Math.round((rgbHue + 235) % 360) + ', 96%, 64%, 0.85)');
          helixGradB.addColorStop(0.50, 'hsla(' + Math.round((rgbHue + 330) % 360) + ', 96%, 64%, 0.95)');
          helixGradB.addColorStop(0.80, 'hsla(' + Math.round((rgbHue + 65) % 360) + ', 96%, 64%, 0.85)');
          helixGradB.addColorStop(1.0, 'hsla(' + Math.round((rgbHue + 130) % 360) + ', 96%, 64%, 0)');
        } else {
          helixGradA.addColorStop(0.0, 'rgba(0,0,0,0)');
          helixGradA.addColorStop(0.22, pal.primary);
          helixGradA.addColorStop(0.50, pal.bright);
          helixGradA.addColorStop(0.78, pal.primary);
          helixGradA.addColorStop(1.0, 'rgba(0,0,0,0)');

          helixGradB.addColorStop(0.0, 'rgba(0,0,0,0)');
          helixGradB.addColorStop(0.22, pal.secondary);
          helixGradB.addColorStop(0.50, pal.primary);
          helixGradB.addColorStop(0.78, pal.secondary);
          helixGradB.addColorStop(1.0, 'rgba(0,0,0,0)');
        }

        // Wide Lush Dual Silk Ribbons (No Center Line, No Straight Cap Lines!)
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        var strandCols = [helixGradA, helixGradB];
        var strandArrs = [[waveX, waveY], [auxX, auxY]];
        for (var st = 0; st < 2; st++) {
          var sxA = strandArrs[st][0], syA = strandArrs[st][1];
          ctx.beginPath();
          ctx.moveTo(sxA[0], syA[0]);
          for (var si3 = 1; si3 < hSegs - 1; si3++) {
            ctx.quadraticCurveTo(sxA[si3], syA[si3], (sxA[si3] + sxA[si3 + 1]) * 0.5, (syA[si3] + syA[si3 + 1]) * 0.5);
          }
          ctx.lineTo(sxA[hSegs - 1], syA[hSegs - 1]);

          ctx.strokeStyle = strandCols[st];
          // Extra-wide dreamy silk mist veil
          ctx.lineWidth = Math.max(28, radius * 0.16) + audioBass * 28 + audioPunch * 14;
          ctx.globalAlpha = (isLight ? 0.10 : 0.15) * coronaAlpha;
          ctx.stroke();
          // Rich wide luminous silk band
          ctx.lineWidth = Math.max(15, radius * 0.088) + audioBass * 14 + audioMid * 9;
          ctx.globalAlpha = (isLight ? 0.22 : 0.30) * coronaAlpha;
          ctx.stroke();
        }

        // Soft Glowing Luminous Pearls gliding gently along the widened silk ribbons
        for (var passP = 0; passP < 2; passP++) {
          ctx.fillStyle = passP === 0 ? (isRGB ? rgbGrad : pal.primary) : (isRGB ? '#ffffff' : pal.bright);
          ctx.globalAlpha = (passP === 0 ? 0.24 : 0.86) * coronaAlpha * (isLight ? 0.75 : 1);
          ctx.beginPath();
          for (var phk = 0; phk < 10; phk++) {
            var pFrac = ((phk / 10) + coronaPhase * (phk % 2 === 0 ? 0.09 : -0.09)) % 1;
            if (pFrac < 0) pFrac += 1;
            var pEnv = Math.sin(pFrac * Math.PI);
            if (pEnv < 0.14) continue;
            var pIdx = Math.min(hSegs - 1, Math.floor(pFrac * hSegs));
            var pxArr = phk % 2 === 0 ? waveX : auxX;
            var pyArr = phk % 2 === 0 ? waveY : auxY;
            var pRad = (passP === 0 ? 8.5 : 2.1) * pEnv * (0.85 + audioHigh * 0.65 + audioPunch * 0.35);
            ctx.moveTo(pxArr[pIdx] + pRad, pyArr[pIdx]);
            ctx.arc(pxArr[pIdx], pyArr[pIdx], pRad, 0, Math.PI * 2);
          }
          ctx.fill();
        }

      } else if (shapeIdx === 3) {
        // ── GALAXY: Velvety Cosmic Nebula Streams, Tilted Accretion Rings & Soft Starlight Halos ──
        var armPts = 44;
        var gPh = coronaPhase * 0.72;

        // 1) Velvety Multi-Layered Galactic Core Glow
        var coreR = radius * (0.42 + audioBass * 0.28 + audioPunch * 0.16);
        var coreGrad = ctx.createRadialGradient(cx, cy, 1, cx, cy, coreR);
        if (isRGB) {
          coreGrad.addColorStop(0.0, 'rgba(255,255,255,0.88)');
          coreGrad.addColorStop(0.22, 'hsla(' + Math.round(rgbHue) + ', 96%, 68%, 0.62)');
          coreGrad.addColorStop(0.55, 'hsla(' + Math.round((rgbHue + 135) % 360) + ', 92%, 58%, 0.22)');
          coreGrad.addColorStop(1.0, 'rgba(0,0,0,0)');
        } else {
          coreGrad.addColorStop(0.0, isLight ? pal.primary : 'rgba(255,250,240,0.92)');
          coreGrad.addColorStop(0.28, pal.bright);
          coreGrad.addColorStop(0.62, pal.ringA);
          coreGrad.addColorStop(1.0, 'rgba(0,0,0,0)');
        }
        ctx.fillStyle = coreGrad;
        ctx.globalAlpha = Math.min(0.82, (0.42 + audioBass * 0.32 + audioPunch * 0.18) * coronaAlpha) * (isLight ? 0.58 : 1);
        ctx.beginPath();
        ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
        ctx.fill();

        // 2) 2 Delicate 3D Tilted Accretion Rings rippling smoothly in the Galactic Disk
        var gRingSegs = 56;
        for (var grk = 0; grk < 2; grk++) {
          var grBase = (grk === 0 ? 0.34 : 0.62) + audioBass * (grk === 0 ? 0.08 : 0.12) + audioPunch * 0.05;
          for (var gri = 0; gri < gRingSegs; gri++) {
            var gu = (gri / gRingSegs) * Math.PI * 2;
            var gRipple = Math.sin(gu * (grk === 0 ? 3 : 5) + gPh * (grk === 0 ? 1.4 : -1.1)) * (0.025 + audioMid * 0.06);
            var gx = Math.cos(gu) * (grBase + gRipple);
            var gz = Math.sin(gu) * (grBase + gRipple);
            var gy0 = Math.cos(gu * 2 - gPh) * (audioLowMid * 0.05);
            var gx1 = gx * cosY + gz * sinY, gz1 = -gx * sinY + gz * cosY;
            var gy2 = gy0 * cosX - gz1 * sinX, gz2 = gy0 * sinX + gz1 * cosX;
            var gp = 3.15 / (3.15 - gz2);
            auxX[gri] = cx + gx1 * radius * gp;
            auxY[gri] = cy + gy2 * radius * gp;
          }
          var gmx0 = (auxX[gRingSegs - 1] + auxX[0]) * 0.5;
          var gmy0 = (auxY[gRingSegs - 1] + auxY[0]) * 0.5;
          ctx.beginPath();
          ctx.moveTo(gmx0, gmy0);
          for (var grc = 0; grc < gRingSegs; grc++) {
            var grn = (grc + 1) % gRingSegs;
            ctx.quadraticCurveTo(auxX[grc], auxY[grc], (auxX[grc] + auxX[grn]) * 0.5, (auxY[grc] + auxY[grn]) * 0.5);
          }
          ctx.closePath();
          ctx.strokeStyle = isRGB
            ? ('hsl(' + Math.round((rgbHue + grk * 140) % 360) + ', 96%, 70%)')
            : (grk === 0 ? pal.bright : pal.secondary);
          ctx.lineWidth = (grk === 0 ? 1.5 : 1.1) + audioMid * 0.8;
          ctx.globalAlpha = (grk === 0 ? 0.58 : 0.36) * coronaAlpha * (isLight ? 0.7 : 1);
          ctx.stroke();
        }

        // 3) 3 Silky Layered Cosmic Nebula Spiral Arms (Smooth Bezier Mist + Silk Stream + Starlight Thread)
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (var arm = 0; arm < 3; arm++) {
          var armBaseAng = (arm * Math.PI * 2) / 3 + gPh * 0.24;
          for (var ai = 0; ai < armPts; ai++) {
            var frac = ai / (armPts - 1);
            var gr = 0.14 + Math.pow(frac, 0.84) * (1.24 + audioBass * 0.22 + audioPunch * 0.09);
            // Smooth harmonic drift along spiral arm (no noisy spiky steps!)
            var harmonicBend = Math.sin(frac * Math.PI * 2.5 - gPh * 1.1 + arm) * (0.04 + audioMid * 0.14);
            var ga = gr * 3.8 + armBaseAng + harmonicBend;
            var gy = Math.sin(frac * Math.PI * 2.2 + gPh * 0.9 + arm * 2.1) * (0.04 + audioLowMid * 0.12) * (1.1 - frac * 0.5);

            var cga = Math.cos(ga), sga = Math.sin(ga);
            var spx = cga * gr, spz = sga * gr;
            var spx1 = spx * cosY + spz * sinY, spz1 = -spx * sinY + spz * cosY;
            var spy2 = gy * cosX - spz1 * sinX, spz2 = gy * sinX + spz1 * cosX;
            var spp = 3.15 / (3.15 - spz2);
            waveX[ai] = cx + spx1 * radius * spp;
            waveY[ai] = cy + spy2 * radius * spp;

            // Slightly offset secondary silk stream for lush volumetric depth
            var ga2 = ga + 0.14;
            var gr2 = gr * (0.94 + Math.sin(frac * Math.PI) * (0.08 + audioMid * 0.08));
            var s2x = Math.cos(ga2) * gr2, s2z = Math.sin(ga2) * gr2, s2y = -gy * 0.7;
            var s2x1 = s2x * cosY + s2z * sinY, s2z1 = -s2x * sinY + s2z * cosY;
            var s2y2 = s2y * cosX - s2z1 * sinX, s2z2 = s2y * sinX + s2z1 * cosX;
            var s2p = 3.15 / (3.15 - s2z2);
            aux2X[ai] = cx + s2x1 * radius * s2p;
            aux2Y[ai] = cy + s2y2 * radius * s2p;
          }

          var armStrokeGrad = ctx.createRadialGradient(cx, cy, radius * 0.1, cx, cy, radius * 1.44);
          if (isRGB) {
            var ah = Math.round((rgbHue + arm * 120) % 360);
            armStrokeGrad.addColorStop(0.0, 'hsla(' + ah + ', 98%, 72%, 0.95)');
            armStrokeGrad.addColorStop(0.48, 'hsla(' + ((ah + 60) % 360) + ', 95%, 62%, 0.58)');
            armStrokeGrad.addColorStop(1.0, 'hsla(' + ((ah + 120) % 360) + ', 95%, 56%, 0)');
          } else if (arm === 0) {
            armStrokeGrad.addColorStop(0.0, pal.bright);
            armStrokeGrad.addColorStop(0.52, pal.primary);
            armStrokeGrad.addColorStop(1.0, 'rgba(0,0,0,0)');
          } else if (arm === 1) {
            armStrokeGrad.addColorStop(0.0, pal.primary);
            armStrokeGrad.addColorStop(0.52, pal.secondary);
            armStrokeGrad.addColorStop(1.0, 'rgba(0,0,0,0)');
          } else {
            armStrokeGrad.addColorStop(0.0, pal.secondary);
            armStrokeGrad.addColorStop(0.52, pal.ringA);
            armStrokeGrad.addColorStop(1.0, 'rgba(0,0,0,0)');
          }

          // Smooth primary spiral nebula path
          ctx.beginPath();
          ctx.moveTo(waveX[0], waveY[0]);
          for (var gi = 1; gi < armPts - 1; gi++) {
            ctx.quadraticCurveTo(waveX[gi], waveY[gi], (waveX[gi] + waveX[gi + 1]) * 0.5, (waveY[gi] + waveY[gi + 1]) * 0.5);
          }
          ctx.lineTo(waveX[armPts - 1], waveY[armPts - 1]);

          // Layer A: Wide Dreamy Nebula Mist
          ctx.strokeStyle = armStrokeGrad;
          ctx.lineWidth = Math.max(20, radius * (0.145 + audioBass * 0.09 + audioPunch * 0.045));
          ctx.globalAlpha = (isLight ? 0.08 : 0.12) * coronaAlpha;
          ctx.stroke();

          // Layer B: Soft Silk Dust Stream (no sharp center line)
          ctx.lineWidth = Math.max(9, radius * (0.06 + audioMid * 0.036));
          ctx.globalAlpha = (isLight ? 0.18 : 0.24) * coronaAlpha;
          ctx.stroke();

          // Secondary counter-drifting translucent dust veil
          ctx.beginPath();
          ctx.moveTo(aux2X[0], aux2Y[0]);
          for (var gi2 = 1; gi2 < armPts - 1; gi2++) {
            ctx.quadraticCurveTo(aux2X[gi2], aux2Y[gi2], (aux2X[gi2] + aux2X[gi2 + 1]) * 0.5, (aux2Y[gi2] + aux2Y[gi2 + 1]) * 0.5);
          }
          ctx.lineTo(aux2X[armPts - 1], aux2Y[armPts - 1]);
          ctx.lineWidth = Math.max(10, radius * (0.068 + audioLowMid * 0.045));
          ctx.globalAlpha = (isLight ? 0.08 : 0.12) * coronaAlpha;
          ctx.stroke();

          // 4) Soft Glowing Starlight Clusters along the Arm (Delicate Halos + Pinpoint Cores, Zero Harsh Crosses!)
          for (var sPass = 0; sPass < 2; sPass++) {
            ctx.fillStyle = sPass === 0 ? armStrokeGrad : (isRGB ? '#ffffff' : pal.bright);
            ctx.globalAlpha = (sPass === 0 ? 0.24 : 0.88) * coronaAlpha * (isLight ? 0.7 : 1);
            ctx.beginPath();
            for (var sb = 3; sb < armPts - 2; sb += 3) {
              var sTwinkle = 0.45 + 0.55 * Math.sin(sb * 1.7 + gPh * 2.2 + arm * 2.1);
              var sFade = 1 - (sb / armPts) * 0.55;
              var sRad = (sPass === 0 ? 6.5 : 1.7) * sFade * (0.65 + sTwinkle * 0.55 + audioHigh * 0.65);
              var sx0 = (sb % 2 === 0 ? waveX[sb] : aux2X[sb]);
              var sy0 = (sb % 2 === 0 ? waveY[sb] : aux2Y[sb]);
              ctx.moveTo(sx0 + sRad, sy0);
              ctx.arc(sx0, sy0, sRad, 0, Math.PI * 2);
            }
            ctx.fill();
          }
        }
      }

      ctx.restore();
      ctx.globalAlpha = 1;
    }

    // 3. Project 168 Geodesic Vertices (with Expressive Audio Spherical Harmonic Undulation)
    var tMesh = meshT[shapeIdx];
    var blast = 1 + radialForce * 0.9;
    var waveT = (ts || 0) * 0.003;
    for (var i = 0; i < MESH_COUNT; i++) {
      var i3 = i * 3;
      meshC[i3] += (tMesh[i3] - meshC[i3]) * 0.08;
      meshC[i3 + 1] += (tMesh[i3 + 1] - meshC[i3 + 1]) * 0.08;
      meshC[i3 + 2] += (tMesh[i3 + 2] - meshC[i3 + 2]) * 0.08;

      var ripple = (audioMid + audioBass) > 0.01 ? (1 + (audioMid * 0.125 + audioBass * 0.055) * Math.sin(i * 0.36 + waveT)) : 1;
      var scV = blast * ripple;
      var x = meshC[i3] * scV, y = meshC[i3 + 1] * scV, z = meshC[i3 + 2] * scV;
      var x1 = x * cosY + z * sinY;
      var z1 = -x * sinY + z * cosY;
      var y2 = y * cosX - z1 * sinX;
      var z2 = y * sinX + z1 * cosX;
      var p = 3.15 / (3.15 - z2);
      projX[i] = cx + x1 * radius * p;
      projY[i] = cy + y2 * radius * p;
      projZ[i] = z2;
    }

    // 4. Batched Edges (2 stroke calls)
    ctx.lineWidth = (isRGB ? 0.95 : 0.75) + audioMid * 0.45;
    ctx.strokeStyle = isRGB
      ? ('hsla(' + Math.round((rgbHue + 200) % 360) + ',90%,62%,0.13)')
      : (isLight ? 'rgba(15,23,42,0.06)' : 'rgba(196,214,255,0.065)');
    ctx.beginPath();
    for (var e = 0; e < meshEdges.length; e += 2) {
      var ea = meshEdges[e], eb = meshEdges[e + 1];
      if (projZ[ea] + projZ[eb] <= 0) { ctx.moveTo(projX[ea], projY[ea]); ctx.lineTo(projX[eb], projY[eb]); }
    }
    ctx.stroke();

    ctx.strokeStyle = isRGB
      ? rgbGradSoft
      : (isLight ? 'rgba(15,23,42,0.16)' : (audioBass > 0.25 ? pal.ringA : 'rgba(214,226,255,0.2)'));
    ctx.beginPath();
    for (var e2 = 0; e2 < meshEdges.length; e2 += 2) {
      var fa = meshEdges[e2], fb = meshEdges[e2 + 1];
      if (projZ[fa] + projZ[fb] > 0) { ctx.moveTo(projX[fa], projY[fa]); ctx.lineTo(projX[fb], projY[fb]); }
    }
    ctx.stroke();

    // 5. Batched Vertices (2 fill calls)
    ctx.fillStyle = isRGB
      ? ('hsla(' + Math.round((rgbHue + 240) % 360) + ',90%,66%,0.26)')
      : (isLight ? 'rgba(15,23,42,0.18)' : 'rgba(198,214,255,0.2)');
    ctx.beginPath();
    for (var v = 0; v < MESH_COUNT; v++) {
      if (projZ[v] <= 0) { ctx.moveTo(projX[v] + 1.1, projY[v]); ctx.arc(projX[v], projY[v], 1.1, 0, Math.PI * 2); }
    }
    ctx.fill();

    ctx.fillStyle = isRGB ? rgbGrad : (isLight ? 'rgba(15,23,42,0.52)' : pal.bright);
    ctx.globalAlpha = Math.min(1, (isRGB ? 0.85 : 0.62) + audioHigh * 0.38);
    var dotR = (isRGB ? 1.9 : 1.65) + audioHigh * 1.1;
    ctx.beginPath();
    for (var v2 = 0; v2 < MESH_COUNT; v2++) {
      if (projZ[v2] > 0) { ctx.moveTo(projX[v2] + dotR, projY[v2]); ctx.arc(projX[v2], projY[v2], dotR, 0, Math.PI * 2); }
    }
    ctx.fill();
    ctx.globalAlpha = 1;

    // 6. Project 18 Content Nodes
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

    if (!playMode && labelsVisible) {
      ctx.strokeStyle = isRGB ? rgbGradSoft : pal.ringA;
      ctx.lineWidth = isRGB ? 1.3 : 1.1;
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
        ctx.strokeStyle = isRGB ? rgbGrad : pal.primary;
        ctx.lineWidth = isRGB ? 1.7 : 1.3;
        ctx.beginPath();
        ctx.arc(sel.sx, sel.sy, 26 + audioBass * 10, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = isRGB ? rgbGradSoft : pal.ringA;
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
      if (gmSpawnTimer >= 36 && meteors.length < 7) { gmSpawnTimer = 0; spawnMeteor(); }
      for (var mi = meteors.length - 1; mi >= 0; mi--) {
        var m = meteors[mi];
        m.x += m.vx; m.y += m.vy;
        if (m.x < -80 || m.x > W + 80 || m.y < -80 || m.y > H + 80) { meteors.splice(mi, 1); continue; }
        ctx.strokeStyle = m.color;
        ctx.lineWidth = 2;
        ctx.globalAlpha = 0.55;
        ctx.beginPath();
        ctx.moveTo(m.x, m.y);
        ctx.lineTo(m.x - m.vx * 11, m.y - m.vy * 11);
        ctx.stroke();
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

    // 8. Shockwaves, Sparks & Popups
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
        pp.y -= 1.1; pp.life -= 0.024;
        if (pp.life <= 0) { popups.splice(ppi, 1); continue; }
        ctx.fillStyle = pp.color;
        ctx.globalAlpha = pp.life;
        ctx.fillText(pp.text, pp.x, pp.y);
      }
      ctx.globalAlpha = 1;
    }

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
     11. Command Palette (⌘K)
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
      { title: '播放 / 暂停歌单音乐', sub: '驱动 3D 球体与液态流光日冕实时跳动', tag: 'MUSIC', run: togglePlayPause },
      { title: '切换播放模式（列表循环 / 单曲循环 / 随机播放）', sub: '循环切换歌单自动切歌方式', tag: 'MODE', run: cycleLoopMode },
      { title: '接入电脑 / 浏览器标签页音频律动', sub: '让球体跟随网易云 / B站 / Spotify 等音频跳动', tag: 'AUDIO', run: function () { setReactMode('system'); } },
      { title: '前往上传歌曲 / 管理歌单', sub: '使用 GitHub Token 上传 MP3/M4A/WAV 到仓库', tag: 'UPLOAD', run: function () { window.location.href = 'upload.html#music'; } },
      { title: '开启「星轨捕手」3D 流星捕获玩法', sub: '30 秒引力波捕获流星、连击加分与最高分记录', tag: 'PLAY', run: startPlayMode },
      { title: '随机星际跃迁 (WARP)', sub: '随机定位到一个未探索的球面节点', tag: 'WARP', run: randomWarp },
      { title: '切换 3D 空间模型形态 (球体 / 圆环 / 螺旋 / 银河)', sub: '全部 18 个节点同步实时形变', tag: '3D', run: morphShape },
      { title: '打开界面显示设置（自定义开关各面板）', sub: '自由隐藏或显示精选直达、我的歌单、操控舱与标签', tag: 'UI', run: openSettings },
      { title: '重新查看新手功能引导', sub: '高亮介绍 3D 星球、音频律动与全部快捷按键', tag: 'GUIDE', run: function () { startTour(true); } },
      { title: '显示 / 隐藏星球上的全部标签', sub: '一键切换纯净星球视角或显示 18 个节点标签', tag: 'VIEW', run: function () { setLabelsVisible(!labelsVisible, true, true); } },
      { title: '开启「炫彩 RGB 流光」渐变皮肤', sub: '全息彩虹球体、流动霓虹网格与全页炫彩 UI', tag: 'RGB', run: function () { applyPalette(1, true); if (window.QYX) window.QYX.toast('✦ 已开启炫彩 RGB 流光皮肤'); } },
      { title: '切换球体光谱配色', sub: '香槟曜石 / 炫彩 RGB / 冰蓝星际 / 翡翠极光 / 赤金熔岩', tag: 'SKIN', run: function () { applyPalette(paletteIdx + 1, true); if (window.QYX) window.QYX.toast('✦ 光谱皮肤：' + PALETTES[paletteIdx].name); } },
      { title: '星球转速：极速狂飙 (3.5×)', sub: '高速自转与轨道星环加速', tag: 'SPEED', run: function () { setSpinSpeed(3.5, true, true); } },
      { title: '星球转速：反向自转 (-1.5×)', sub: '逆向公转与星环反转', tag: 'SPEED', run: function () { setSpinSpeed(-1.5, true, true); } },
      { title: '星球转速：恢复标准 (1.0×)', sub: '重置为标准巡航速度', tag: 'SPEED', run: function () { setSpinSpeed(1.0, true, true); } },
      { title: '切换深色 / 浅色外观', sub: '曜石黑 / 铂金浅色', tag: 'THEME', run: function () { if (window.QYX) window.QYX.toggleTheme(); } }
    ]);

    var filtered = commands.slice(), sel = 0;

    function renderList() {
      var q = input.value.trim().toLowerCase();
      filtered = !q ? commands.slice() : commands.filter(function (c) {
        return (c.title + ' ' + c.sub + ' ' + c.tag).toLowerCase().indexOf(q) !== -1;
      });
      sel = 0;
      listEl.innerHTML = '';
      if (!filtered.length) { listEl.innerHTML = '<p class="cmdk-empty">未找到匹配的节点或指令</p>'; return; }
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
