/**
 * starfield.js
 * Fundo estelar em paralaxe 3 camadas (60 FPS), estrelas cadentes sutis,
 * navegação responsiva, destaque de seção ativa e animações de revelação.
 */
(function () {
  'use strict';

  window.Gravidade = window.Gravidade || {};

  // =========================================================================
  // 1. STARFIELD PARALLAX 3 CAMADAS (CANVAS 2D)
  // =========================================================================
  function initStarfield() {
    var canvas = document.getElementById('starfield-canvas');
    if (!canvas) return;

    var ctx = null;
    var width = window.innerWidth || 1280;
    var height = window.innerHeight || 720;
    var dpr = 1;

    var motionQuery = window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;
    var reducedMotion = Boolean(motionQuery && motionQuery.matches);

    var rafId = null;
    var lastTime = 0;
    var elapsed = 0;
    var idleFrameAccum = 0;

    // Estado de paralaxe suavizado (mouse + scroll)
    var targetMouseX = 0;
    var targetMouseY = 0;
    var currentMouseX = 0;
    var currentMouseY = 0;
    var targetScrollY = window.scrollY || window.pageYOffset || 0;
    var currentScrollY = targetScrollY;

    // Margem extra para wrap infinito suave sem bordas vazias
    var PAD = 64;

    // Camadas de estrelas e meteoros ativos
    var layers = [];
    var meteors = [];
    var nextMeteorDelay = 2.8 + Math.random() * 3.5;

    // Sprites pré-renderizados para halos luminosos das estrelas de primeiro plano (Layer 3)
    var glowSprites = {};

    function createGlowSprite(hexColor, rgbTriplet, size) {
      var off = document.createElement('canvas');
      off.width = size;
      off.height = size;
      var octx = off.getContext('2d');
      if (!octx) return off;

      var half = size / 2;
      var grad = octx.createRadialGradient(half, half, 0, half, half, half);
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
      grad.addColorStop(0.18, 'rgba(' + rgbTriplet + ', 0.85)');
      grad.addColorStop(0.45, 'rgba(' + rgbTriplet + ', 0.28)');
      grad.addColorStop(1, 'rgba(' + rgbTriplet + ', 0)');

      octx.fillStyle = grad;
      octx.beginPath();
      octx.arc(half, half, half, 0, Math.PI * 2);
      octx.fill();

      // Núcleo nítido
      octx.fillStyle = hexColor;
      octx.beginPath();
      octx.arc(half, half, size * 0.09, 0, Math.PI * 2);
      octx.fill();

      return off;
    }

    function buildGlowSprites() {
      var palette = [
        { key: '#F8FAFC', rgb: '248, 250, 252' },
        { key: '#00E5FF', rgb: '0, 229, 255' },
        { key: '#F59E0B', rgb: '245, 158, 11' },
        { key: '#8B5CF6', rgb: '139, 92, 246' }
      ];
      for (var i = 0; i < palette.length; i++) {
        glowSprites[palette[i].key] = createGlowSprite(
          palette[i].key,
          palette[i].rgb,
          44
        );
      }
    }

    function pickRandom(list) {
      return list[Math.floor(Math.random() * list.length)];
    }

    function setupCanvasSize() {
      var physics = window.Gravidade && window.Gravidade.Physics;
      var usedHelper = false;

      if (physics && typeof physics.setupHiDPICanvas === 'function') {
        try {
          // Limita DPR do starfield de tela inteira a 1.25 para reduzir fill-rate em até 60%
          var res = physics.setupHiDPICanvas(canvas, 1.25);
          if (res && res.ctx && res.width >= 10 && res.height >= 10) {
            ctx = res.ctx;
            width = res.width;
            height = res.height;
            dpr = res.dpr || 1;
            usedHelper = true;
          }
        } catch (_err) {
          usedHelper = false;
        }
      }

      if (!usedHelper) {
        width = Math.max(window.innerWidth || 320, 320);
        height = Math.max(window.innerHeight || 320, 320);
        dpr = Math.min(window.devicePixelRatio || 1, 1.25);
        var pxW = Math.round(width * dpr);
        var pxH = Math.round(height * dpr);
        if (canvas.width !== pxW || canvas.height !== pxH) {
          canvas.width = pxW;
          canvas.height = pxH;
        }
        ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }
      }
    }

    function buildLayerTileCanvas(stars, cfg, spanW, spanH) {
      var tile = document.createElement('canvas');
      tile.width = Math.max(1, Math.round(spanW * dpr));
      tile.height = Math.max(1, Math.round(spanH * dpr));
      var tctx = tile.getContext('2d');
      if (!tctx) return null;

      tctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      for (var i = 0; i < stars.length; i++) {
        var s = stars[i];
        if (cfg.softRing && s.r > 1.3) {
          tctx.globalAlpha = s.baseAlpha * 0.22;
          tctx.fillStyle = s.color;
          tctx.beginPath();
          tctx.arc(s.x, s.y, s.r * 2.4, 0, Math.PI * 2);
          tctx.fill();
        }
        tctx.globalAlpha = s.baseAlpha;
        tctx.fillStyle = s.color;
        tctx.beginPath();
        tctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        tctx.fill();
      }
      tctx.globalAlpha = 1;
      return tile;
    }

    function generateStars() {
      var area = width * height;
      // Escala proporcional à área da tela com limites seguros para mobile e 4K
      var densityScale = Math.max(0.45, Math.min(1.65, area / (1440 * 900)));

      var spanW = width + PAD * 2;
      var spanH = height + PAD * 2;

      var layerConfigs = [
        // Camada 1 (fundo distante): pré-renderizada em tile offscreen
        {
          count: Math.round(185 * densityScale),
          minR: 0.45,
          maxR: 1.05,
          minAlpha: 0.25,
          maxAlpha: 0.72,
          twinkleSpeedMin: 0.5,
          twinkleSpeedMax: 1.5,
          twinkleAmp: 0.22,
          mouseFactor: 9,
          scrollFactor: 0.045,
          colors: ['#F8FAFC', '#E2E8F0', '#CBD5E1', '#94A3B8'],
          halo: false,
          preRenderTile: true
        },
        // Camada 2 (meio): estrelas médias pré-renderizadas em tile offscreen
        {
          count: Math.round(78 * densityScale),
          minR: 0.95,
          maxR: 1.65,
          minAlpha: 0.45,
          maxAlpha: 0.88,
          twinkleSpeedMin: 0.9,
          twinkleSpeedMax: 2.2,
          twinkleAmp: 0.24,
          mouseFactor: 22,
          scrollFactor: 0.11,
          colors: ['#F8FAFC', '#E0F7FF', '#00E5FF', '#C4B5FD', '#8B5CF6'],
          halo: false,
          softRing: true,
          preRenderTile: true
        },
        // Camada 3 (próxima): estrelas brilhantes de destaque com halo radial suave e cintilação ao vivo
        {
          count: Math.round(28 * densityScale),
          minR: 1.45,
          maxR: 2.35,
          minAlpha: 0.68,
          maxAlpha: 1.0,
          twinkleSpeedMin: 1.1,
          twinkleSpeedMax: 2.5,
          twinkleAmp: 0.18,
          mouseFactor: 38,
          scrollFactor: 0.21,
          colors: ['#F8FAFC', '#F8FAFC', '#00E5FF', '#8B5CF6', '#F59E0B'],
          halo: true,
          preRenderTile: false
        }
      ];

      layers = [];

      for (var l = 0; l < layerConfigs.length; l++) {
        var cfg = layerConfigs[l];
        var stars = [];

        for (var i = 0; i < cfg.count; i++) {
          var radius = cfg.minR + Math.random() * (cfg.maxR - cfg.minR);
          var baseAlpha = cfg.minAlpha + Math.random() * (cfg.maxAlpha - cfg.minAlpha);
          var color = pickRandom(cfg.colors);
          stars.push({
            x: Math.random() * spanW,
            y: Math.random() * spanH,
            r: radius,
            baseAlpha: baseAlpha,
            color: color,
            phase: Math.random() * Math.PI * 2,
            speed:
              cfg.twinkleSpeedMin +
              Math.random() * (cfg.twinkleSpeedMax - cfg.twinkleSpeedMin),
            sparkle: cfg.halo && radius > 1.95
          });
        }

        layers.push({
          cfg: cfg,
          stars: stars,
          tileCanvas: cfg.preRenderTile
            ? buildLayerTileCanvas(stars, cfg, spanW, spanH)
            : null
        });
      }
    }

    function spawnMeteor() {
      var fromRight = Math.random() > 0.35;
      var startX = fromRight
        ? width * (0.45 + Math.random() * 0.55)
        : width * (0.05 + Math.random() * 0.45);
      var startY = height * (0.04 + Math.random() * 0.36);

      var angleDeg = fromRight
        ? 135 + Math.random() * 24 // diagonal para baixo-esquerda
        : 22 + Math.random() * 24; // diagonal para baixo-direita
      var angleRad = (angleDeg * Math.PI) / 180;
      var speed = 520 + Math.random() * 340;

      var accentColors = [
        { head: '#F8FAFC', tail: '0, 229, 255' },
        { head: '#F8FAFC', tail: '248, 250, 252' },
        { head: '#FEF3C7', tail: '245, 158, 11' },
        { head: '#EDE9FE', tail: '139, 92, 246' }
      ];
      var palette = pickRandom(accentColors);

      meteors.push({
        x: startX,
        y: startY,
        vx: Math.cos(angleRad) * speed,
        vy: Math.sin(angleRad) * speed,
        length: 85 + Math.random() * 95,
        age: 0,
        maxAge: 0.65 + Math.random() * 0.45,
        headColor: palette.head,
        tailRgb: palette.tail
      });
    }

    function wrapCoord(value, span) {
      var m = value % span;
      return m < 0 ? m + span : m;
    }

    function renderFrame(dt) {
      if (!ctx) return;

      var spanW = width + PAD * 2;
      var spanH = height + PAD * 2;

      // Suavização exponencial independente da taxa de quadros
      if (!reducedMotion) {
        var lerpFactor = 1 - Math.exp(-dt * 4.5);
        currentMouseX += (targetMouseX - currentMouseX) * lerpFactor;
        currentMouseY += (targetMouseY - currentMouseY) * lerpFactor;
        currentScrollY += (targetScrollY - currentScrollY) * Math.min(1, dt * 10);
      }

      // Limpa o canvas mantendo transparência para o gradiente/nebulosas do CSS
      ctx.clearRect(0, 0, width, height);

      // Desenha as 3 camadas de estrelas (Camadas 1 e 2 via blitting offscreen ultra-rápido)
      for (var l = 0; l < layers.length; l++) {
        var layer = layers[l];
        var cfg = layer.cfg;
        var stars = layer.stars;

        var offsetX = reducedMotion ? 0 : -currentMouseX * cfg.mouseFactor;
        var offsetY = reducedMotion
          ? 0
          : -currentMouseY * cfg.mouseFactor - currentScrollY * cfg.scrollFactor;

        if (layer.tileCanvas) {
          var ox = wrapCoord(offsetX, spanW) - PAD;
          var oy = wrapCoord(offsetY, spanH) - PAD;
          var xStarts = [ox - spanW, ox, ox + spanW];
          var yStarts = [oy - spanH, oy, oy + spanH];
          ctx.globalAlpha = 1;
          for (var xi = 0; xi < 3; xi++) {
            var drawX = xStarts[xi];
            if (drawX + spanW <= 0 || drawX >= width) continue;
            for (var yi = 0; yi < 3; yi++) {
              var drawY = yStarts[yi];
              if (drawY + spanH <= 0 || drawY >= height) continue;
              ctx.drawImage(layer.tileCanvas, drawX, drawY, spanW, spanH);
            }
          }
          continue;
        }

        for (var i = 0; i < stars.length; i++) {
          var s = stars[i];
          var px = wrapCoord(s.x + offsetX, spanW) - PAD;
          var py = wrapCoord(s.y + offsetY, spanH) - PAD;

          // Culling fora da área visível
          if (px < -24 || px > width + 24 || py < -24 || py > height + 24) {
            continue;
          }

          var twinkle = reducedMotion
            ? 0
            : Math.sin(elapsed * s.speed + s.phase) * cfg.twinkleAmp;
          var alpha = Math.max(0.08, Math.min(1, s.baseAlpha + twinkle));

          var sprite = glowSprites[s.color] || glowSprites['#F8FAFC'];
          var drawSize = s.r * 9.5;
          ctx.globalAlpha = alpha;
          ctx.drawImage(sprite, px - drawSize / 2, py - drawSize / 2, drawSize, drawSize);

          // Brilho em cruz discreto nas estrelas mais próximas
          if (s.sparkle) {
            var rayLen = s.r * 4.2 * (0.85 + 0.15 * Math.sin(elapsed * 2 + s.phase));
            ctx.strokeStyle = s.color;
            ctx.lineWidth = 0.7;
            ctx.globalAlpha = alpha * 0.42;
            ctx.beginPath();
            ctx.moveTo(px - rayLen, py);
            ctx.lineTo(px + rayLen, py);
            ctx.moveTo(px, py - rayLen);
            ctx.lineTo(px, py + rayLen);
            ctx.stroke();
          }
        }
      }

      // Estrelas cadentes sutis (somente com movimento ativo)
      if (!reducedMotion) {
        nextMeteorDelay -= dt;
        if (nextMeteorDelay <= 0 && meteors.length < 2) {
          spawnMeteor();
          nextMeteorDelay = 3.8 + Math.random() * 4.5;
        }

        for (var m = meteors.length - 1; m >= 0; m--) {
          var meteor = meteors[m];
          meteor.age += dt;
          if (meteor.age >= meteor.maxAge) {
            meteors.splice(m, 1);
            continue;
          }

          meteor.x += meteor.vx * dt;
          meteor.y += meteor.vy * dt;

          var lifeProgress = meteor.age / meteor.maxAge;
          // Fade-in rápido nos primeiros 18%, fade-out suave no restante
          var fade =
            lifeProgress < 0.18
              ? lifeProgress / 0.18
              : Math.max(0, 1 - (lifeProgress - 0.18) / 0.82);

          var speedMag = Math.hypot(meteor.vx, meteor.vy) || 1;
          var tailX = meteor.x - (meteor.vx / speedMag) * meteor.length;
          var tailY = meteor.y - (meteor.vy / speedMag) * meteor.length;

          var tailGrad = ctx.createLinearGradient(meteor.x, meteor.y, tailX, tailY);
          tailGrad.addColorStop(0, 'rgba(255, 255, 255, ' + (0.85 * fade).toFixed(3) + ')');
          tailGrad.addColorStop(
            0.25,
            'rgba(' + meteor.tailRgb + ', ' + (0.55 * fade).toFixed(3) + ')'
          );
          tailGrad.addColorStop(1, 'rgba(' + meteor.tailRgb + ', 0)');

          ctx.globalAlpha = 1;
          ctx.strokeStyle = tailGrad;
          ctx.lineWidth = 1.6;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(meteor.x, meteor.y);
          ctx.lineTo(tailX, tailY);
          ctx.stroke();

          // Ponto luminoso da ponta
          ctx.globalAlpha = 0.92 * fade;
          ctx.fillStyle = meteor.headColor;
          ctx.beginPath();
          ctx.arc(meteor.x, meteor.y, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.globalAlpha = 1;
    }

    function loop(timestamp) {
      if (reducedMotion) {
        rafId = null;
        return;
      }

      if (!lastTime) lastTime = timestamp;
      var dt = Math.min((timestamp - lastTime) / 1000, 0.05);
      lastTime = timestamp;
      elapsed += dt;

      var isMoving =
        Math.abs(targetMouseX - currentMouseX) > 0.002 ||
        Math.abs(targetMouseY - currentMouseY) > 0.002 ||
        Math.abs(targetScrollY - currentScrollY) > 0.5 ||
        meteors.length > 0;

      if (isMoving) {
        idleFrameAccum = 0;
        renderFrame(dt);
      } else {
        // Quando parado, reduz o ritmo do brilho ambiente para ~20 FPS (economiza CPU/GPU)
        idleFrameAccum += dt;
        if (idleFrameAccum >= 0.05) {
          var stepDt = Math.min(idleFrameAccum, 0.1);
          idleFrameAccum = 0;
          renderFrame(stepDt);
        }
      }

      rafId = window.requestAnimationFrame(loop);
    }

    function startAnimation() {
      if (rafId !== null) return;
      if (reducedMotion) {
        renderFrame(0);
        return;
      }
      lastTime = 0;
      rafId = window.requestAnimationFrame(loop);
    }

    function stopAnimation() {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    }

    // Eventos de paralaxe (mouse + scroll)
    window.addEventListener(
      'mousemove',
      function (event) {
        if (reducedMotion) return;
        var halfW = width * 0.5 || 1;
        var halfH = height * 0.5 || 1;
        targetMouseX = Math.max(-1, Math.min(1, (event.clientX - halfW) / halfW));
        targetMouseY = Math.max(-1, Math.min(1, (event.clientY - halfH) / halfH));
      },
      { passive: true }
    );

    window.addEventListener(
      'scroll',
      function () {
        targetScrollY = window.scrollY || window.pageYOffset || 0;
      },
      { passive: true }
    );

    // Resize com debounce leve para manter 60 FPS e densidade ideal
    var resizeTimer = null;
    window.addEventListener('resize', function () {
      if (resizeTimer) window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(function () {
        var prevW = width;
        var prevH = height;
        setupCanvasSize();
        // Regenera estrelas se a tela mudou de tamanho significativamente
        if (Math.abs(width - prevW) > 60 || Math.abs(height - prevH) > 60) {
          generateStars();
        }
        renderFrame(0);
      }, 140);
    });

    // Pausa o loop quando a aba não está visível
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        stopAnimation();
      } else if (!reducedMotion) {
        startAnimation();
      }
    });

    // Reage a alterações dinâmicas em prefers-reduced-motion
    if (motionQuery) {
      var onMotionChange = function (e) {
        reducedMotion = Boolean(e.matches);
        if (reducedMotion) {
          stopAnimation();
          meteors = [];
          renderFrame(0);
        } else {
          startAnimation();
        }
      };
      if (typeof motionQuery.addEventListener === 'function') {
        motionQuery.addEventListener('change', onMotionChange);
      } else if (typeof motionQuery.addListener === 'function') {
        motionQuery.addListener(onMotionChange);
      }
    }

    buildGlowSprites();
    setupCanvasSize();
    generateStars();
    renderFrame(0);
    startAnimation();

    window.Gravidade.Starfield = {
      resize: function () {
        setupCanvasSize();
        generateStars();
        renderFrame(0);
      }
    };
  }

  // =========================================================================
  // 2. POLIMENTO DE NAVEGAÇÃO (MENU MOBILE, SCROLL HEADER, SEÇÃO ATIVA)
  // =========================================================================
  function initNavigation() {
    var siteNav = document.getElementById('site-nav');
    var navToggle = document.getElementById('nav-toggle');
    var navLinks = document.getElementById('nav-links');

    // --- 2.1 Menu hambúrguer mobile ---
    function closeMobileMenu() {
      if (!navLinks) return;
      navLinks.classList.remove('is-open');
      if (navToggle) {
        navToggle.classList.remove('is-open');
        navToggle.setAttribute('aria-expanded', 'false');
      }
    }

    function toggleMobileMenu() {
      if (!navLinks) return;
      var willOpen = !navLinks.classList.contains('is-open');
      navLinks.classList.toggle('is-open', willOpen);
      if (navToggle) {
        navToggle.classList.toggle('is-open', willOpen);
        navToggle.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
      }
    }

    if (navToggle && navLinks) {
      navToggle.setAttribute('aria-expanded', 'false');
      navToggle.addEventListener('click', function (e) {
        e.stopPropagation();
        toggleMobileMenu();
      });

      // Fecha ao clicar em qualquer link interno
      var anchors = navLinks.querySelectorAll('a[href^="#"]');
      for (var i = 0; i < anchors.length; i++) {
        anchors[i].addEventListener('click', function () {
          closeMobileMenu();
        });
      }

      // Fecha ao pressionar Escape
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && navLinks.classList.contains('is-open')) {
          closeMobileMenu();
        }
      });

      // Fecha ao clicar fora do cabeçalho
      document.addEventListener('click', function (e) {
        if (
          navLinks.classList.contains('is-open') &&
          siteNav &&
          !siteNav.contains(e.target)
        ) {
          closeMobileMenu();
        }
      });
    }

    // --- 2.2 Classe .is-scrolled no cabeçalho ---
    function updateScrolledHeader() {
      if (!siteNav) return;
      var y = window.scrollY || window.pageYOffset || 0;
      siteNav.classList.toggle('is-scrolled', y > 24);
    }

    updateScrolledHeader();
    window.addEventListener('scroll', updateScrolledHeader, { passive: true });

    // --- 2.3 Destaque da seção ativa com IntersectionObserver ---
    var sectionIds = [
      'hero',
      'ciencia',
      'lab-malha',
      'lab-canhao',
      'lab-elevador',
      'quiz'
    ];
    var navAnchorList = navLinks
      ? Array.prototype.slice.call(navLinks.querySelectorAll('a[href^="#"]'))
      : [];

    if (!navAnchorList.length) return;

    var anchorById = {};
    for (var j = 0; j < navAnchorList.length; j++) {
      var href = navAnchorList[j].getAttribute('href') || '';
      var idKey = href.replace(/^#/, '');
      if (idKey) {
        anchorById[idKey] = navAnchorList[j];
      }
    }

    var observedSections = [];
    for (var k = 0; k < sectionIds.length; k++) {
      var sec = document.getElementById(sectionIds[k]);
      if (sec) observedSections.push(sec);
    }

    if (!observedSections.length) return;

    var currentActiveId = '';

    function setActiveSection(sectionId) {
      if (!sectionId || sectionId === currentActiveId) return;
      currentActiveId = sectionId;
      for (var n = 0; n < navAnchorList.length; n++) {
        var link = navAnchorList[n];
        var isMatch = link.getAttribute('href') === '#' + sectionId;
        link.classList.toggle('is-active', isMatch);
        if (isMatch) {
          link.setAttribute('aria-current', 'page');
        } else {
          link.removeAttribute('aria-current');
        }
      }
    }

    // Calcula qual seção está sob a linha de foco (~32% do topo da viewport)
    function resolveActiveSectionByPosition() {
      var scrollTop = window.scrollY || window.pageYOffset || 0;
      var docHeight = Math.max(
        document.body.scrollHeight || 0,
        document.documentElement.scrollHeight || 0
      );
      var viewportH = window.innerHeight || 720;

      // Topo da página -> hero
      if (scrollTop < 80) {
        setActiveSection(observedSections[0].id);
        return;
      }

      // Final da página -> última seção (quiz)
      if (scrollTop + viewportH >= docHeight - 60) {
        setActiveSection(observedSections[observedSections.length - 1].id);
        return;
      }

      var focusLine = viewportH * 0.34;
      var chosen = observedSections[0].id;

      for (var s = 0; s < observedSections.length; s++) {
        var rect = observedSections[s].getBoundingClientRect();
        if (rect.top <= focusLine) {
          chosen = observedSections[s].id;
        }
      }

      setActiveSection(chosen);
    }

    if ('IntersectionObserver' in window) {
      var sectionObserver = new IntersectionObserver(
        function () {
          resolveActiveSectionByPosition();
        },
        {
          rootMargin: '-22% 0px -55% 0px',
          threshold: [0, 0.1, 0.25, 0.5]
        }
      );

      for (var m = 0; m < observedSections.length; m++) {
        sectionObserver.observe(observedSections[m]);
      }
    }

    // Fallback leve no scroll (cobre seções muito altas em telas pequenas)
    var scrollTick = false;
    window.addEventListener(
      'scroll',
      function () {
        if (scrollTick) return;
        scrollTick = true;
        window.requestAnimationFrame(function () {
          resolveActiveSectionByPosition();
          scrollTick = false;
        });
      },
      { passive: true }
    );

    resolveActiveSectionByPosition();
  }

  // =========================================================================
  // 3. REVELAÇÃO SUAVE AO ROLAR (.reveal) COM FALLBACK SEGURO
  // =========================================================================
  function initRevealOnScroll() {
    var elements = Array.prototype.slice.call(document.querySelectorAll('.reveal'));
    if (!elements.length) return;

    var reducedMotion = Boolean(
      window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );

    function markVisible(el) {
      if (!el) return;
      el.classList.add('is-visible');
      el.classList.add('is-revealed');
      el.classList.add('revealed');
    }

    if (reducedMotion || !('IntersectionObserver' in window)) {
      for (var i = 0; i < elements.length; i++) {
        markVisible(elements[i]);
      }
      return;
    }

    var revealObserver = new IntersectionObserver(
      function (entries, observer) {
        for (var e = 0; e < entries.length; e++) {
          if (entries[e].isIntersecting) {
            markVisible(entries[e].target);
            observer.unobserve(entries[e].target);
          }
        }
      },
      {
        rootMargin: '0px 0px -16px 0px',
        threshold: 0.01
      }
    );

    for (var j = 0; j < elements.length; j++) {
      var rect = elements[j].getBoundingClientRect();
      // Já visível ou acima do viewport na carga inicial
      if (rect.top < (window.innerHeight || 720) * 0.98) {
        markVisible(elements[j]);
      } else {
        revealObserver.observe(elements[j]);
      }
    }

    // Fallback de segurança no scroll/resize/hashchange para garantir que nada permaneça oculto
    function revealVisibleFallback() {
      var vh = window.innerHeight || 720;
      for (var k = 0; k < elements.length; k++) {
        var item = elements[k];
        if (item.classList.contains('is-visible')) continue;
        var r = item.getBoundingClientRect();
        if (r.top < vh * 1.02) {
          markVisible(item);
          revealObserver.unobserve(item);
        }
      }
    }

    window.addEventListener('scroll', revealVisibleFallback, { passive: true });
    window.addEventListener('resize', revealVisibleFallback, { passive: true });
    window.addEventListener('hashchange', function () {
      window.setTimeout(revealVisibleFallback, 120);
    });
  }

  // =========================================================================
  // INICIALIZAÇÃO
  // =========================================================================
  function boot() {
    initStarfield();
    initNavigation();
    initRevealOnScroll();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
