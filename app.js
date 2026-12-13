/* ============================================================
   QYX — Lightweight Shared Core (Zero Frame Drops)
   Theme · Clock · Precision Cursor · Toast · Clipboard
   ============================================================ */
(function () {
  'use strict';

  var root = document.documentElement;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  function prefersReduced() { return reduceMotion.matches; }

  /* ---------------------------------------------------------
     1. Theme Switch (Obsidian Dark / Platinum Light)
     --------------------------------------------------------- */
  var themeToggle = document.getElementById('themeToggle');
  var themeMeta = document.querySelector('meta[name="theme-color"]');

  function syncTheme() {
    var isLight = root.dataset.theme === 'light';
    if (themeToggle) {
      themeToggle.setAttribute('aria-label', isLight ? '切换到深色曜石模式' : '切换到浅色铂金模式');
      themeToggle.title = isLight ? '切换到深色模式' : '切换到浅色模式';
    }
    if (themeMeta) themeMeta.setAttribute('content', isLight ? '#f4f5f8' : '#06070a');
  }

  function toggleTheme() {
    var next = root.dataset.theme === 'light' ? 'dark' : 'light';
    root.dataset.theme = next;
    syncTheme();
    try { localStorage.setItem('qyx-theme-v3', next); } catch (e) {}
  }

  syncTheme();
  if (themeToggle) themeToggle.addEventListener('click', toggleTheme);

  /* ---------------------------------------------------------
     2. Live UTC+8 Studio Clock
     --------------------------------------------------------- */
  (function liveClock() {
    var el = document.getElementById('liveClock');
    if (!el) return;
    function tick() {
      var now = new Date();
      var utc = now.getTime() + now.getTimezoneOffset() * 60000;
      var bj = new Date(utc + 8 * 3600000);
      var pad = function (n) { return String(n).padStart(2, '0'); };
      el.textContent = 'UTC+8 ' + pad(bj.getHours()) + ':' + pad(bj.getMinutes()) + ':' + pad(bj.getSeconds());
    }
    tick();
    window.setInterval(tick, 1000);
  })();

  /* ---------------------------------------------------------
     3. Ultra-Light Precision Cursor (Transform-only, Zero Blur)
     --------------------------------------------------------- */
  (function precisionCursor() {
    if (!finePointer.matches || prefersReduced()) return;
    var dot = document.getElementById('cursorDot');
    var ring = document.getElementById('cursorRing');
    var label = document.getElementById('cursorLabel');
    if (!dot || !ring) return;

    root.classList.add('has-custom-cursor');
    var mx = -100, my = -100, rx = -100, ry = -100;
    var visible = false;
    var raf = 0;

    function tick() {
      raf = 0;
      var dx = mx - rx;
      var dy = my - ry;
      rx += dx * 0.22;
      ry += dy * 0.22;
      ring.style.transform = 'translate3d(' + rx.toFixed(1) + 'px,' + ry.toFixed(1) + 'px,0)';
      if (visible && (Math.abs(dx) > 0.2 || Math.abs(dy) > 0.2)) {
        raf = window.requestAnimationFrame(tick);
      }
    }

    window.addEventListener('pointermove', function (e) {
      mx = e.clientX;
      my = e.clientY;
      dot.style.transform = 'translate3d(' + mx + 'px,' + my + 'px,0)';
      if (!visible) {
        visible = true;
        rx = mx; ry = my;
        dot.classList.remove('is-hidden');
        ring.classList.remove('is-hidden');
      }
      if (!raf) raf = window.requestAnimationFrame(tick);

      var target = e.target.closest('[data-cursor]');
      if (target) {
        var text = target.getAttribute('data-cursor');
        if (label && label.textContent !== text) label.textContent = text;
        ring.classList.add('is-labeled');
        ring.classList.remove('is-hover');
      } else if (e.target.closest('a, button, input')) {
        ring.classList.remove('is-labeled');
        ring.classList.add('is-hover');
      } else {
        ring.classList.remove('is-labeled', 'is-hover');
      }
    }, { passive: true });

    document.addEventListener('pointerleave', function () {
      visible = false;
      dot.classList.add('is-hidden');
      ring.classList.add('is-hidden');
    });
  })();

  /* ---------------------------------------------------------
     4. Shared Subpage Helpers (Gallery / Upload / 404)
     --------------------------------------------------------- */
  (function subpageUI() {
    var progressBar = document.getElementById('progressBar');
    var backTop = document.getElementById('backTop');
    var menuToggle = document.getElementById('menuToggle');
    var mobileDrawer = document.getElementById('mobileDrawer');

    if (menuToggle && mobileDrawer) {
      menuToggle.addEventListener('click', function () {
        var open = mobileDrawer.hidden;
        mobileDrawer.hidden = !open;
        menuToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
      mobileDrawer.addEventListener('click', function (e) {
        if (e.target.closest('a')) {
          mobileDrawer.hidden = true;
          menuToggle.setAttribute('aria-expanded', 'false');
        }
      });
    }

    if (!progressBar && !backTop) return;
    var ticking = false;
    function onScroll() {
      ticking = false;
      var y = window.scrollY || document.documentElement.scrollTop;
      var max = document.documentElement.scrollHeight - window.innerHeight;
      if (progressBar) progressBar.style.transform = 'scaleX(' + (max > 0 ? Math.min(1, y / max) : 0) + ')';
      if (backTop) backTop.classList.toggle('is-visible', y > 420);
    }
    if (backTop) {
      backTop.addEventListener('click', function () {
        window.scrollTo({ top: 0, behavior: prefersReduced() ? 'auto' : 'smooth' });
      });
    }
    window.addEventListener('scroll', function () {
      if (!ticking) { ticking = true; window.requestAnimationFrame(onScroll); }
    }, { passive: true });
    onScroll();
  })();

  /* ---------------------------------------------------------
     5. Toast & Clipboard
     --------------------------------------------------------- */
  var toastEl = document.getElementById('toast');
  var toastTimer = 0;

  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () { toastEl.classList.remove('show'); }, 2600);
  }

  function copyString(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (resolve, reject) {
      var ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try {
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        if (ok) resolve(); else reject(new Error('copy failed'));
      } catch (err) { document.body.removeChild(ta); reject(err); }
    });
  }

  function copyWithToast(text, msg) {
    copyString(text)
      .then(function () { showToast(msg || '已复制到剪贴板'); })
      .catch(function () { showToast('复制失败，请手动复制'); });
  }

  document.querySelectorAll('[data-copy]').forEach(function (el) {
    el.addEventListener('click', function () {
      var val = el.getAttribute('data-copy');
      if (val) copyWithToast(val, el.getAttribute('data-copy-msg'));
    });
  });

  window.QYX = {
    toast: showToast,
    copy: copyWithToast,
    toggleTheme: toggleTheme
  };
})();
