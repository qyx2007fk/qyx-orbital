/* ============================================================
   QYX — 歌单歌曲上传与管理模块 (music-upload.js)
   与 upload.js 共用同一枚本地 GitHub Fine-grained Token，
   通过 GitHub Git Data API 原子提交音频文件与 music/index.json。
   ============================================================ */
(function () {
  'use strict';

  var C = window.QYX_CONSOLE;
  if (!C) return;

  var MAX_TRACKS = 10;
  var MAX_AUDIO_BYTES = 20 * 1024 * 1024; // 20 MB per audio file

  var els = {
    tabBtnMusic: document.getElementById('tabBtnMusic'),
    tabBtnPhotos: document.getElementById('tabBtnPhotos'),
    paneMusic: document.getElementById('music'),
    panePhotos: document.getElementById('photos'),
    dropzone: document.getElementById('musicDropzone'),
    input: document.getElementById('musicInput'),
    fileCount: document.getElementById('musicFileCount'),
    queue: document.getElementById('musicQueue'),
    uploadBtn: document.getElementById('musicUploadBtn'),
    clearBtn: document.getElementById('musicClearBtn'),
    hint: document.getElementById('musicHint'),
    error: document.getElementById('musicError'),
    progressWrap: document.getElementById('musicProgressWrap'),
    progressTrack: document.getElementById('musicProgressTrack'),
    progressBar: document.getElementById('musicProgressBar'),
    progressText: document.getElementById('musicProgressText'),
    successPanel: document.getElementById('musicSuccessPanel'),
    successText: document.getElementById('musicSuccessText'),
    successLink: document.getElementById('musicSuccessLink'),
    againBtn: document.getElementById('musicAgainBtn'),
    manageLocked: document.getElementById('musicManageLocked'),
    manageBody: document.getElementById('musicManageBody'),
    manageCount: document.getElementById('musicManageCount'),
    manageList: document.getElementById('musicManageList'),
    manageEmpty: document.getElementById('musicManageEmpty'),
    manageError: document.getElementById('musicManageError'),
    manageSelected: document.getElementById('musicManageSelected'),
    manageDelete: document.getElementById('musicManageDelete'),
    manageHint: document.getElementById('musicManageHint'),
    manageStatus: document.getElementById('musicManageStatus'),
    manageSelectAll: document.getElementById('musicManageSelectAll'),
    manageClear: document.getElementById('musicManageClear'),
    manageRefresh: document.getElementById('musicManageRefresh'),
    manageConnect: document.getElementById('musicManageConnect'),
    previewAudio: document.getElementById('consolePreviewAudio')
  };

  if (!els.uploadBtn) return;

  var queueItems = [];
  var managedTracks = [];
  var uid = 0;
  var lastToken = '';
  var previewBtnActive = null;

  /* ---------- Console Tab Switcher ---------- */
  function setActiveTab(name, updateHash) {
    var isMusic = name !== 'photos';
    if (els.tabBtnMusic) {
      els.tabBtnMusic.classList.toggle('is-active', isMusic);
      els.tabBtnMusic.setAttribute('aria-selected', String(isMusic));
    }
    if (els.tabBtnPhotos) {
      els.tabBtnPhotos.classList.toggle('is-active', !isMusic);
      els.tabBtnPhotos.setAttribute('aria-selected', String(!isMusic));
    }
    if (els.paneMusic) els.paneMusic.hidden = !isMusic;
    if (els.panePhotos) els.panePhotos.hidden = isMusic;
    if (updateHash && window.history && window.history.replaceState) {
      window.history.replaceState(null, '', '#' + (isMusic ? 'music' : 'photos'));
    }
  }

  function syncTabFromHash() {
    var h = (window.location.hash || '').toLowerCase();
    if (h === '#photos' || h === '#manage') setActiveTab('photos', false);
    else setActiveTab('music', false);
  }

  if (els.tabBtnMusic) els.tabBtnMusic.addEventListener('click', function () { setActiveTab('music', true); });
  if (els.tabBtnPhotos) els.tabBtnPhotos.addEventListener('click', function () { setActiveTab('photos', true); });
  window.addEventListener('hashchange', syncTabFromHash);
  syncTabFromHash();

  /* ---------- Utilities ---------- */
  function showErr(el, text) {
    if (!el) return;
    el.textContent = text;
    el.hidden = false;
  }
  function hideErr(el) {
    if (el) el.hidden = true;
  }

  function formatDuration(sec) {
    if (!isFinite(sec) || sec <= 0) return 'AUDIO';
    var m = Math.floor(sec / 60);
    var s = Math.floor(sec % 60);
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  function formatSize(bytes) {
    if (!bytes || bytes < 1024) return '1 KB';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(0) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }

  function isAudioFile(file) {
    if (!file) return false;
    if (file.type && file.type.indexOf('audio/') === 0) return true;
    return /\.(mp3|m4a|wav|ogg|flac|aac|webm)$/i.test(file.name || '');
  }

  function safeExt(filename) {
    var m = String(filename || '').toLowerCase().match(/\.(mp3|m4a|wav|ogg|flac|aac|webm)$/);
    return m ? m[1] : 'mp3';
  }

  function parseMetaFromName(filename) {
    var base = String(filename || '未命名曲目').replace(/\.[^.]+$/, '').trim();
    var parts = base.split(/\s+[-–—]\s+/);
    if (parts.length >= 2) {
      return {
        artist: parts[0].trim().slice(0, 48) || 'QYX 收藏',
        title: parts.slice(1).join(' - ').trim().slice(0, 80) || base.slice(0, 80)
      };
    }
    return { artist: 'QYX 收藏', title: base.slice(0, 80) || '未命名曲目' };
  }

  function stopPreview() {
    if (els.previewAudio) {
      els.previewAudio.pause();
      els.previewAudio.removeAttribute('src');
    }
    if (previewBtnActive) {
      previewBtnActive.textContent = '▶';
      previewBtnActive.classList.remove('is-playing');
      previewBtnActive = null;
    }
  }

  function togglePreview(url, btn) {
    if (!els.previewAudio) return;
    if (previewBtnActive === btn && !els.previewAudio.paused) {
      els.previewAudio.pause();
      btn.textContent = '▶';
      btn.classList.remove('is-playing');
      previewBtnActive = null;
      return;
    }
    stopPreview();
    previewBtnActive = btn;
    btn.textContent = '❚❚';
    btn.classList.add('is-playing');
    els.previewAudio.src = url;
    els.previewAudio.play().catch(function () {
      stopPreview();
    });
  }

  if (els.previewAudio) {
    els.previewAudio.addEventListener('ended', stopPreview);
  }

  /* ---------- Queue UI ---------- */
  function setItemStatus(item, text, cls) {
    item.status = text;
    if (item.statusEl) item.statusEl.textContent = text;
    if (!item.card) return;
    item.card.classList.remove('is-busy', 'is-done', 'is-error');
    if (cls) item.card.classList.add(cls);
  }

  function updateUI() {
    var hasToken = Boolean(C.getToken());
    var busy = C.isBusy();
    var hasFiles = queueItems.length > 0;

    els.fileCount.textContent = queueItems.length + ' / ' + MAX_TRACKS;
    els.uploadBtn.disabled = busy || !hasToken || !hasFiles;
    els.clearBtn.disabled = busy || !hasFiles;
    els.dropzone.disabled = busy;

    if (busy) {
      els.hint.textContent = '正在上传并同步歌单…';
    } else if (!hasToken) {
      els.hint.textContent = '先在上方 STEP 01 连接 GitHub Token，再上传歌曲。';
    } else if (!hasFiles) {
      els.hint.textContent = '请选择需要上传的音频文件（MP3 / M4A / WAV / OGG / FLAC）。';
    } else {
      els.hint.textContent = '已就绪，点击上传将自动更新 3D 球体在线歌单。';
    }

    updateManageUI();
  }

  function probeDuration(item) {
    var temp = document.createElement('audio');
    temp.preload = 'metadata';
    temp.src = item.url;
    temp.addEventListener('loadedmetadata', function () {
      item.duration = formatDuration(temp.duration);
      if (item.durEl) item.durEl.textContent = item.duration + ' · ' + formatSize(item.file.size);
      temp.removeAttribute('src');
    });
    temp.addEventListener('error', function () {
      temp.removeAttribute('src');
    });
  }

  function renderQueueItem(item) {
    var card = document.createElement('div');
    card.className = 'music-q-card';

    var playBtn = document.createElement('button');
    playBtn.type = 'button';
    playBtn.className = 'music-play-mini';
    playBtn.setAttribute('aria-label', '试听这首歌曲');
    playBtn.textContent = '▶';
    playBtn.addEventListener('click', function () { togglePreview(item.url, playBtn); });

    var fields = document.createElement('div');
    fields.className = 'music-q-fields';

    var titleInput = document.createElement('input');
    titleInput.type = 'text';
    titleInput.className = 'music-q-input music-q-title';
    titleInput.value = item.title;
    titleInput.maxLength = 80;
    titleInput.placeholder = '歌名';
    titleInput.setAttribute('aria-label', '歌名');
    titleInput.addEventListener('input', function () { item.title = titleInput.value; });

    var artistInput = document.createElement('input');
    artistInput.type = 'text';
    artistInput.className = 'music-q-input music-q-artist';
    artistInput.value = item.artist;
    artistInput.maxLength = 48;
    artistInput.placeholder = '歌手 / 创作者';
    artistInput.setAttribute('aria-label', '歌手');
    artistInput.addEventListener('input', function () { item.artist = artistInput.value; });

    var metaRow = document.createElement('div');
    metaRow.className = 'music-q-meta';

    var durEl = document.createElement('span');
    durEl.textContent = item.duration + ' · ' + formatSize(item.file.size);

    var statusEl = document.createElement('span');
    statusEl.className = 'music-q-status';
    statusEl.textContent = item.status;

    metaRow.appendChild(durEl);
    metaRow.appendChild(statusEl);
    fields.appendChild(titleInput);
    fields.appendChild(artistInput);
    fields.appendChild(metaRow);

    var rmBtn = document.createElement('button');
    rmBtn.type = 'button';
    rmBtn.className = 'music-q-remove';
    rmBtn.setAttribute('aria-label', '移出队列');
    rmBtn.textContent = '×';
    rmBtn.addEventListener('click', function () { removeQueueItem(item.id); });

    card.appendChild(playBtn);
    card.appendChild(fields);
    card.appendChild(rmBtn);
    els.queue.appendChild(card);

    item.card = card;
    item.durEl = durEl;
    item.statusEl = statusEl;
  }

  function addAudioFiles(fileList) {
    if (C.isBusy()) return;
    hideErr(els.error);
    els.successPanel.hidden = true;

    var incoming = Array.prototype.slice.call(fileList || []);
    if (!incoming.length) return;
    var room = MAX_TRACKS - queueItems.length;
    if (room <= 0) {
      showErr(els.error, '单次最多上传 ' + MAX_TRACKS + ' 首歌曲，请先上传当前队列或清空重选。');
      return;
    }

    var accepted = [];
    var skipped = 0;
    var tooBig = 0;
    for (var i = 0; i < incoming.length && accepted.length < room; i++) {
      if (!isAudioFile(incoming[i])) { skipped++; continue; }
      if (incoming[i].size > MAX_AUDIO_BYTES) { tooBig++; continue; }
      accepted.push(incoming[i]);
    }

    if (!accepted.length) {
      if (tooBig > 0) showErr(els.error, '音频超过 20 MB 上限，建议压缩为 192–320kbps MP3 或 M4A 后上传。');
      else showErr(els.error, '未检测到受支持的音频文件，请选择 MP3 / M4A / WAV / OGG / FLAC。');
      return;
    }

    accepted.forEach(function (file) {
      var parsed = parseMetaFromName(file.name);
      var item = {
        id: ++uid,
        file: file,
        url: URL.createObjectURL(file),
        title: parsed.title,
        artist: parsed.artist,
        duration: '读取中…',
        ext: safeExt(file.name),
        status: '待上传',
        card: null,
        durEl: null,
        statusEl: null
      };
      queueItems.push(item);
      renderQueueItem(item);
      probeDuration(item);
    });

    if (accepted.length < incoming.length) {
      var notes = [];
      if (queueItems.length >= MAX_TRACKS && incoming.length > accepted.length) notes.push('单次最多 ' + MAX_TRACKS + ' 首');
      if (skipped) notes.push('跳过了 ' + skipped + ' 个非音频文件');
      if (tooBig) notes.push(tooBig + ' 首超过 20 MB 未加入');
      if (notes.length) showErr(els.error, notes.join('；') + '。');
    }

    els.queue.hidden = queueItems.length === 0;
    updateUI();
  }

  function removeQueueItem(id) {
    if (C.isBusy()) return;
    var idx = queueItems.findIndex(function (it) { return it.id === id; });
    if (idx < 0) return;
    stopPreview();
    var it = queueItems[idx];
    URL.revokeObjectURL(it.url);
    if (it.card) it.card.remove();
    queueItems.splice(idx, 1);
    els.queue.hidden = queueItems.length === 0;
    updateUI();
  }

  function clearQueue() {
    if (C.isBusy()) return;
    stopPreview();
    queueItems.forEach(function (it) {
      URL.revokeObjectURL(it.url);
      if (it.card) it.card.remove();
    });
    queueItems = [];
    els.queue.innerHTML = '';
    els.queue.hidden = true;
    els.successPanel.hidden = true;
    els.progressWrap.hidden = true;
    hideErr(els.error);
    updateUI();
  }

  function setProgress(pct, text) {
    els.progressWrap.hidden = false;
    els.progressBar.style.width = Math.max(0, Math.min(100, pct)) + '%';
    els.progressTrack.setAttribute('aria-valuenow', String(Math.round(pct)));
    els.progressText.textContent = text;
  }

  /* ---------- Upload to GitHub ---------- */
  function uploadTracks() {
    if (C.isBusy()) return;
    if (!C.getToken()) {
      showErr(els.error, '请先在 STEP 01 连接 GitHub Token。');
      C.focusToken();
      return;
    }
    if (!queueItems.length) {
      showErr(els.error, '请先选择需要上传的歌曲。');
      return;
    }

    stopPreview();
    C.setBusy(true);
    hideErr(els.error);
    els.successPanel.hidden = true;

    var batch = queueItems.slice();
    batch.forEach(function (it) { setItemStatus(it, '排队中…', 'is-busy'); });
    setProgress(6, '正在连接 GitHub 仓库…');

    var baseRef = null;

    C.gh('/repos/' + C.OWNER + '/' + C.REPO + '/git/ref/heads/' + C.BRANCH)
      .then(function (ref) {
        var headSha = ref.object.sha;
        return C.gh('/repos/' + C.OWNER + '/' + C.REPO + '/git/commits/' + headSha)
          .then(function (commit) {
            baseRef = { headSha: headSha, baseTree: commit.tree.sha };
            return baseRef;
          });
      })
      .then(function () {
        setProgress(16, '读取当前歌单清单…');
        var manifest = { updated: new Date().toISOString(), tracks: [] };
        return C.gh('/repos/' + C.OWNER + '/' + C.REPO + '/contents/music/index.json?ref=' + encodeURIComponent(C.BRANCH))
          .then(function (file) {
            if (file && file.content) {
              try {
                var parsed = JSON.parse(C.decodeBase64Utf8(file.content));
                if (parsed && Array.isArray(parsed.tracks)) manifest = parsed;
              } catch (e) {}
            }
            return manifest;
          })
          .catch(function (err) {
            if (err.status === 404) return manifest;
            throw err;
          });
      })
      .then(function (manifest) {
        var treeEntries = [];
        var newTracks = [];
        var chain = Promise.resolve();

        batch.forEach(function (item, idx) {
          chain = chain.then(function () {
            setItemStatus(item, '上传音频中…', 'is-busy');
            setProgress(22 + (idx / batch.length) * 56, '正在上传第 ' + (idx + 1) + ' / ' + batch.length + ' 首：' + (item.title || item.file.name));
            return C.blobToBase64(item.file).then(function (base64) {
              return C.gh('/repos/' + C.OWNER + '/' + C.REPO + '/git/blobs', {
                method: 'POST',
                body: JSON.stringify({ content: base64, encoding: 'base64' })
              }).then(function (blob) {
                var fileName = 'track-' + C.fileStamp() + '.' + item.ext;
                treeEntries.push({
                  path: 'music/' + fileName,
                  mode: '100644',
                  type: 'blob',
                  sha: blob.sha
                });
                newTracks.push({
                  file: fileName,
                  title: (item.title || '').trim() || item.file.name.replace(/\.[^.]+$/, ''),
                  artist: (item.artist || '').trim() || 'QYX 收藏',
                  duration: (item.duration && item.duration !== '读取中…') ? item.duration : 'AUDIO',
                  date: C.localDate()
                });
                setItemStatus(item, '已上传，等待提交', '');
              });
            });
          });
        });

        return chain.then(function () {
          setProgress(82, '正在更新 music/index.json…');
          manifest.tracks = newTracks.concat(manifest.tracks || []);
          manifest.updated = new Date().toISOString();
          var manifestText = JSON.stringify(manifest, null, 2) + '\n';
          return C.gh('/repos/' + C.OWNER + '/' + C.REPO + '/git/blobs', {
            method: 'POST',
            body: JSON.stringify({ content: C.utf8ToBase64(manifestText), encoding: 'base64' })
          }).then(function (mBlob) {
            treeEntries.push({
              path: 'music/index.json',
              mode: '100644',
              type: 'blob',
              sha: mBlob.sha
            });
            return { treeEntries: treeEntries, count: newTracks.length };
          });
        });
      })
      .then(function (res) {
        setProgress(90, '正在生成仓库提交…');
        return C.gh('/repos/' + C.OWNER + '/' + C.REPO + '/git/trees', {
          method: 'POST',
          body: JSON.stringify({ base_tree: baseRef.baseTree, tree: res.treeEntries })
        }).then(function (tree) {
          return C.gh('/repos/' + C.OWNER + '/' + C.REPO + '/git/commits', {
            method: 'POST',
            body: JSON.stringify({
              message: '歌单：新增 ' + res.count + ' 首歌曲',
              tree: tree.sha,
              parents: [baseRef.headSha]
            })
          });
        }).then(function (commit) {
          return C.gh('/repos/' + C.OWNER + '/' + C.REPO + '/git/refs/heads/' + C.BRANCH, {
            method: 'PATCH',
            body: JSON.stringify({ sha: commit.sha, force: false })
          }).then(function () { return res.count; });
        });
      })
      .then(function (uploadedCount) {
        setProgress(100, '同步完成！');
        batch.forEach(function (it) {
          var idx = queueItems.indexOf(it);
          if (idx >= 0) queueItems.splice(idx, 1);
          URL.revokeObjectURL(it.url);
          if (it.card) it.card.remove();
        });
        els.queue.hidden = queueItems.length === 0;
        els.successText.textContent = '已将 ' + uploadedCount + ' 首歌曲提交至 GitHub 仓库并更新歌单。GitHub Pages 约 1 分钟后生效，回到 3D 球体即可播放并触发音频律动！';
        els.successLink.href = 'index.html?v=' + Date.now();
        els.successPanel.hidden = false;
        C.setBusy(false);
        loadMusicManage();
        els.successPanel.scrollIntoView({ behavior: C.prefersReduced() ? 'auto' : 'smooth', block: 'center' });
      })
      .catch(function (err) {
        C.setBusy(false);
        els.progressWrap.hidden = true;
        batch.forEach(function (it) { setItemStatus(it, '上传失败，可重试', 'is-error'); });
        showErr(els.error, C.messageFor(err));
        console.warn('[music-upload]', err.message);
      });
  }

  /* ---------- Manage Uploaded Songs ---------- */
  function updateManageUI() {
    var busy = C.isBusy();
    var hasToken = Boolean(C.getToken());
    var selected = managedTracks.filter(function (t) { return t.selected; }).length;
    els.manageSelected.textContent = '已选 ' + selected + ' 首';
    els.manageDelete.disabled = busy || selected === 0 || !hasToken;
    els.manageDelete.textContent = selected ? '删除所选歌曲（' + selected + '）' : '删除所选歌曲';
    els.manageHint.textContent = selected ? '确认后将同时从仓库移除音频文件。' : '勾选歌曲后可执行删除操作。';
    els.manageList.querySelectorAll('input[type="checkbox"]').forEach(function (cb) { cb.disabled = busy; });
    els.manageSelectAll.disabled = busy || !managedTracks.length;
    els.manageClear.disabled = busy || !managedTracks.length;
    els.manageRefresh.disabled = busy || !hasToken;
  }

  function resetMusicManage() {
    managedTracks = [];
    els.manageBody.hidden = true;
    els.manageLocked.hidden = false;
    els.manageCount.textContent = '—';
    els.manageList.innerHTML = '';
    els.manageEmpty.hidden = true;
    els.manageError.hidden = true;
    els.manageStatus.textContent = '';
    els.manageStatus.classList.remove('is-error');
    updateManageUI();
  }

  function renderMusicManage() {
    managedTracks.forEach(function (t) { t.selected = false; });
    els.manageList.innerHTML = '';
    els.manageCount.textContent = managedTracks.length + ' 首';
    els.manageEmpty.hidden = managedTracks.length > 0;

    managedTracks.forEach(function (track) {
      var row = document.createElement('div');
      row.className = 'music-m-row';

      var cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.className = 'music-m-check';
      cb.setAttribute('aria-label', '选择歌曲：' + (track.title || track.file));
      cb.addEventListener('change', function () {
        track.selected = cb.checked;
        row.classList.toggle('is-selected', cb.checked);
        updateManageUI();
      });

      var playBtn = document.createElement('button');
      playBtn.type = 'button';
      playBtn.className = 'music-play-mini';
      playBtn.setAttribute('aria-label', '试听：' + (track.title || track.file));
      playBtn.textContent = '▶';
      playBtn.addEventListener('click', function () {
        togglePreview('music/' + encodeURIComponent(track.file), playBtn);
      });

      var info = document.createElement('div');
      info.className = 'music-m-info';
      var titleEl = document.createElement('strong');
      titleEl.textContent = track.title || track.file;
      var subEl = document.createElement('span');
      subEl.textContent = (track.artist || 'QYX 收藏') + (track.date ? ' · ' + track.date : '');
      info.appendChild(titleEl);
      info.appendChild(subEl);

      var dur = document.createElement('span');
      dur.className = 'music-m-dur';
      dur.textContent = track.duration || 'AUDIO';

      row.appendChild(cb);
      row.appendChild(playBtn);
      row.appendChild(info);
      row.appendChild(dur);
      els.manageList.appendChild(row);
    });

    updateManageUI();
  }

  function loadMusicManage() {
    if (!C.getToken()) { resetMusicManage(); return; }
    if (C.isBusy()) return;

    els.manageLocked.hidden = true;
    els.manageBody.hidden = false;
    els.manageCount.textContent = '读取中…';
    els.manageError.hidden = true;
    els.manageEmpty.hidden = true;
    els.manageStatus.textContent = '正在读取线上歌单…';
    els.manageStatus.classList.remove('is-error');
    els.manageList.innerHTML = '';

    C.gh('/repos/' + C.OWNER + '/' + C.REPO + '/contents/music/index.json?ref=' + encodeURIComponent(C.BRANCH))
      .then(function (file) {
        if (!file || !file.content) return { tracks: [] };
        return JSON.parse(C.decodeBase64Utf8(file.content));
      })
      .then(function (data) {
        managedTracks = (Array.isArray(data && data.tracks) ? data.tracks : []).filter(function (t) {
          return t && typeof t.file === 'string' && t.file;
        });
        renderMusicManage();
        els.manageStatus.textContent = '';
      })
      .catch(function (err) {
        if (err.status === 404) {
          managedTracks = [];
          renderMusicManage();
          els.manageStatus.textContent = '';
          return;
        }
        els.manageStatus.textContent = '';
        els.manageCount.textContent = '—';
        showErr(els.manageError, '歌单读取失败：' + C.messageFor(err));
      });
  }

  function deleteSelectedTracks() {
    if (C.isBusy() || !C.getToken()) return;
    var chosen = managedTracks.filter(function (t) { return t.selected; });
    if (!chosen.length) return;
    if (!window.confirm('确定从歌单删除这 ' + chosen.length + ' 首歌曲吗？\n\n将同时从 GitHub 仓库移除音频文件并更新歌单。')) return;

    stopPreview();
    var chosenMap = {};
    chosen.forEach(function (t) { chosenMap[t.file] = true; });

    C.setBusy(true);
    els.manageError.hidden = true;
    els.manageStatus.textContent = '正在提交删除…';
    els.manageStatus.classList.remove('is-error');

    var headSha = '';
    var baseTree = '';

    C.gh('/repos/' + C.OWNER + '/' + C.REPO + '/git/ref/heads/' + C.BRANCH)
      .then(function (ref) {
        headSha = ref.object.sha;
        return C.gh('/repos/' + C.OWNER + '/' + C.REPO + '/git/commits/' + headSha);
      })
      .then(function (commit) {
        baseTree = commit.tree.sha;
        return C.gh('/repos/' + C.OWNER + '/' + C.REPO + '/contents/music/index.json?ref=' + encodeURIComponent(C.BRANCH));
      })
      .then(function (file) {
        if (!file || !file.content) throw new Error('歌单清单读取失败，请稍后重试。');
        var manifest = JSON.parse(C.decodeBase64Utf8(file.content));
        if (!manifest || !Array.isArray(manifest.tracks)) throw new Error('歌单清单格式异常。');
        manifest.tracks = manifest.tracks.filter(function (t) { return !chosenMap[t.file]; });
        manifest.updated = new Date().toISOString();
        var text = JSON.stringify(manifest, null, 2) + '\n';
        return C.gh('/repos/' + C.OWNER + '/' + C.REPO + '/git/blobs', {
          method: 'POST',
          body: JSON.stringify({ content: C.utf8ToBase64(text), encoding: 'base64' })
        }).then(function (blob) {
          var entries = [{
            path: 'music/index.json',
            mode: '100644',
            type: 'blob',
            sha: blob.sha
          }];
          chosen.forEach(function (t) {
            entries.push({
              path: 'music/' + t.file,
              mode: '100644',
              type: 'blob',
              sha: null
            });
          });
          return C.gh('/repos/' + C.OWNER + '/' + C.REPO + '/git/trees', {
            method: 'POST',
            body: JSON.stringify({ base_tree: baseTree, tree: entries })
          });
        });
      })
      .then(function (tree) {
        return C.gh('/repos/' + C.OWNER + '/' + C.REPO + '/git/commits', {
          method: 'POST',
          body: JSON.stringify({
            message: '歌单：删除 ' + chosen.length + ' 首歌曲',
            tree: tree.sha,
            parents: [headSha]
          })
        });
      })
      .then(function (commit) {
        return C.gh('/repos/' + C.OWNER + '/' + C.REPO + '/git/refs/heads/' + C.BRANCH, {
          method: 'PATCH',
          body: JSON.stringify({ sha: commit.sha, force: false })
        });
      })
      .then(function () {
        managedTracks = managedTracks.filter(function (t) { return !chosenMap[t.file]; });
        C.setBusy(false);
        renderMusicManage();
        els.manageStatus.textContent = '已删除 ' + chosen.length + ' 首歌曲，GitHub Pages 约 1 分钟后更新在线歌单。';
        els.manageStatus.classList.remove('is-error');
      })
      .catch(function (err) {
        C.setBusy(false);
        els.manageStatus.textContent = '删除失败：' + C.messageFor(err);
        els.manageStatus.classList.add('is-error');
      });
  }

  /* ---------- Event Bindings ---------- */
  els.dropzone.addEventListener('click', function () {
    if (!C.isBusy()) els.input.click();
  });
  els.input.addEventListener('change', function () {
    addAudioFiles(els.input.files);
    els.input.value = '';
  });
  els.clearBtn.addEventListener('click', clearQueue);
  els.uploadBtn.addEventListener('click', uploadTracks);
  els.againBtn.addEventListener('click', function () {
    clearQueue();
    els.dropzone.scrollIntoView({ behavior: C.prefersReduced() ? 'auto' : 'smooth', block: 'center' });
  });

  ['dragenter', 'dragover'].forEach(function (ev) {
    els.dropzone.addEventListener(ev, function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (!C.isBusy()) els.dropzone.classList.add('is-dragover');
    });
  });
  ['dragleave', 'dragend'].forEach(function (ev) {
    els.dropzone.addEventListener(ev, function () {
      els.dropzone.classList.remove('is-dragover');
    });
  });
  els.dropzone.addEventListener('drop', function (e) {
    e.preventDefault();
    e.stopPropagation();
    els.dropzone.classList.remove('is-dragover');
    if (!C.isBusy() && e.dataTransfer && e.dataTransfer.files) addAudioFiles(e.dataTransfer.files);
  });

  els.manageSelectAll.addEventListener('click', function () {
    if (C.isBusy()) return;
    managedTracks.forEach(function (t) { t.selected = true; });
    els.manageList.querySelectorAll('.music-m-row').forEach(function (row) {
      row.classList.add('is-selected');
      var cb = row.querySelector('input[type="checkbox"]');
      if (cb) cb.checked = true;
    });
    updateManageUI();
  });

  els.manageClear.addEventListener('click', function () {
    if (C.isBusy()) return;
    managedTracks.forEach(function (t) { t.selected = false; });
    els.manageList.querySelectorAll('.music-m-row').forEach(function (row) {
      row.classList.remove('is-selected');
      var cb = row.querySelector('input[type="checkbox"]');
      if (cb) cb.checked = false;
    });
    updateManageUI();
  });

  els.manageRefresh.addEventListener('click', function () {
    if (!C.isBusy()) loadMusicManage();
  });
  els.manageConnect.addEventListener('click', C.focusToken);
  els.manageDelete.addEventListener('click', deleteSelectedTracks);

  window.addEventListener('beforeunload', function () {
    queueItems.forEach(function (it) { URL.revokeObjectURL(it.url); });
  });

  /* ---------- Sync with Shared Token State ---------- */
  function onConsoleState(state) {
    updateUI();
    var tk = (state && state.token) || '';
    if (tk && tk !== lastToken) {
      lastToken = tk;
      loadMusicManage();
    } else if (!tk && lastToken) {
      lastToken = '';
      resetMusicManage();
    }
  }

  C.onStateChange(onConsoleState);
  onConsoleState({ token: C.getToken(), busy: C.isBusy() });
})();
