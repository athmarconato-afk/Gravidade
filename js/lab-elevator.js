/**
 * Laboratório 3 — Elevador Espacial (Gravidade vs. Altitude)
 *
 * Permite subir continuamente da superfície terrestre (0 km) até a órbita da Lua
 * (384.400 km) em uma escala não linear suave, calculando em tempo real:
 *   g(h) = g₀ · (R / (R + h))²
 * e comparando o peso real em uma torre estática contra o peso aparente (0 N)
 * em queda livre orbital (imponderabilidade).
 */
(function () {
  'use strict';

  window.Gravidade = window.Gravidade || {};

  // =========================================================================
  // 1. CONSTANTES FÍSICAS E MARCOS DE ALTITUDE
  // =========================================================================
  // Fórmula da aceleração gravitacional em função da altitude h acima da superfície:
  //   g(h) = g₀ · (R_Terra / (R_Terra + h))²
  // com g₀ = 9,81 m/s², R_Terra = 6.371 km e massa de referência m = 70 kg.
  //
  // Ponto central contra o mito:
  //   - A 400 km (ISS), R + h = 6.771 km (apenas 6,3% mais longe do centro da Terra!),
  //     logo g(400) = 9,81 · (6371 / 6771)² ≈ 8,69 m/s² (88,5% da gravidade do solo!).
  //   - Mesmo na Lua (384.400 km), a gravidade terrestre nunca chega a zero exato:
  //     g(384.400) ≈ 0,0026 m/s² (0,03%), o suficiente para manter a Lua em órbita!
  // =========================================================================
  var Physics = window.Gravidade.Physics || {};
  var EARTH_RADIUS_KM = Physics.EARTH_RADIUS_KM || 6371;
  var EARTH_G0 = Physics.EARTH_G0 || 9.81;
  var ASTRONAUT_MASS_KG = Physics.ASTRONAUT_MASS_KG || 70;

  var COLORS = {
    voidBg: '#03050C',
    nebulaBg: '#0B1026',
    cyan: '#00E5FF',
    violet: '#8B5CF6',
    amber: '#F59E0B',
    emerald: '#10B981',
    textPrimary: '#F8FAFC',
    textSecondary: '#94A3B8'
  };

  // Os 5 marcos exatos mapeados para posições suaves no slider (0 a 1000)
  var LANDMARKS = [
    {
      id: 'superficie',
      altitude: 0,
      slider: 0,
      shortLabel: '0 km',
      axisLabel: '0',
      name: 'Superfície da Terra (0 km)',
      shaftLabel: 'Superfície',
      color: COLORS.cyan
    },
    {
      id: 'aviao',
      altitude: 10,
      slider: 150,
      shortLabel: '10 km',
      axisLabel: '10 km',
      name: 'Altitude de Avião Comercial (10 km)',
      shaftLabel: 'Avião · 10 km',
      color: '#38BDF8'
    },
    {
      id: 'iss',
      altitude: 400,
      slider: 400,
      shortLabel: '400 km',
      axisLabel: '400 km',
      name: 'Estação Espacial Internacional — ISS (400 km)',
      shaftLabel: 'ISS · 400 km',
      color: COLORS.cyan
    },
    {
      id: 'gps',
      altitude: 20200,
      slider: 740,
      shortLabel: '20.200 km',
      axisLabel: '20k km',
      name: 'Constelação de Satélites GPS (20.200 km)',
      shaftLabel: 'GPS · 20.200 km',
      color: COLORS.violet
    },
    {
      id: 'lua',
      altitude: 384400,
      slider: 1000,
      shortLabel: '384.400 km',
      axisLabel: '384k km',
      name: 'Órbita da Lua (384.400 km)',
      shaftLabel: 'Lua · 384.400 km',
      color: COLORS.amber
    }
  ];

  // =========================================================================
  // 2. MAPEAMENTO NÃO LINEAR SUAVE (SLIDER 0..1000 <-> 0..384.400 km)
  // =========================================================================
  // Interpolação logarítmica por partes contínua e estritamente crescente com
  // inversa analítica exata nos 5 marcos:
  //   0 -> 0 km | 150 -> 10 km | 400 -> 400 km | 740 -> 20.200 km | 1000 -> 384.400 km
  // Isso dá resolução fina perto da Terra e abrange 5 ordens de grandeza até a Lua!
  // =========================================================================
  function sliderToAltitude(sliderVal) {
    var s = Math.max(0, Math.min(1000, sliderVal));

    if (s <= 150) {
      // Trecho 0..10 km: curva exponencial suave h(0)=0, h(150)=10
      var u0 = s / 150;
      return Math.pow(11, u0) - 1;
    }
    if (s <= 400) {
      // Trecho 10..400 km: escala logarítmica pura
      var u1 = (s - 150) / 250;
      return 10 * Math.pow(400 / 10, u1);
    }
    if (s <= 740) {
      // Trecho 400..20.200 km: escala logarítmica pura
      var u2 = (s - 400) / 340;
      return 400 * Math.pow(20200 / 400, u2);
    }
    // Trecho 20.200..384.400 km: escala logarítmica pura até a Lua
    var u3 = (s - 740) / 260;
    return 20200 * Math.pow(384400 / 20200, u3);
  }

  function altitudeToSlider(hKm) {
    var h = Math.max(0, Math.min(384400, hKm));

    if (h <= 10) {
      return 150 * (Math.log(h + 1) / Math.log(11));
    }
    if (h <= 400) {
      return 150 + 250 * (Math.log(h / 10) / Math.log(400 / 10));
    }
    if (h <= 20200) {
      return 400 + 340 * (Math.log(h / 400) / Math.log(20200 / 400));
    }
    return 740 + 260 * (Math.log(h / 20200) / Math.log(384400 / 20200));
  }

  // =========================================================================
  // 3. CÁLCULO GRAVITACIONAL E FORMATAÇÃO PT-BR ADAPTATIVA
  // =========================================================================
  /**
   * Calcula g(h), percentual em relação à superfície e pesos (torre estática vs órbita).
   * Usa window.Gravidade.Physics.gravityAtAltitude quando disponível, com fallback exato.
   */
  function computeGravityData(hKm) {
    var safeH = Math.max(0, hKm);
    if (typeof Physics.gravityAtAltitude === 'function') {
      var res = Physics.gravityAtAltitude(safeH);
      if (res && isFinite(res.g)) {
        return res;
      }
    }
    // Lei do Inverso do Quadrado: g(h) = g₀ · (R / (R + h))²
    var ratio = Math.pow(EARTH_RADIUS_KM / (EARTH_RADIUS_KM + safeH), 2);
    var g = EARTH_G0 * ratio;
    return {
      altitudeKm: safeH,
      ratio: ratio,
      g: g,
      percent: ratio * 100,
      staticWeightN: ASTRONAUT_MASS_KG * g,
      staticWeightKgf: ASTRONAUT_MASS_KG * ratio,
      orbitApparentN: 0,
      orbitApparentKgf: 0
    };
  }

  function formatPtBR(num, decimals) {
    if (typeof Physics.formatPtBR === 'function') {
      return Physics.formatPtBR(num, decimals);
    }
    if (!isFinite(num)) return '—';
    var d = typeof decimals === 'number' ? decimals : 1;
    try {
      return num.toLocaleString('pt-BR', {
        minimumFractionDigits: d,
        maximumFractionDigits: d
      });
    } catch (e) {
      return num.toFixed(d).replace('.', ',');
    }
  }

  // Formata altitude de maneira limpa conforme a escala (ex.: "0 km", "10 km", "400 km", "384.400 km")
  function formatAltitude(hKm) {
    if (hKm < 0.05) return '0 km';
    if (hKm < 10) return formatPtBR(hKm, 1) + ' km';
    return formatPtBR(Math.round(hKm), 0) + ' km';
  }

  // Formata g(h) com casas decimais adaptativas para que valores pequenos (como 0,0026 na Lua)
  // nunca apareçam erroneamente como "0,00" — a gravidade nunca chega a zero absoluto!
  function formatGravity(gVal) {
    if (gVal >= 0.1) return formatPtBR(gVal, 2) + ' m/s²';
    if (gVal >= 0.01) return formatPtBR(gVal, 3) + ' m/s²';
    return formatPtBR(gVal, 4) + ' m/s²';
  }

  function formatPercent(pct) {
    if (pct >= 1) return formatPtBR(pct, 1) + '%';
    if (pct >= 0.01) return formatPtBR(pct, 2) + '%';
    return formatPtBR(pct, 3) + '%';
  }

  function formatWeight(val, unit) {
    if (val >= 1) return formatPtBR(val, 1) + ' ' + unit;
    if (val >= 0.01) return formatPtBR(val, 2) + ' ' + unit;
    return formatPtBR(val, 3) + ' ' + unit;
  }

  function setupHiDPI(canvas) {
    if (typeof Physics.setupHiDPICanvas === 'function') {
      return Physics.setupHiDPICanvas(canvas);
    }
    var rect = canvas.getBoundingClientRect();
    var width = Math.max(1, Math.round(rect.width || canvas.clientWidth || 640));
    var height = Math.max(1, Math.round(rect.height || canvas.clientHeight || 440));
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }
    var ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    return { ctx: ctx, width: width, height: height, dpr: dpr };
  }

  /**
   * Retorna nome descritivo da faixa de altitude atual e nota educativa contextualizada,
   * sempre destacando a diferença entre uma torre estática e a queda livre em órbita.
   */
  function getAltitudeContext(hKm, data) {
    if (hKm < 1) {
      return {
        landmarkName: 'Superfície da Terra (Nível do Mar)',
        note: 'Na superfície (h = 0 km), você está a 6.371 km do centro da Terra e sente 100% da gravidade (9,81 m/s²). Uma pessoa de 70 kg exerce 686,7 N sobre o solo — enquanto um objeto em queda livre orbital imaginária (sem atrito do ar) teria peso aparente de 0,0 N.'
      };
    }
    if (hKm <= 25) {
      return {
        landmarkName: hKm >= 8 && hKm <= 13 ? 'Altitude de Avião Comercial (~10 km)' : 'Baixa Atmosfera (' + formatAltitude(hKm) + ')',
        note: 'A 10 km de altitude, onde voam aviões comerciais, a distância ao centro da Terra aumentou apenas 0,16%! A gravidade ainda é ' + formatPercent(data.percent) + ' da superfície (' + formatGravity(data.g) + ') — praticamente indistinguível do chão.'
      };
    }
    if (hKm < 280) {
      return {
        landmarkName: hKm >= 95 && hKm <= 115 ? 'Linha de Kármán — Fronteira do Espaço (~100 km)' : 'Atmosfera Superior / Espaço Próximo (' + formatAltitude(hKm) + ')',
        note: 'Mesmo acima da Linha de Kármán (100 km), onde começa o espaço sideral, a gravidade terrestre ainda supera 90%! O espaço não tem "gravidade zero": você só flutuaria aqui se estivesse em queda livre ou em velocidade orbital.'
      };
    }
    if (hKm <= 650) {
      return {
        landmarkName: Math.abs(hKm - 400) <= 35 ? 'Estação Espacial Internacional — ISS (400 km)' : 'Órbita Terrestre Baixa — LEO (' + formatAltitude(hKm) + ')',
        note: 'Mito derrubado! A 400 km (altitude da ISS), ainda existe ' + formatPercent(data.percent) + ' da gravidade da Terra (' + formatGravity(data.g) + '). Em uma torre estática aqui, alguém de 70 kg pesaria ' + formatWeight(data.staticWeightKgf, 'kgf') + ' (' + formatWeight(data.staticWeightN, 'N') + '). Os astronautas flutuam (0,0 N) porque caem continuamente em órbita a ~27.600 km/h!'
      };
    }
    if (hKm < 12000) {
      return {
        landmarkName: 'Órbita Terrestre Média — Cinturões de Van Allen (' + formatAltitude(hKm) + ')',
        note: 'Ao dobrar a distância ao centro da Terra (~6.371 km de altitude), a lei do inverso do quadrado reduz a gravidade para exatamente 1/4 (25%). Em uma torre estática você ainda sentiria ' + formatWeight(data.staticWeightN, 'N') + ', enquanto satélites em órbita seguem em imponderabilidade (0,0 N).'
      };
    }
    if (hKm <= 42000) {
      return {
        landmarkName: Math.abs(hKm - 20200) <= 1800
          ? 'Satélites GPS (20.200 km)'
          : (hKm >= 34000 && hKm <= 38000 ? 'Órbita Geoestacionária (~35.786 km)' : 'Órbita Alta — MEO/GEO (' + formatAltitude(hKm) + ')'),
        note: 'Na altitude dos satélites GPS (20.200 km), estamos mais de 4 vezes mais distantes do centro da Terra, reduzindo a gravidade para ' + formatPercent(data.percent) + ' (' + formatGravity(data.g) + '). Ainda assim, essa atração é essencial para curvar a trajetória dos 31 satélites GPS ao redor do planeta!'
      };
    }
    if (hKm < 340000) {
      return {
        landmarkName: 'Espaço Cislunar (' + formatAltitude(hKm) + ')',
        note: 'A centenas de milhares de quilômetros da Terra, a gravidade terrestre fica muito tênue (' + formatGravity(data.g) + ', ou ' + formatPercent(data.percent) + '), mas nunca se anula! A lei 1/(R+h)² se estende até o infinito.'
      };
    }
    return {
      landmarkName: 'Órbita da Lua (384.400 km)',
      note: 'Mesmo a 384.400 km de distância, a gravidade da Terra NÃO é zero: vale ' + formatGravity(data.g) + ' (' + formatPercent(data.percent) + ', ou ' + formatWeight(data.staticWeightN, 'N') + ' em uma torre hipotética). Essa força aparentemente minúscula atua sobre toda a massa lunar e mantém a Lua presa em órbita há bilhões de anos!'
    };
  }

  // =========================================================================
  // 4. INICIALIZAÇÃO DO LABORATÓRIO DO ELEVADOR ESPACIAL
  // =========================================================================
  function initElevatorLab() {
    var canvas = document.getElementById('elevator-canvas');
    if (!canvas) return;

    // Referências exatas do contrato DOM
    var sliderEl = document.getElementById('elevator-slider');
    var altitudeValueEl = document.getElementById('elevator-altitude-value');
    var stopBtns = document.querySelectorAll('.elevator-stop-btn');

    var landmarkNameEl = document.getElementById('elev-landmark-name');
    var gravityValEl = document.getElementById('elev-gravity-val');
    var gravityPctEl = document.getElementById('elev-gravity-pct');
    var gravityBarEl = document.getElementById('elev-gravity-bar');
    var staticWeightNEl = document.getElementById('elev-static-weight-n');
    var staticWeightKgfEl = document.getElementById('elev-static-weight-kgf');
    var orbitWeightNEl = document.getElementById('elev-orbit-weight-n');
    var orbitWeightKgfEl = document.getElementById('elev-orbit-weight-kgf');
    var contextNoteEl = document.getElementById('elev-context-note');

    var prefersReducedMotion = false;
    try {
      prefersReducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (e) {
      prefersReducedMotion = false;
    }

    var viewport = setupHiDPI(canvas);
    var ctx = viewport.ctx;
    if (!ctx) return;

    // Estado da altitude e animação suave ao clicar nos botões de parada
    var initialSlider = sliderEl ? parseFloat(sliderEl.value) : 0;
    if (!isFinite(initialSlider)) initialSlider = 0;

    var currentSlider = Math.max(0, Math.min(1000, initialSlider));
    var targetPointerSlider = currentSlider;
    var isFollowingPointer = false;
    var exactTargetAltitude = null; // Garante precisão exata (ex: 400.000 km) ao concluir animação
    var animTransition = null;      // { startSlider, endSlider, startTime, durationMs, targetAlt }
    var animTime = 0;
    var isDraggingCanvas = false;
    var dragZone = null;            // 'shaft' | 'chart'
    var isVisible = true;
    var rafId = 0;
    var needsRender = true;
    var idlePulseAccum = 0;

    // Cache offscreen dos elementos estáticos (torre, Lua, Terra, grade e curva g(h))
    var staticCacheCanvas = document.createElement('canvas');
    var staticCacheCtx = staticCacheCanvas.getContext('2d');
    var staticCacheW = 0;
    var staticCacheH = 0;
    var staticCacheDpr = 0;

    // Geometria calculada a cada frame para interação de clique/arraste no canvas
    var layoutCache = {
      isStacked: false,
      shaft: { x: 0, y: 0, w: 0, h: 0, topY: 0, bottomY: 0 },
      chart: { x: 0, y: 0, w: 0, h: 0, plotX: 0, plotY: 0, plotW: 1, plotH: 1 }
    };

    // Estrelas de fundo determinísticas para o poço do elevador
    var bgStars = [];
    (function buildStars() {
      var seed = 8821;
      function rand() {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      }
      for (var i = 0; i < 64; i++) {
        bgStars.push({
          nx: rand(),
          ny: rand(),
          r: 0.6 + rand() * 1.3,
          a: 0.25 + rand() * 0.55,
          phase: rand() * Math.PI * 2,
          speed: 0.9 + rand() * 2.0
        });
      }
    })();

    // Pré-amostragem da curva suave g(h) em 120 pontos (recalculada apenas uma vez!)
    var CURVE_SAMPLES = [];
    (function buildCurveSamples() {
      var steps = 120;
      for (var i = 0; i <= steps; i++) {
        var s = (i / steps) * 1000;
        var h = sliderToAltitude(s);
        var d = computeGravityData(h);
        CURVE_SAMPLES.push({
          t: s / 1000,
          ratio: d.ratio,
          g: d.g
        });
      }
    })();

    // =========================================================================
    // 5. ATUALIZAÇÃO DE TELEMETRIA E BOTÕES DE PARADA
    // =========================================================================
    function setText(el, val) {
      if (el) el.textContent = val;
    }

    function getCurrentAltitudeKm() {
      if (exactTargetAltitude !== null && !animTransition) {
        return exactTargetAltitude;
      }
      return sliderToAltitude(currentSlider);
    }

    function syncUI(updateSliderInput) {
      var hKm = getCurrentAltitudeKm();
      var data = computeGravityData(hKm);
      var ctxInfo = getAltitudeContext(hKm, data);

      if (updateSliderInput && sliderEl) {
        var roundedSlider = Math.round(currentSlider);
        if (String(sliderEl.value) !== String(roundedSlider)) {
          sliderEl.value = String(roundedSlider);
        }
      }

      setText(altitudeValueEl, formatAltitude(hKm));
      setText(landmarkNameEl, ctxInfo.landmarkName);
      setText(gravityValEl, formatGravity(data.g));
      setText(gravityPctEl, formatPercent(data.percent));

      if (gravityBarEl) {
        var clampedPct = Math.max(0, Math.min(100, data.percent));
        gravityBarEl.style.width = clampedPct.toFixed(2) + '%';
      }

      setText(staticWeightNEl, formatWeight(data.staticWeightN, 'N'));
      setText(staticWeightKgfEl, formatWeight(data.staticWeightKgf, 'kgf'));
      setText(orbitWeightNEl, formatPtBR(0, 1) + ' N');
      setText(orbitWeightKgfEl, formatPtBR(0, 1) + ' kgf');
      setText(contextNoteEl, ctxInfo.note);

      // Atualiza destaque ativo dos 5 botões de parada
      for (var i = 0; i < stopBtns.length; i++) {
        var btn = stopBtns[i];
        var stopAlt = parseFloat(btn.getAttribute('data-altitude'));
        var stopSlider = isFinite(stopAlt) ? altitudeToSlider(stopAlt) : -999;
        var isActive = Math.abs(currentSlider - stopSlider) < 16;
        btn.classList.toggle('is-active', isActive);
        btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
      }
    }

    function animateToSlider(targetSliderVal, durationMs, exactAlt) {
      var clampedSlider = Math.max(0, Math.min(1000, targetSliderVal));

      if (prefersReducedMotion || Math.abs(clampedSlider - currentSlider) < 0.8) {
        animTransition = null;
        currentSlider = clampedSlider;
        exactTargetAltitude = typeof exactAlt === 'number' ? exactAlt : null;
        syncUI(true);
        needsRender = true;
        return;
      }

      animTransition = {
        startSlider: currentSlider,
        endSlider: clampedSlider,
        startTime: performance.now(),
        durationMs: durationMs || 520,
        targetAlt: typeof exactAlt === 'number' ? exactAlt : null
      };
      needsRender = true;
    }

    function animateToAltitude(targetAltKm) {
      var clampedAlt = Math.max(0, Math.min(384400, targetAltKm));
      var targetSlider = altitudeToSlider(clampedAlt);
      isFollowingPointer = false;
      animateToSlider(targetSlider, 650, clampedAlt);
    }

    // =========================================================================
    // 6. LAYOUT RESPONSIVO E DESENHO DO CANVAS DUPLO
    // =========================================================================
    function computeLayout(w, h) {
      var isStacked = w < 620;
      layoutCache.isStacked = isStacked;

      if (!isStacked) {
        // Desktop: Elevador Espacial à esquerda (39%), Gráfico g(h) à direita (61%)
        var splitX = Math.round(w * 0.39);
        layoutCache.shaft = {
          x: 0,
          y: 0,
          w: splitX,
          h: h,
          topY: 58,
          bottomY: h - 54
        };
        var chartX = splitX + 12;
        var chartW = w - chartX - 10;
        layoutCache.chart = {
          x: chartX,
          y: 0,
          w: chartW,
          h: h,
          plotX: chartX + 48,
          plotY: 58,
          plotW: Math.max(40, chartW - 72),
          plotH: Math.max(40, h - 108)
        };
      } else {
        // Mobile: Elevador compacto em cima (52%), Gráfico g(h) embaixo (48%)
        var splitY = Math.round(h * 0.52);
        layoutCache.shaft = {
          x: 0,
          y: 0,
          w: w,
          h: splitY,
          topY: 48,
          bottomY: splitY - 30
        };
        var cY = splitY + 6;
        var cH = h - cY;
        layoutCache.chart = {
          x: 0,
          y: cY,
          w: w,
          h: cH,
          plotX: 44,
          plotY: cY + 36,
          plotW: Math.max(40, w - 62),
          plotH: Math.max(40, cH - 66)
        };
      }
    }

    // Desenha mini ícones procedurais dos marcos ao lado do cabo do elevador
    function drawLandmarkIcon(id, x, y, color, isNear) {
      ctx.save();
      ctx.translate(x, y);
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.globalAlpha = isNear ? 1 : 0.72;

      if (id === 'aviao') {
        // Mini avião comercial
        ctx.beginPath();
        ctx.moveTo(-7, 0);
        ctx.lineTo(7, 0);
        ctx.moveTo(-1, -6);
        ctx.lineTo(2, 0);
        ctx.lineTo(-1, 6);
        ctx.moveTo(-6, -3);
        ctx.lineTo(-4, 0);
        ctx.lineTo(-6, 3);
        ctx.lineWidth = 1.6;
        ctx.lineCap = 'round';
        ctx.stroke();
      } else if (id === 'iss') {
        // Silhueta estilizada da ISS (treliça central + painéis solares)
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-10, 0);
        ctx.lineTo(10, 0);
        ctx.stroke();
        ctx.fillStyle = isNear ? COLORS.cyan : '#38BDF8';
        ctx.fillRect(-9, -5.5, 3, 11);
        ctx.fillRect(-5, -5.5, 3, 11);
        ctx.fillRect(2, -5.5, 3, 11);
        ctx.fillRect(6, -5.5, 3, 11);
        ctx.fillStyle = '#F8FAFC';
        ctx.fillRect(-1.5, -2.2, 3, 4.4);
      } else if (id === 'gps') {
        // Satélite GPS com antenas e asas solares
        ctx.fillStyle = COLORS.violet;
        ctx.fillRect(-9, -2.5, 5, 5);
        ctx.fillRect(4, -2.5, 5, 5);
        ctx.fillStyle = '#F8FAFC';
        ctx.fillRect(-2.5, -3, 5, 6);
        ctx.strokeStyle = COLORS.amber;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(0, 5, 3, Math.PI * 0.15, Math.PI * 0.85);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawStaticSceneTo(targetCtx, w, h) {
      computeLayout(w, h);
      var sh = layoutCache.shaft;
      var ch = layoutCache.chart;
      var tetherX = sh.x + (layoutCache.isStacked ? sh.w * 0.34 : sh.w * 0.36);

      targetCtx.fillStyle = COLORS.voidBg;
      targetCtx.fillRect(0, 0, w, h);

      // -----------------------------------------------------------------------
      // A. PAINEL ESTÁTICO DA TORRE DO ELEVADOR
      // -----------------------------------------------------------------------
      targetCtx.save();
      targetCtx.beginPath();
      targetCtx.rect(sh.x, sh.y, sh.w, sh.h);
      targetCtx.clip();

      var bgGrad = targetCtx.createLinearGradient(0, sh.y, 0, sh.y + sh.h);
      bgGrad.addColorStop(0, COLORS.voidBg);
      bgGrad.addColorStop(0.55, '#070D22');
      bgGrad.addColorStop(0.84, '#0B244F');
      bgGrad.addColorStop(1, '#103D78');
      targetCtx.fillStyle = bgGrad;
      targetCtx.fillRect(sh.x, sh.y, sh.w, sh.h);

      for (var i = 0; i < bgStars.length; i++) {
        var st = bgStars[i];
        var sx = sh.x + st.nx * sh.w;
        var sy = sh.y + st.ny * (sh.h * 0.78);
        var twinkle = 0.75 + 0.25 * Math.sin(st.phase);
        targetCtx.globalAlpha = st.a * twinkle * (1 - st.ny * 0.65);
        targetCtx.fillStyle = COLORS.textPrimary;
        targetCtx.beginPath();
        targetCtx.arc(sx, sy, st.r, 0, Math.PI * 2);
        targetCtx.fill();
      }
      targetCtx.globalAlpha = 1;

      targetCtx.font = '600 10.5px "Space Grotesk", "Inter", sans-serif';
      targetCtx.fillStyle = 'rgba(148, 163, 184, 0.88)';
      targetCtx.textAlign = 'left';
      targetCtx.textBaseline = 'alphabetic';
      targetCtx.fillText('TORRE DO ELEVADOR ESPACIAL', sh.x + 14, sh.y + (layoutCache.isStacked ? 20 : 24));

      // Lua no topo da torre (384.400 km)
      var moonR = layoutCache.isStacked ? 11 : 15;
      var moonY = sh.topY;
      var moonGlow = targetCtx.createRadialGradient(tetherX, moonY, moonR * 0.5, tetherX, moonY, moonR * 2.0);
      moonGlow.addColorStop(0, 'rgba(248, 250, 252, 0.28)');
      moonGlow.addColorStop(1, 'rgba(248, 250, 252, 0)');
      targetCtx.fillStyle = moonGlow;
      targetCtx.beginPath();
      targetCtx.arc(tetherX, moonY, moonR * 2.0, 0, Math.PI * 2);
      targetCtx.fill();

      var moonGrad = targetCtx.createRadialGradient(
        tetherX - moonR * 0.35, moonY - moonR * 0.35, moonR * 0.1,
        tetherX, moonY, moonR
      );
      moonGrad.addColorStop(0, '#F1F5F9');
      moonGrad.addColorStop(0.65, '#94A3B8');
      moonGrad.addColorStop(1, '#475569');
      targetCtx.fillStyle = moonGrad;
      targetCtx.beginPath();
      targetCtx.arc(tetherX, moonY, moonR, 0, Math.PI * 2);
      targetCtx.fill();

      targetCtx.fillStyle = 'rgba(51, 65, 85, 0.45)';
      targetCtx.beginPath();
      targetCtx.arc(tetherX - moonR * 0.28, moonY - moonR * 0.12, moonR * 0.22, 0, Math.PI * 2);
      targetCtx.arc(tetherX + moonR * 0.26, moonY + moonR * 0.22, moonR * 0.16, 0, Math.PI * 2);
      targetCtx.arc(tetherX + moonR * 0.12, moonY - moonR * 0.35, moonR * 0.11, 0, Math.PI * 2);
      targetCtx.fill();

      // Cabo vertical luminoso do Elevador Espacial
      var cableGrad = targetCtx.createLinearGradient(0, sh.bottomY, 0, sh.topY);
      cableGrad.addColorStop(0, 'rgba(0, 229, 255, 0.95)');
      cableGrad.addColorStop(0.45, 'rgba(139, 92, 246, 0.78)');
      cableGrad.addColorStop(1, 'rgba(245, 158, 11, 0.65)');

      targetCtx.strokeStyle = 'rgba(0, 229, 255, 0.18)';
      targetCtx.lineWidth = 7;
      targetCtx.beginPath();
      targetCtx.moveTo(tetherX, sh.bottomY);
      targetCtx.lineTo(tetherX, sh.topY + moonR);
      targetCtx.stroke();

      targetCtx.strokeStyle = cableGrad;
      targetCtx.lineWidth = 2;
      targetCtx.beginPath();
      targetCtx.moveTo(tetherX, sh.bottomY);
      targetCtx.lineTo(tetherX, sh.topY + moonR);
      targetCtx.stroke();

      // Horizonte curvo brilhante da Terra na base
      var horizonRadius = Math.max(sh.w * 1.45, 240);
      var horizonCenterY = sh.bottomY + horizonRadius;

      var earthAtmo = targetCtx.createRadialGradient(
        tetherX, horizonCenterY, horizonRadius - 2,
        tetherX, horizonCenterY, horizonRadius + 24
      );
      earthAtmo.addColorStop(0, 'rgba(0, 229, 255, 0.55)');
      earthAtmo.addColorStop(0.45, 'rgba(0, 229, 255, 0.16)');
      earthAtmo.addColorStop(1, 'rgba(0, 229, 255, 0)');
      targetCtx.fillStyle = earthAtmo;
      targetCtx.beginPath();
      targetCtx.arc(tetherX, horizonCenterY, horizonRadius + 24, Math.PI * 1.15, Math.PI * 1.85);
      targetCtx.fill();

      var earthFill = targetCtx.createLinearGradient(0, sh.bottomY, 0, sh.y + sh.h + 10);
      earthFill.addColorStop(0, '#1D6EC0');
      earthFill.addColorStop(0.5, '#0C3570');
      earthFill.addColorStop(1, '#061B3E');
      targetCtx.fillStyle = earthFill;
      targetCtx.beginPath();
      targetCtx.arc(tetherX, horizonCenterY, horizonRadius, Math.PI * 1.15, Math.PI * 1.85);
      targetCtx.fill();

      targetCtx.strokeStyle = 'rgba(0, 229, 255, 0.85)';
      targetCtx.lineWidth = 1.8;
      targetCtx.beginPath();
      targetCtx.arc(tetherX, horizonCenterY, horizonRadius, Math.PI * 1.2, Math.PI * 1.8);
      targetCtx.stroke();

      // Estação-base na superfície
      targetCtx.fillStyle = '#0F172A';
      targetCtx.strokeStyle = COLORS.cyan;
      targetCtx.lineWidth = 1.5;
      targetCtx.fillRect(tetherX - 11, sh.bottomY - 4, 22, 7);
      targetCtx.strokeRect(tetherX - 11, sh.bottomY - 4, 22, 7);

      targetCtx.restore();

      // -----------------------------------------------------------------------
      // B. PAINEL ESTÁTICO DO GRÁFICO g(h)
      // -----------------------------------------------------------------------
      var px = ch.plotX;
      var py = ch.plotY;
      var pw = ch.plotW;
      var ph = ch.plotH;

      targetCtx.save();
      targetCtx.strokeStyle = 'rgba(139, 92, 246, 0.25)';
      targetCtx.lineWidth = 1;
      targetCtx.beginPath();
      if (!layoutCache.isStacked) {
        targetCtx.moveTo(sh.w, 12);
        targetCtx.lineTo(sh.w, h - 12);
      } else {
        targetCtx.moveTo(12, sh.h);
        targetCtx.lineTo(w - 12, sh.h);
      }
      targetCtx.stroke();

      targetCtx.font = '600 10.5px "Space Grotesk", "Inter", sans-serif';
      targetCtx.fillStyle = 'rgba(248, 250, 252, 0.9)';
      targetCtx.textAlign = 'left';
      targetCtx.textBaseline = 'alphabetic';
      var chartTitle = pw < 340
        ? 'CURVA g(h) = g₀ · (R / (R + h))²'
        : 'CURVA DO INVERSO DO QUADRADO · g(h) = g₀·(R/(R+h))²';
      targetCtx.fillText(chartTitle, px, py - 16);

      // Grade horizontal (0%, 25%, 50%, 75%, 100%)
      var yTicks = [0, 0.25, 0.5, 0.75, 1.0];
      targetCtx.font = '500 10px "JetBrains Mono", monospace';
      targetCtx.textAlign = 'right';
      targetCtx.textBaseline = 'middle';

      for (var y = 0; y < yTicks.length; y++) {
        var frac = yTicks[y];
        var gy = py + ph - frac * ph;
        targetCtx.strokeStyle = frac === 0
          ? 'rgba(148, 163, 184, 0.35)'
          : 'rgba(148, 163, 184, 0.13)';
        targetCtx.lineWidth = 1;
        targetCtx.beginPath();
        targetCtx.moveTo(px, gy);
        targetCtx.lineTo(px + pw, gy);
        targetCtx.stroke();

        targetCtx.fillStyle = 'rgba(148, 163, 184, 0.78)';
        targetCtx.fillText(Math.round(frac * 100) + '%', px - 8, gy);
      }

      // Área preenchida suave sob a curva g(h)
      var areaGrad = targetCtx.createLinearGradient(px, py, px + pw, py + ph);
      areaGrad.addColorStop(0, 'rgba(0, 229, 255, 0.28)');
      areaGrad.addColorStop(0.52, 'rgba(139, 92, 246, 0.18)');
      areaGrad.addColorStop(1, 'rgba(245, 158, 11, 0.04)');

      targetCtx.fillStyle = areaGrad;
      targetCtx.beginPath();
      targetCtx.moveTo(px, py + ph);
      for (var c = 0; c < CURVE_SAMPLES.length; c++) {
        var pt = CURVE_SAMPLES[c];
        targetCtx.lineTo(px + pt.t * pw, py + ph - pt.ratio * ph);
      }
      targetCtx.lineTo(px + pw, py + ph);
      targetCtx.closePath();
      targetCtx.fill();

      // Curva principal luminosa (halo leve em camada + traço nítido sem shadowBlur)
      var lineGrad = targetCtx.createLinearGradient(px, 0, px + pw, 0);
      lineGrad.addColorStop(0, COLORS.cyan);
      lineGrad.addColorStop(0.55, COLORS.violet);
      lineGrad.addColorStop(1, COLORS.amber);

      targetCtx.lineJoin = 'round';
      targetCtx.lineCap = 'round';
      targetCtx.beginPath();
      for (var k = 0; k < CURVE_SAMPLES.length; k++) {
        var sp = CURVE_SAMPLES[k];
        var cx = px + sp.t * pw;
        var cy = py + ph - sp.ratio * ph;
        if (k === 0) targetCtx.moveTo(cx, cy);
        else targetCtx.lineTo(cx, cy);
      }
      targetCtx.strokeStyle = lineGrad;
      targetCtx.globalAlpha = 0.24;
      targetCtx.lineWidth = 7;
      targetCtx.stroke();

      targetCtx.globalAlpha = 1;
      targetCtx.lineWidth = 3;
      targetCtx.stroke();

      targetCtx.restore();
    }

    function ensureStaticCache(w, h, dpr) {
      if (!staticCacheCtx) {
        drawStaticSceneTo(ctx, w, h);
        return false;
      }

      if (staticCacheW !== w || staticCacheH !== h || staticCacheDpr !== dpr) {
        var pxW = Math.max(1, Math.round(w * dpr));
        var pxH = Math.max(1, Math.round(h * dpr));
        if (staticCacheCanvas.width !== pxW || staticCacheCanvas.height !== pxH) {
          staticCacheCanvas.width = pxW;
          staticCacheCanvas.height = pxH;
        }
        staticCacheCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawStaticSceneTo(staticCacheCtx, w, h);
        staticCacheW = w;
        staticCacheH = h;
        staticCacheDpr = dpr;
      }
      return true;
    }

    function drawShaftPanel(tNorm, hKm, data) {
      var sh = layoutCache.shaft;
      var tetherX = sh.x + (layoutCache.isStacked ? sh.w * 0.34 : sh.w * 0.36);
      var moonR = layoutCache.isStacked ? 11 : 15;

      ctx.save();
      ctx.beginPath();
      ctx.rect(sh.x, sh.y, sh.w, sh.h);
      ctx.clip();

      // Pulsos sutis de telemetria subindo pelo cabo
      if (!prefersReducedMotion) {
        for (var p = 0; p < 3; p++) {
          var phase = (animTime * 0.24 + p / 3) % 1;
          var py = sh.bottomY - phase * (sh.bottomY - (sh.topY + moonR));
          ctx.fillStyle = 'rgba(248, 250, 252, ' + (0.65 * Math.sin(phase * Math.PI)) + ')';
          ctx.beginPath();
          ctx.arc(tetherX, py, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Marcos ao longo da torre (Avião, ISS, GPS, Lua)
      var spanY = sh.bottomY - sh.topY;
      for (var m = 0; m < LANDMARKS.length; m++) {
        var lm = LANDMARKS[m];
        var lmY = sh.bottomY - (lm.slider / 1000) * spanY;
        var isNear = Math.abs(currentSlider - lm.slider) < 24;

        // Traço horizontal e marcador no cabo
        if (lm.id !== 'lua' && lm.id !== 'superficie') {
          ctx.strokeStyle = isNear ? lm.color : 'rgba(148, 163, 184, 0.32)';
          ctx.lineWidth = isNear ? 1.5 : 1;
          ctx.beginPath();
          ctx.moveTo(tetherX + 5, lmY);
          ctx.lineTo(tetherX + 20, lmY);
          ctx.stroke();

          drawLandmarkIcon(lm.id, tetherX + 33, lmY, lm.color, isNear);
        }

        // Rótulo do marco
        ctx.font = (isNear ? '700 ' : '500 ') + '11px "JetBrains Mono", monospace';
        ctx.fillStyle = isNear ? COLORS.textPrimary : 'rgba(148, 163, 184, 0.8)';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        var labelX = (lm.id === 'lua' || lm.id === 'superficie')
          ? tetherX + 24
          : tetherX + 49;
        var labelY = lm.id === 'superficie' ? sh.bottomY + 15 : lmY;
        ctx.fillText(lm.shaftLabel, labelX, labelY);
      }

      // =========================================================================
      // CABINE DO ELEVADOR + SETAS PROPORCIONAIS DE FORÇA GRAVITACIONAL (g)
      // =========================================================================
      var cabinY = sh.bottomY - tNorm * spanY;
      var pulse = prefersReducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(animTime * 4.2);

      // Halo energético da cabine
      var cabGlow = ctx.createRadialGradient(tetherX, cabinY, 3, tetherX, cabinY, 26);
      cabGlow.addColorStop(0, 'rgba(0, 229, 255, 0.45)');
      cabGlow.addColorStop(0.55, 'rgba(139, 92, 246, 0.16)');
      cabGlow.addColorStop(1, 'rgba(0, 229, 255, 0)');
      ctx.fillStyle = cabGlow;
      ctx.beginPath();
      ctx.arc(tetherX, cabinY, 26, 0, Math.PI * 2);
      ctx.fill();

      // Desenha setas gravitacionais apontando para a Terra à esquerda da cabine
      // Comprimento e intensidade escalam diretamente com g(h) / g₀!
      var arrowX = tetherX - 28;
      var maxArrowLen = layoutCache.isStacked ? 46 : 62;
      // Mantém uma micro-seta visível mesmo na Lua (min 9px) para reforçar que g > 0 sempre!
      var arrowLen = 9 + (maxArrowLen - 9) * Math.pow(data.ratio, 0.45);
      var arrowAlpha = 0.42 + 0.58 * Math.pow(data.ratio, 0.3);
      var arrowColor = data.percent > 50 ? COLORS.amber : (data.percent > 3 ? COLORS.violet : COLORS.cyan);

      // Posiciona a seta centrada perto da cabine sem sair dos limites verticais do painel
      var arrowStartY = Math.max(sh.topY + 4, Math.min(sh.bottomY - arrowLen - 6, cabinY - arrowLen * 0.35));
      var arrowEndY = arrowStartY + arrowLen;

      ctx.save();
      ctx.strokeStyle = arrowColor;
      ctx.fillStyle = arrowColor;
      ctx.lineCap = 'round';

      // Haste externa suave + núcleo nítido (sem shadowBlur)
      ctx.globalAlpha = arrowAlpha * 0.25;
      ctx.lineWidth = 5 + 2.5 * data.ratio;
      ctx.beginPath();
      ctx.moveTo(arrowX, arrowStartY);
      ctx.lineTo(arrowX, arrowEndY - 5);
      ctx.stroke();

      ctx.globalAlpha = arrowAlpha;
      ctx.lineWidth = 1.8 + 2.0 * data.ratio;
      ctx.beginPath();
      ctx.moveTo(arrowX, arrowStartY);
      ctx.lineTo(arrowX, arrowEndY - 5);
      ctx.stroke();

      // Ponta apontando para baixo (centro da Terra)
      var headW = 4 + 2.5 * data.ratio;
      ctx.beginPath();
      ctx.moveTo(arrowX, arrowEndY);
      ctx.lineTo(arrowX - headW, arrowEndY - 7);
      ctx.lineTo(arrowX + headW, arrowEndY - 7);
      ctx.closePath();
      ctx.fill();

      // Rótulo "g" ao lado da seta
      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('g', arrowX - 12, (arrowStartY + arrowEndY) * 0.5);
      ctx.restore();

      // Corpo da Cabine Espacial
      ctx.save();
      ctx.translate(tetherX, cabinY);
      ctx.fillStyle = '#0F172A';
      ctx.strokeStyle = COLORS.cyan;
      ctx.lineWidth = 1.8;

      // Cápsula hexagonal/arredondada
      ctx.beginPath();
      if (ctx.roundRect) {
        ctx.roundRect(-13, -9, 26, 18, 6);
      } else {
        ctx.rect(-13, -9, 26, 18);
      }
      ctx.fill();
      ctx.stroke();

      // Janela panorâmica luminosa da cabine
      var winGrad = ctx.createLinearGradient(-7, -4, 7, 4);
      winGrad.addColorStop(0, '#E0F2FE');
      winGrad.addColorStop(0.5, COLORS.cyan);
      winGrad.addColorStop(1, '#38BDF8');
      ctx.fillStyle = winGrad;
      ctx.beginPath();
      if (ctx.roundRect) {
        ctx.roundRect(-7.5, -4, 15, 8, 3);
      } else {
        ctx.rect(-7.5, -4, 15, 8);
      }
      ctx.fill();

      // Travas energéticas no cabo (topo e base da cabine)
      ctx.fillStyle = COLORS.amber;
      ctx.globalAlpha = 0.75 + 0.25 * pulse;
      ctx.fillRect(-3, -11.5, 6, 2.5);
      ctx.fillRect(-3, 9, 6, 2.5);
      ctx.restore();

      ctx.restore(); // Fim do clip do painel do elevador
    }

    function drawGravityCurvePanel(tNorm, hKm, data) {
      var ch = layoutCache.chart;
      var px = ch.plotX;
      var py = ch.plotY;
      var pw = ch.plotW;
      var ph = ch.plotH;

      ctx.save();
      // Linhas verticais e rótulos dos 5 marcos no eixo X (escala logarítmica de altitude)
      ctx.font = '500 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      for (var m = 0; m < LANDMARKS.length; m++) {
        var lm = LANDMARKS[m];
        var gx = px + (lm.slider / 1000) * pw;
        var isNear = Math.abs(currentSlider - lm.slider) < 24;

        ctx.strokeStyle = isNear ? 'rgba(0, 229, 255, 0.35)' : 'rgba(148, 163, 184, 0.12)';
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 4]);
        ctx.beginPath();
        ctx.moveTo(gx, py);
        ctx.lineTo(gx, py + ph);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = isNear ? COLORS.cyan : 'rgba(148, 163, 184, 0.75)';
        ctx.fillText(lm.axisLabel, gx, py + ph + 8);
      }

      // Pontos dos 5 marcos sobre a curva (com destaque especial na ISS ~88,5%!)
      for (var lmIdx = 0; lmIdx < LANDMARKS.length; lmIdx++) {
        var mark = LANDMARKS[lmIdx];
        var markData = computeGravityData(mark.altitude);
        var mx = px + (mark.slider / 1000) * pw;
        var my = py + ph - markData.ratio * ph;

        ctx.fillStyle = '#0B1026';
        ctx.strokeStyle = mark.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(mx, my, mark.id === 'iss' ? 5 : 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Chamada limpa na ISS (oculta quando o farol está próximo para evitar sobreposição com o tooltip)
        if (mark.id === 'iss' && pw > 200 && Math.abs(currentSlider - 400) > 85) {
          ctx.font = '600 10px "JetBrains Mono", monospace';
          ctx.fillStyle = 'rgba(0, 229, 255, 0.92)';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'bottom';
          ctx.fillText('ISS · 88,5%', mx + 8, Math.max(py + 14, my - 4));
        }
      }

      // =========================================================================
      // FAROL INTERATIVO NO PONTO ATUAL (tNorm, g(h))
      // =========================================================================
      var curX = px + tNorm * pw;
      var curY = py + ph - data.ratio * ph;

      // Linhas-guia tracejadas até os eixos X e Y
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.55)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(curX, py + ph);
      ctx.lineTo(curX, curY);
      ctx.lineTo(px, curY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Anel pulsante ao redor do farol
      var beaconPulse = prefersReducedMotion ? 0.5 : (animTime * 1.4) % 1;
      ctx.strokeStyle = 'rgba(0, 229, 255, ' + (0.75 * (1 - beaconPulse)) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(curX, curY, 6 + beaconPulse * 14, 0, Math.PI * 2);
      ctx.stroke();

      // Halo suave + núcleo luminoso do farol (sem shadowBlur custoso)
      ctx.fillStyle = 'rgba(245, 158, 11, 0.30)';
      ctx.beginPath();
      ctx.arc(curX, curY, 10.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = COLORS.amber;
      ctx.beginPath();
      ctx.arc(curX, curY, 5.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(curX, curY, 2.3, 0, Math.PI * 2);
      ctx.fill();

      // Etiqueta flutuante com valor live de g(h) e %, sempre contida dentro do gráfico
      var badgeText = formatGravity(data.g) + ' (' + formatPercent(data.percent) + ')';
      ctx.font = '700 11px "JetBrains Mono", monospace';
      var bw = ctx.measureText(badgeText).width + 16;
      var bh = 24;
      var bx = curX + 12;
      var by = curY - bh - 10;

      if (bx + bw > px + pw) {
        bx = curX - bw - 12;
      }
      bx = Math.max(px + 4, Math.min(px + pw - bw - 4, bx));
      if (by < py + 4) {
        by = Math.min(py + ph - bh - 6, curY + 14);
      }

      ctx.fillStyle = 'rgba(11, 16, 38, 0.9)';
      ctx.strokeStyle = 'rgba(0, 229, 255, 0.55)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      if (ctx.roundRect) {
        ctx.roundRect(bx, by, bw, bh, 6);
      } else {
        ctx.rect(bx, by, bw, bh);
      }
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = COLORS.textPrimary;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(badgeText, bx + bw * 0.5, by + bh * 0.5 + 0.5);

      ctx.restore();
    }

    function render() {
      var w = viewport.width;
      var h = viewport.height;
      computeLayout(w, h);

      if (ensureStaticCache(w, h, viewport.dpr)) {
        ctx.drawImage(staticCacheCanvas, 0, 0, w, h);
      }

      var tNorm = currentSlider / 1000;
      var hKm = getCurrentAltitudeKm();
      var data = computeGravityData(hKm);

      drawShaftPanel(tNorm, hKm, data);
      drawGravityCurvePanel(tNorm, hKm, data);
    }

    // =========================================================================
    // 7. INTERAÇÕES: SLIDER, BOTÕES DE PARADA E ARRASTE DIRETO NO CANVAS
    // =========================================================================
    if (sliderEl) {
      sliderEl.addEventListener('input', function () {
        var val = parseFloat(sliderEl.value);
        if (!isFinite(val)) return;
        animTransition = null;
        isFollowingPointer = false;
        exactTargetAltitude = null;
        currentSlider = Math.max(0, Math.min(1000, val));

        // Encaixe suave (snap) nos marcos exatos se o slider estiver exatamente em cima
        for (var i = 0; i < LANDMARKS.length; i++) {
          if (Math.abs(currentSlider - LANDMARKS[i].slider) === 0) {
            exactTargetAltitude = LANDMARKS[i].altitude;
            break;
          }
        }
        syncUI(false);
        needsRender = true;
      });
    }

    for (var s = 0; s < stopBtns.length; s++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          var targetAlt = parseFloat(btn.getAttribute('data-altitude'));
          if (!isFinite(targetAlt)) return;
          animateToAltitude(targetAlt);
          needsRender = true;
        });
      })(stopBtns[s]);
    }

    // Permite clicar/arrastar diretamente no poço do elevador ou no gráfico g(h)!
    function updateSliderFromPointer(clientX, clientY, lockZone) {
      var rect = canvas.getBoundingClientRect();
      var x = clientX - rect.left;
      var y = clientY - rect.top;

      var zone = lockZone;
      if (!zone) {
        var sh = layoutCache.shaft;
        if (x >= sh.x && x <= sh.x + sh.w && y >= sh.y && y <= sh.y + sh.h) {
          zone = 'shaft';
        } else {
          zone = 'chart';
        }
      }

      var t;
      if (zone === 'shaft') {
        var spanY = Math.max(1, layoutCache.shaft.bottomY - layoutCache.shaft.topY);
        t = (layoutCache.shaft.bottomY - y) / spanY;
      } else {
        t = (x - layoutCache.chart.plotX) / Math.max(1, layoutCache.chart.plotW);
      }

      t = Math.max(0, Math.min(1, t));
      animTransition = null;
      exactTargetAltitude = null;
      targetPointerSlider = t * 1000;
      isFollowingPointer = true;
      needsRender = true;
      return zone;
    }

    canvas.style.cursor = 'pointer';
    canvas.style.touchAction = 'none';

    canvas.addEventListener('pointerdown', function (ev) {
      isDraggingCanvas = true;
      dragZone = updateSliderFromPointer(ev.clientX, ev.clientY, null);
      if (canvas.setPointerCapture) {
        try { canvas.setPointerCapture(ev.pointerId); } catch (e) { /* noop */ }
      }
    });

    canvas.addEventListener('pointermove', function (ev) {
      if (!isDraggingCanvas) return;
      updateSliderFromPointer(ev.clientX, ev.clientY, dragZone);
    });

    function endCanvasDrag() {
      isDraggingCanvas = false;
      dragZone = null;
    }

    canvas.addEventListener('pointerup', endCanvasDrag);
    canvas.addEventListener('pointercancel', endCanvasDrag);

    var resizeRaf = 0;
    function handleResize() {
      if (resizeRaf) return;
      resizeRaf = window.requestAnimationFrame(function () {
        resizeRaf = 0;
        var prevW = viewport.width;
        var prevH = viewport.height;
        var prevDpr = viewport.dpr;
        var nextVp = setupHiDPI(canvas);
        if (nextVp && nextVp.ctx) {
          viewport = nextVp;
          ctx = nextVp.ctx;
          if (nextVp.width !== prevW || nextVp.height !== prevH || nextVp.dpr !== prevDpr) {
            staticCacheW = 0;
            needsRender = true;
            if (!rafId && isVisible) {
              render();
            }
          }
        }
      });
    }

    window.addEventListener('resize', handleResize);
    if (typeof ResizeObserver === 'function') {
      var ro = new ResizeObserver(handleResize);
      ro.observe(canvas.parentElement || canvas);
    }

    // =========================================================================
    // 8. LOOP DE ANIMAÇÃO 60 FPS (COM PAUSA FORA DA TELA E THROTTLE OCIOSO)
    // =========================================================================
    var lastFrameTime = 0;

    function frame(now) {
      if (!isVisible || document.hidden) {
        rafId = 0;
        return;
      }

      if (!lastFrameTime) lastFrameTime = now;
      var dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
      lastFrameTime = now;
      animTime += dt;

      var isAnimating = Boolean(animTransition) || isFollowingPointer || isDraggingCanvas;

      // Atualiza transição suave ao clicar nos botões de parada
      if (animTransition) {
        var elapsed = now - animTransition.startTime;
        var p = Math.min(1, elapsed / animTransition.durationMs);
        // Curva cubic ease-out
        var eased = 1 - Math.pow(1 - p, 3);
        currentSlider = animTransition.startSlider +
          (animTransition.endSlider - animTransition.startSlider) * eased;

        if (p >= 1) {
          currentSlider = animTransition.endSlider;
          exactTargetAltitude = animTransition.targetAlt;
          animTransition = null;
        }
        syncUI(true);
        needsRender = true;
      } else if (isFollowingPointer) {
        // Deslizamento exponencial contínuo a 60 FPS (sem engasgos ao clicar ou arrastar)
        var diff = targetPointerSlider - currentSlider;
        if (prefersReducedMotion || Math.abs(diff) < 0.15) {
          currentSlider = targetPointerSlider;
          isFollowingPointer = false;
        } else {
          var followAlpha = 1 - Math.exp(-dt * 14);
          currentSlider += diff * followAlpha;
        }
        syncUI(true);
        needsRender = true;
      }

      if (isAnimating || needsRender) {
        idlePulseAccum = 0;
        render();
        needsRender = false;
      } else if (!prefersReducedMotion) {
        // Quando parado, reduz o pulso sutil do farol/cabine para ~24 FPS
        idlePulseAccum += dt;
        if (idlePulseAccum >= 0.042) {
          idlePulseAccum = 0;
          render();
        }
      }

      rafId = window.requestAnimationFrame(frame);
    }

    function startLoop() {
      if (rafId || !isVisible || document.hidden) return;
      lastFrameTime = 0;
      rafId = window.requestAnimationFrame(frame);
    }

    function stopLoop() {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    }

    if (typeof IntersectionObserver === 'function') {
      var visObserver = new IntersectionObserver(
        function (entries) {
          for (var i = 0; i < entries.length; i++) {
            isVisible = entries[i].isIntersecting;
            if (isVisible && !document.hidden) {
              needsRender = true;
              startLoop();
            } else {
              stopLoop();
            }
          }
        },
        { rootMargin: '150px 0px' }
      );
      visObserver.observe(canvas);
    }

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        stopLoop();
      } else if (isVisible) {
        needsRender = true;
        startLoop();
      }
    });

    // Estado inicial sincronizado com o slider (0 km por padrão)
    exactTargetAltitude = currentSlider === 0 ? 0 : null;
    syncUI(true);
    render();
    startLoop();

    // Expõe utilitários de inspeção e controle
    window.Gravidade.LabElevator = {
      goToAltitude: animateToAltitude,
      sliderToAltitude: sliderToAltitude,
      altitudeToSlider: altitudeToSlider,
      computeGravityData: computeGravityData
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initElevatorLab);
  } else {
    initElevatorLab();
  }
})();
