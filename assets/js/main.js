/* ============================================================
   Cherish 博客 · 动态交互脚本
   主题切换 / 阅读进度 / 回到顶部 / 滚动入场 / 打字机 / 粒子网络
   ============================================================ */
(function () {
  'use strict';

  var root = document.documentElement;

  /* ---------------- 主题切换 ---------------- */
  var themeBtn = document.getElementById('theme-toggle');
  if (themeBtn) {
    themeBtn.addEventListener('click', function () {
      var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      root.setAttribute('data-theme', next);
      try { localStorage.setItem('blog-theme', next); } catch (e) {}
    });
  }

  /* ---------------- 阅读进度条 + 回到顶部 ---------------- */
  var bar = document.getElementById('progress-bar');
  var topBtn = document.getElementById('back-to-top');
  var scrollMax = 0;
  var scrollQueued = false;

  function measureScroll() {
    var h = document.documentElement;
    scrollMax = h.scrollHeight - h.clientHeight;
  }

  function paintScroll() {
    scrollQueued = false;
    var top = window.scrollY || document.documentElement.scrollTop || 0;
    var p = scrollMax > 0 ? Math.min(1, top / scrollMax) : 0;
    if (bar) bar.style.transform = 'scaleX(' + p + ')';
    if (topBtn) topBtn.classList.toggle('show', top > 420);
  }

  // 滚动事件每帧可能触发多次：合并到一次 rAF，避免重复读写样式
  window.addEventListener('scroll', function () {
    if (!scrollQueued) {
      scrollQueued = true;
      requestAnimationFrame(paintScroll);
    }
  }, { passive: true });
  window.addEventListener('resize', measureScroll);
  window.addEventListener('load', measureScroll);
  measureScroll();
  paintScroll();

  if (topBtn) {
    topBtn.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  /* ---------------- 滚动入场（IntersectionObserver） ---------------- */
  var revealEls = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          en.target.classList.add('in');
          io.unobserve(en.target);
        }
      });
    }, { threshold: 0, rootMargin: '0px 0px -40px 0px' });

    revealEls.forEach(function (el, i) {
      // 首页列表交错入场
      if (el.classList.contains('post-card')) {
        el.style.transitionDelay = Math.min(i, 6) * 90 + 'ms';
      }
      io.observe(el);
    });
  } else {
    revealEls.forEach(function (el) { el.classList.add('in'); });
  }

  /* ---------------- 打字机效果 ---------------- */
  var typed = document.getElementById('typed');
  if (typed) {
    var phrases = JSON.parse(typed.getAttribute('data-phrases') || '[]');
    var pi = 0, ci = 0, deleting = false;

    function tick() {
      var word = phrases[pi];
      typed.textContent = word.slice(0, ci);

      if (!deleting && ci < word.length) {
        ci++;
        setTimeout(tick, 85);                       // 打字
      } else if (deleting && ci > 0) {
        ci--;
        setTimeout(tick, 38);                        // 删除
      } else {
        if (!deleting) {
          deleting = true;
          setTimeout(tick, 1800);                    // 停留
        } else {
          deleting = false;
          pi = (pi + 1) % phrases.length;
          setTimeout(tick, 300);
        }
      }
    }
    tick();
  }

  /* ---------------- 侧边文章目录（TOC） ---------------- */
  var toc = document.getElementById('toc');
  var tocNav = toc ? toc.querySelector('.toc-nav') : null;
  var postBody = document.querySelector('.post-content');

  if (toc && tocNav && postBody) {
    var heads = postBody.querySelectorAll('h2, h3');
    var tocLinks = [];
    var usedIds = {};

    Array.prototype.forEach.call(heads, function (h, idx) {
      var id = h.id;
      if (!id) {
        id = 'sec-' + (idx + 1);
        while (usedIds[id]) id += '-x';
        h.id = id;
      }
      usedIds[id] = true;

      var a = document.createElement('a');
      a.href = '#' + id;
      a.textContent = (h.textContent || '').trim();
      a.className = 'toc-item toc-h' + h.tagName.charAt(1);
      tocNav.appendChild(a);
      tocLinks.push({ link: a, head: h });
    });

    if (tocLinks.length < 2) {
      toc.parentNode.removeChild(toc);
    } else {
      toc.classList.add('ready');

      var tocTicking = false;
      function syncToc() {
        tocTicking = false;
        var offset = 96;
        var active = 0;
        for (var i = 0; i < tocLinks.length; i++) {
          if (tocLinks[i].head.getBoundingClientRect().top <= offset) active = i;
          else break;
        }
        // 滚动到底部时高亮最后一项
        if (window.innerHeight + window.scrollY >= document.body.scrollHeight - 40) {
          active = tocLinks.length - 1;
        }
        tocLinks.forEach(function (item, i) {
          item.link.classList.toggle('active', i === active);
        });
      }
      window.addEventListener('scroll', function () {
        if (!tocTicking) { tocTicking = true; requestAnimationFrame(syncToc); }
      }, { passive: true });
      syncToc();
    }
  }

  /* ---------------- 粒子网络背景（Canvas） ---------------- */
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var canvas = document.getElementById('bg-canvas');

  if (canvas && !reduceMotion) {
    var ctx = canvas.getContext('2d');
    var W = 0, H = 0;
    var particles = [];
    var mouse = { x: -9999, y: -9999 };
    var rafId = null;

    // 根据屏幕大小决定粒子数量，保证性能
    var COUNT = Math.min(
      48,
      Math.max(20, Math.floor(window.innerWidth * window.innerHeight / 34000))
    );
    var LINK_DIST = 130;          // 粒子连线距离
    var LINK_DIST2 = LINK_DIST * LINK_DIST;
    var MOUSE_RADIUS = 150;       // 鼠标影响半径
    var FRAME_STEP = 1000 / 30;   // 粒子背景按 30fps 跑，肉眼几乎无差别
    var lastTime = 0;

    function resize() {
      W = canvas.width = window.innerWidth;
      H = canvas.height = window.innerHeight;
    }

    function initParticles() {
      particles = [];
      for (var i = 0; i < COUNT; i++) {
        particles.push({
          x: Math.random() * W,
          y: Math.random() * H,
          vx: (Math.random() - 0.5) * 0.45,
          vy: (Math.random() - 0.5) * 0.45,
          r: Math.random() * 1.8 + 0.7
        });
      }
    }

    function palette() {
      return root.getAttribute('data-theme') === 'light'
        ? { dot: '59, 91, 219',  line: '59, 91, 219' }
        : { dot: '139, 156, 255', line: '110, 160, 255' };
    }

    // 主题色缓存，避免每帧读 DOM 属性再重建对象
    var pal = palette();
    new MutationObserver(function () { pal = palette(); })
      .observe(root, { attributes: true, attributeFilter: ['data-theme'] });

    function frame(ts) {
      rafId = requestAnimationFrame(frame);
      if (ts - lastTime < FRAME_STEP - 2) return;   // 降频到约 30fps
      lastTime = ts;

      ctx.clearRect(0, 0, W, H);
      var c = pal;

      for (var i = 0; i < particles.length; i++) {
        var p = particles[i];

        // 鼠标轻微吸引
        var mdx = mouse.x - p.x, mdy = mouse.y - p.y;
        var md2 = mdx * mdx + mdy * mdy;
        if (md2 < MOUSE_RADIUS * MOUSE_RADIUS) {
          p.x += mdx * 0.0016;
          p.y += mdy * 0.0016;
        }

        p.x += p.vx;
        p.y += p.vy;
        if (p.x < 0 || p.x > W) p.vx *= -1;
        if (p.y < 0 || p.y > H) p.vy *= -1;

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(' + c.dot + ', 0.75)';
        ctx.fill();
      }

      // 粒子间连线
      ctx.lineWidth = 1;
      for (var a = 0; a < particles.length; a++) {
        for (var b = a + 1; b < particles.length; b++) {
          var p1 = particles[a], p2 = particles[b];
          var dx = p1.x - p2.x, dy = p1.y - p2.y;
          var d2 = dx * dx + dy * dy;
          if (d2 < LINK_DIST2) {
            var alpha = 0.16 * (1 - d2 / LINK_DIST2);
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.strokeStyle = 'rgba(' + c.line + ', ' + alpha.toFixed(3) + ')';
            ctx.stroke();
          }
        }
      }
    }

    resize();
    initParticles();
    rafId = requestAnimationFrame(frame);

    var resizeTimer = null;
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () { resize(); initParticles(); }, 200);
    });

    window.addEventListener('mousemove', function (e) {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
    }, { passive: true });

    window.addEventListener('mouseout', function () {
      mouse.x = -9999;
      mouse.y = -9999;
    });

    // 标签页隐藏时暂停动画，省电
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        if (rafId) cancelAnimationFrame(rafId);
        rafId = null;
      } else if (!rafId) {
        rafId = requestAnimationFrame(frame);
      }
    });
  }
})();
