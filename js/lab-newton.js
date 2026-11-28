/**
 * Laboratório 2 — Simulador do Canhão de Newton (Como Funciona uma Órbita)
 *
 * Implementa o clássico experimento mental de Isaac Newton (Principia, 1687):
 * um canhão instalado no topo de uma montanha altíssima dispara projéteis
 * horizontalmente acima da atmosfera terrestre. Dependendo da velocidade
 * horizontal inicial, o projétil cai de volta na Terra (queda suborbital),
 * entra em órbita circular, descreve uma órbita elíptica ou escapa da
 * gravidade terrestre.
 */
(function () {
  'use strict';

  window.Gravidade = window.Gravidade || {};

  // =========================================================================
  // 1. CONSTANTES E CALIBRAÇÃO FÍSICA ORBITAL (TERRA REAL + MONTANHA DE NEWTON)
  // =========================================================================
  // Usamos o parâmetro gravitacional real da Terra:
  //   μ = G · M_Terra = 3,986004418 × 10^14 m³/s² = 398.600,4418 km³/s²
  // e o raio médio terrestre real R_Terra = 6.371 km.
  //
  // Calibração do ponto de lançamento (Montanha de Newton idealizada):
  //   - Na distância radial r0 = 6.412 km do centro da Terra:
  //       * Velocidade circular exata: v_circ = sqrt(μ / r0) = 7,884 km/s (≈ 7,9 km/s)
  //       * Velocidade de escape exata: v_esc = sqrt(2·μ / r0) = 11,150 km/s (≈ 11,2 km/s)
  //   - A superfície visual e de colisão do planeta é calibrada em R_colisão = 6.100 km
  //     (montanha de Newton com altura idealizada de 312 km acima do globo desenhado).
  //   - Essa calibração garante precisão Kepleriana 100% real (leis de Newton e
  //     Kepler sem aproximações) e alinhamento perfeito com os presets didáticos:
  //       * 4,0 km/s  -> queda suborbital dramática com impacto na superfície;
  //       * 7,7 km/s  -> perigeu em 5.845 km (< 6.100 km), ainda colide com a Terra;
  //       * 7,8 km/s  -> perigeu em 6.144 km (> 6.100 km), já completa órbita limpa;
  //       * 7,9 km/s  -> órbita praticamente circular perfeita (excentricidade 0,004,
  //                      altitude entre ~312 km e ~365 km, faixa real da ISS!);
  //       * 9,5 km/s  -> órbita elíptica fechada marcante (apogeu a ~10.958 km);
  //       * 11,2 km/s -> energia mecânica positiva (E > 0): trajetória hiperbólica de escape!
  // =========================================================================
  var Physics = window.Gravidade.Physics || {};

  var EARTH_RADIUS_REAL_KM = Physics.EARTH_RADIUS_KM || 6371;
  var MU_KM3_S2 = Physics.EARTH_MU_KM3
    || (Physics.EARTH_MU ? Physics.EARTH_MU / 1e9 : 398600.4418);

  var R_LAUNCH_KM = 6412;         // Distância radial inicial do canhão até o centro da Terra (km)
  var R_COLLISION_KM = 6100;      // Raio de colisão / superfície desenhada da Terra (km)
  var LAUNCH_ALTITUDE_KM = R_LAUNCH_KM - R_COLLISION_KM; // 312 km (faixa da Órbita Terrestre Baixa)
  var V_CIRCULAR_KMS = Math.sqrt(MU_KM3_S2 / R_LAUNCH_KM);     // ≈ 7,884 km/s
  var V_ESCAPE_KMS = Math.sqrt((2 * MU_KM3_S2) / R_LAUNCH_KM); // ≈ 11,150 km/s

  // Fator de aceleração temporal:
  // Uma órbita circular real leva ~5.140 s (~85,7 min). Com TIME_SCALE = 820,
  // uma volta completa dura ~6,3 segundos em tela — fluido e didático.
  var TIME_SCALE = 820;
  var RK4_SUBSTEPS = 8;           // 8 subpassos RK4 por frame garantem conservação de energia sem deriva
  var MAX_FRAME_DT = 0.033;       // Limite de dt (~30 FPS) evita saltos ao alternar abas
  var MAX_HISTORY_TRAILS = 4;     // Mantém até 4 rastros anteriores suavemente desbotados
  var MAX_TRAIL_POINTS = 720;     // Comprimento máximo do rastro luminoso ativo
  var ESCAPE_LIMIT_KM = 95000;    // Distância limite após escape completo

  // Paleta cósmica do projeto
  var COLORS = {
    voidBg: '#03050C',
    nebulaBg: '#0B1026',
    cyan: '#00E5FF',
    violet: '#8B5CF6',
    amber: '#F59E0B',
    coral: '#F97316',
    emerald: '#10B981',
    textPrimary: '#F8FAFC',
    textSecondary: '#94A3B8'
  };

  // =========================================================================
  // 2. UTILITÁRIOS SEGUROS (FALLBACKS CASO js/physics.js NÃO SEJA CARREGADO)
  // =========================================================================

  /**
   * Integrador Runge-Kutta de 4ª ordem (RK4).
   * Usa window.Gravidade.Physics.rk4Step quando disponível, com fallback idêntico.
   */
  function rk4Step(state, dt, derivFn) {
    if (typeof Physics.rk4Step === 'function') {
      return Physics.rk4Step(state, dt, derivFn);
    }
    var n = state.length;
    var k1 = derivFn(state);
    var s2 = new Array(n);
    var i;
    for (i = 0; i < n; i++) s2[i] = state[i] + 0.5 * dt * k1[i];
    var k2 = derivFn(s2);
    var s3 = new Array(n);
    for (i = 0; i < n; i++) s3[i] = state[i] + 0.5 * dt * k2[i];
    var k3 = derivFn(s3);
    var s4 = new Array(n);
    for (i = 0; i < n; i++) s4[i] = state[i] + dt * k3[i];
    var k4 = derivFn(s4);
    var next = new Array(n);
    for (i = 0; i < n; i++) {
      next[i] = state[i] + (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
    }
    return next;
  }

  /**
   * Formatação numérica em Português do Brasil (vírgula decimal, ponto de milhar).
   */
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

  /**
   * Configura canvas HiDPI (Retina / 4K) com DPR limitado a 2 para manter 60 FPS estáveis.
   */
  function setupHiDPI(canvas) {
    if (typeof Physics.setupHiDPICanvas === 'function') {
      return Physics.setupHiDPICanvas(canvas);
    }
    var rect = canvas.getBoundingClientRect();
    var width = Math.max(1, Math.round(rect.width || canvas.clientWidth || 640));
    var height = Math.max(1, Math.round(rect.height || canvas.clientHeight || 480));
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

  // =========================================================================
  // 3. EQUAÇÕES DIFERENCIAIS DA GRAVITAÇÃO UNIVERSAL DE NEWTON
  // =========================================================================
  /**
   * Calcula as derivadas do vetor de estado [x, y, vx, vy] em km e km/s.
   *
   * Lei da Gravitação Universal em coordenadas cartesianas 2D com a Terra na origem:
   *   a_x = -μ · x / r³
   *   a_y = -μ · y / r³
   * onde r = sqrt(x² + y²) é a distância ao centro da Terra.
   *
   * Nota: no sistema de coordenadas do canvas, o eixo +y aponta para baixo;
   * assim, o topo da Montanha de Newton (12 horas) fica em (0, -R_LAUNCH_KM)
   * e o disparo horizontal para a direita tem velocidade inicial (+v0, 0).
   */
  function orbitalDerivatives(state) {
    var x = state[0];
    var y = state[1];
    var vx = state[2];
    var vy = state[3];
    var r2 = x * x + y * y;
    var r = Math.sqrt(r2);
    // Proteção numérica contra singularidade no centro da Terra
    if (r < 1) {
      return [vx, vy, 0, 0];
    }
    var invR3 = -MU_KM3_S2 / (r2 * r);
    return [vx, vy, x * invR3, y * invR3];
  }

  /**
   * Classifica o regime orbital a partir da velocidade inicial horizontal v0 (km/s)
   * e retorna textos didáticos completos em Português do Brasil.
   */
  function classifyRegime(v0) {
    if (v0 < 7.8) {
      return {
        id: 'suborbital',
        badge: 'Queda Suborbital',
        color: COLORS.coral,
        trailColor: 'rgba(249, 115, 22, 0.95)',
        feedback: v0 === 0
          ? 'Sem velocidade horizontal (0 km/s), a gravidade puxa o projétil em linha reta para o centro da Terra: queda livre vertical pura até o impacto.'
          : 'Com ' + formatPtBR(v0, 1) + ' km/s, a gravidade puxa o projétil para baixo mais rápido do que a superfície da Terra se curva. Ele descreve um arco balístico e cai de volta ao planeta.'
      };
    }
    if (v0 <= 8.1) {
      return {
        id: 'circular',
        badge: 'Órbita Circular (tipo ISS)',
        color: COLORS.cyan,
        trailColor: 'rgba(0, 229, 255, 0.95)',
        feedback: 'Eis o segredo da imponderabilidade! A ' + formatPtBR(v0, 1) + ' km/s, o projétil cai continuamente sob a gravidade da Terra, mas na mesma taxa em que a superfície curva abaixo dele — errando o chão para sempre!'
      };
    }
    if (v0 < 11.15) {
      return {
        id: 'elliptical',
        badge: 'Órbita Elíptica',
        color: COLORS.violet,
        trailColor: 'rgba(139, 92, 246, 0.95)',
        feedback: 'O excesso de velocidade horizontal (' + formatPtBR(v0, 1) + ' km/s) estica a trajetória em uma elipse fechada. Observe a 2ª Lei de Kepler: a sonda desacelera no apogeu (gravidade mais fraca) e volta a acelerar no perigeu!'
      };
    }
    return {
      id: 'escape',
      badge: 'Velocidade de Escape',
      color: COLORS.amber,
      trailColor: 'rgba(245, 158, 11, 0.95)',
      feedback: 'A ' + formatPtBR(v0, 1) + ' km/s, a energia cinética supera o poço gravitacional terrestre (v ≥ 11,2 km/s). A gravidade ainda atua e curva levemente a rota, mas não consegue mais trazer a sonda de volta!'
    };
  }

  /**
   * Calcula analiticamente os parâmetros teóricos da cônica para calibrar o zoom
   * suave da câmera antes mesmo da sonda atingir o apogeu.
   */
  function computeCameraTarget(v0) {
    // Energia orbital específica: ε = v0² / 2 - μ / r0
    var vc2 = MU_KM3_S2 / R_LAUNCH_KM;
    var ratio = (v0 * v0) / vc2; // (v0 / v_circ)²

    // Queda suborbital ou órbita circular: Terra ampla e centralizada
    if (v0 <= 8.1) {
      return {
        viewRadiusKm: 10200,
        offsetYKm: 0
      };
    }

    // Órbita elíptica fechada: calcula o apogeu real r_apogeu = r0 · ratio / (2 - ratio)
    if (ratio < 1.98 && v0 < 11.15) {
      var rApogee = R_LAUNCH_KM * (ratio / (2 - ratio));
      // Limita o zoom máximo para órbitas quase parabólicas (~10,9–11,1 km/s)
      var clampedApogee = Math.min(rApogee, 42000);
      // Lançamento em y = -R_LAUNCH_KM, apogeu em y = +clampedApogee
      var yCenter = (clampedApogee - R_LAUNCH_KM) * 0.5;
      var halfSpan = (clampedApogee + R_LAUNCH_KM) * 0.5;
      return {
        viewRadiusKm: Math.max(10600, halfSpan * 1.24),
        offsetYKm: yCenter
      };
    }

    // Velocidade de escape ou órbita hiper-alongada: visão panorâmica ampla
    return {
      viewRadiusKm: 22000,
      offsetYKm: 3200
    };
  }

  // =========================================================================
  // 4. INICIALIZAÇÃO DO LABORATÓRIO
  // =========================================================================
  function initNewtonLab() {
    var canvas = document.getElementById('newton-canvas');
    if (!canvas) return;

    // Referências do contrato DOM
    var sliderEl = document.getElementById('newton-velocity-slider');
    var velocityValueEl = document.getElementById('newton-velocity-value');
    var presetBtns = document.querySelectorAll('.newton-preset-btn');
    var fireBtn = document.getElementById('newton-fire-btn');
    var vectorsToggle = document.getElementById('newton-vectors-toggle');
    var pauseBtn = document.getElementById('newton-pause-btn');
    var clearBtn = document.getElementById('newton-clear-btn');

    var statusBadgeEl = document.getElementById('newton-status-badge');
    var feedbackTextEl = document.getElementById('newton-feedback-text');
    var speedLiveEl = document.getElementById('newton-speed-live');
    var altitudeLiveEl = document.getElementById('newton-altitude-live');
    var orbitCountEl = document.getElementById('newton-orbit-count');

    var prefersReducedMotion = false;
    try {
      prefersReducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (e) {
      prefersReducedMotion = false;
    }

    // Estado da simulação
    var viewport = setupHiDPI(canvas);
    var ctx = viewport.ctx;
    if (!ctx) return;

    var selectedVelocity = sliderEl ? parseFloat(sliderEl.value) : 7.9;
    if (!isFinite(selectedVelocity)) selectedVelocity = 7.9;

    var showVectors = vectorsToggle ? Boolean(vectorsToggle.checked) : true;
    var isPaused = false;
    var animTime = 0;
    var isVisible = true;
    var rafId = 0;
    var needsRender = true;

    // Cache offscreen para fundo, anéis de referência e Terra (evita redesenhar 60×/s quando câmera estabiliza)
    var staticCacheCanvas = document.createElement('canvas');
    var staticCacheCtx = staticCacheCanvas.getContext('2d');
    var staticCacheKey = '';

    // Câmera suave (em km)
    var camViewRadiusKm = 10200;
    var targetViewRadiusKm = 10200;
    var camOffsetYKm = 0;
    var targetOffsetYKm = 0;

    // Projétil ativo, histórico de rastros e efeitos visuais
    var activeShot = null;
    var historyTrails = [];
    var particles = [];
    var pulseRings = [];
    var muzzleFlash = 0;

    // Cache de strings para evitar reescritas desnecessárias no DOM a 60 FPS
    var lastTelemetry = {
      speed: '',
      altitude: '',
      orbits: ''
    };

    // Estrelas de fundo determinísticas (sem cintilação brusca ao redimensionar)
    var bgStars = [];
    (function buildStars() {
      var seed = 4219;
      function rand() {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      }
      for (var i = 0; i < 85; i++) {
        bgStars.push({
          nx: rand(),
          ny: rand(),
          size: 0.6 + rand() * 1.4,
          alpha: 0.25 + rand() * 0.55,
          phase: rand() * Math.PI * 2,
          speed: 0.8 + rand() * 2.2,
          tint: i % 9 === 0 ? COLORS.cyan : (i % 13 === 0 ? COLORS.violet : COLORS.textPrimary)
        });
      }
    })();

    // Polígonos procedurais simplificados de continentes (coordenadas normalizadas dentro do disco da Terra)
    var CONTINENTS = [
      // Américas (lado esquerdo/superior)
      [
        [-0.58, -0.42], [-0.42, -0.56], [-0.24, -0.44], [-0.28, -0.22],
        [-0.38, -0.08], [-0.22, 0.08], [-0.14, 0.28], [-0.26, 0.56],
        [-0.42, 0.44], [-0.46, 0.16], [-0.56, -0.05], [-0.66, -0.26]
      ],
      // Europa / África (centro-direita)
      [
        [0.05, -0.52], [0.28, -0.56], [0.46, -0.36], [0.36, -0.18],
        [0.44, 0.04], [0.34, 0.38], [0.16, 0.48], [0.06, 0.22],
        [0.02, -0.04], [0.14, -0.20], [0.02, -0.34]
      ],
      // Ásia / Oceania (borda direita)
      [
        [0.52, -0.34], [0.76, -0.26], [0.84, -0.02], [0.68, 0.14],
        [0.56, 0.02], [0.48, -0.16]
      ],
      [
        [0.56, 0.30], [0.74, 0.34], [0.72, 0.52], [0.54, 0.48]
      ],
      // Calota polar norte sutil (abaixo da Montanha de Newton)
      [
        [-0.26, -0.84], [0.0, -0.92], [0.26, -0.84], [0.18, -0.74], [-0.18, -0.74]
      ]
    ];

    // =========================================================================
    // 5. ATUALIZAÇÃO DE INTERFACE E CONTROLES
    // =========================================================================
    function setText(el, value) {
      if (el) el.textContent = value;
    }

    function updateVelocityUI(val) {
      selectedVelocity = Math.max(0, Math.min(12, Math.round(val * 10) / 10));
      if (sliderEl && Math.abs(parseFloat(sliderEl.value) - selectedVelocity) > 0.01) {
        sliderEl.value = selectedVelocity.toFixed(1);
      }
      setText(velocityValueEl, formatPtBR(selectedVelocity, 1) + ' km/s');

      // Sincroniza destaque dos 4 presets
      for (var i = 0; i < presetBtns.length; i++) {
        var btn = presetBtns[i];
        var presetV = parseFloat(btn.getAttribute('data-velocity'));
        var isMatch = isFinite(presetV) && Math.abs(presetV - selectedVelocity) < 0.06;
        btn.classList.toggle('is-active', isMatch);
        btn.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
      }
    }

    function updateRegimeFeedback(v0, customStatus) {
      var regime = classifyRegime(v0);
      if (statusBadgeEl) {
        statusBadgeEl.textContent = customStatus || regime.badge;
        statusBadgeEl.setAttribute('data-regime', regime.id);
        statusBadgeEl.classList.remove('is-suborbital', 'is-circular', 'is-elliptical', 'is-escape', 'is-idle');
        statusBadgeEl.classList.add('is-' + regime.id);

        // Ajusta matiz visual da pílula para refletir imediatamente o regime orbital
        var pillStyles = {
          suborbital: { color: '#FDBA74', bg: 'rgba(249, 115, 22, 0.18)', border: 'rgba(249, 115, 22, 0.48)' },
          circular:   { color: '#00E5FF', bg: 'rgba(0, 229, 255, 0.15)',  border: 'rgba(0, 229, 255, 0.42)' },
          elliptical: { color: '#C4B5FD', bg: 'rgba(139, 92, 246, 0.20)', border: 'rgba(139, 92, 246, 0.50)' },
          escape:     { color: '#FCD34D', bg: 'rgba(245, 158, 11, 0.20)', border: 'rgba(245, 158, 11, 0.50)' }
        };
        var st = pillStyles[regime.id] || pillStyles.circular;
        statusBadgeEl.style.color = st.color;
        statusBadgeEl.style.backgroundColor = st.bg;
        statusBadgeEl.style.borderColor = st.border;
      }
      setText(feedbackTextEl, regime.feedback);
    }

    function updateLiveTelemetry(speedKmS, altitudeKm, orbits, force) {
      var speedStr = speedKmS === null ? '—' : formatPtBR(speedKmS, 2) + ' km/s';
      var altStr = altitudeKm === null ? '—' : formatPtBR(Math.max(0, Math.round(altitudeKm)), 0) + ' km';
      var orbitStr = String(orbits);

      if (force || lastTelemetry.speed !== speedStr) {
        setText(speedLiveEl, speedStr);
        lastTelemetry.speed = speedStr;
      }
      if (force || lastTelemetry.altitude !== altStr) {
        setText(altitudeLiveEl, altStr);
        lastTelemetry.altitude = altStr;
      }
      if (force || lastTelemetry.orbits !== orbitStr) {
        setText(orbitCountEl, orbitStr);
        lastTelemetry.orbits = orbitStr;
      }
    }

    function updatePauseUI() {
      if (!pauseBtn) return;
      pauseBtn.textContent = isPaused ? 'Retomar' : 'Pausar';
      pauseBtn.classList.toggle('is-active', isPaused);
      pauseBtn.setAttribute('aria-pressed', isPaused ? 'true' : 'false');
    }

    // =========================================================================
    // 6. DISPARO, IMPACTO, PARTÍCULAS E RASTROS
    // =========================================================================
    function archiveActiveShot() {
      if (!activeShot || activeShot.trail.length < 3) return;
      historyTrails.push({
        points: activeShot.trail.slice(),
        color: activeShot.regime.color,
        v0: activeShot.v0,
        impacted: activeShot.status === 'impacted'
      });
      if (historyTrails.length > MAX_HISTORY_TRAILS) {
        historyTrails.shift();
      }
    }

    function spawnImpactSparks(xKm, yKm) {
      var normalAngle = Math.atan2(yKm, xKm);
      for (var i = 0; i < 26; i++) {
        var spread = (Math.random() - 0.5) * Math.PI * 0.9;
        var ang = normalAngle + spread;
        var speed = 450 + Math.random() * 1650; // km/s visual para expansão
        particles.push({
          x: xKm,
          y: yKm,
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed,
          life: 1.0,
          decay: 1.1 + Math.random() * 1.1,
          size: 1.8 + Math.random() * 2.8,
          color: i % 3 === 0 ? '#FEF08A' : (i % 2 === 0 ? COLORS.amber : COLORS.coral)
        });
      }
      pulseRings.push({
        x: xKm,
        y: yKm,
        radiusKm: 200,
        maxRadiusKm: 2400,
        life: 1.0,
        color: COLORS.amber
      });
    }

    function spawnOrbitPulse() {
      pulseRings.push({
        x: 0,
        y: -R_LAUNCH_KM,
        radiusKm: 180,
        maxRadiusKm: 1900,
        life: 1.0,
        color: COLORS.cyan
      });
    }

    function fireProjectile(velocityKmS) {
      archiveActiveShot();

      var v0 = typeof velocityKmS === 'number' && isFinite(velocityKmS)
        ? velocityKmS
        : selectedVelocity;

      updateVelocityUI(v0);

      // Retoma automaticamente se estiver pausado ao disparar
      if (isPaused) {
        isPaused = false;
        updatePauseUI();
      }

      var regime = classifyRegime(v0);
      var camTarget = computeCameraTarget(v0);
      targetViewRadiusKm = camTarget.viewRadiusKm;
      targetOffsetYKm = camTarget.offsetYKm;

      // Estado inicial no topo da Montanha de Newton (12 horas):
      // posição (0, -R_LAUNCH_KM), velocidade horizontal (+v0, 0)
      var startState = [0, -R_LAUNCH_KM, v0, 0];
      var startAngle = Math.atan2(startState[1], startState[0]); // -π/2

      activeShot = {
        state: startState,
        v0: v0,
        regime: regime,
        status: 'flying', // 'flying' | 'impacted' | 'escaped'
        trail: [{ x: startState[0], y: startState[1] }],
        trailAccumKm: 0,
        prevAngle: startAngle,
        cumulativeAngle: 0,
        orbitCount: 0,
        elapsedSimS: 0,
        maxRadiusKm: R_LAUNCH_KM
      };

      muzzleFlash = 1.0;
      updateRegimeFeedback(v0);
      updateLiveTelemetry(v0, LAUNCH_ALTITUDE_KM, 0, true);
    }

    function clearLab() {
      activeShot = null;
      historyTrails = [];
      particles = [];
      pulseRings = [];
      muzzleFlash = 0;
      targetViewRadiusKm = 10200;
      targetOffsetYKm = 0;

      if (statusBadgeEl) {
        statusBadgeEl.textContent = 'Pronto para Disparo';
        statusBadgeEl.setAttribute('data-regime', 'idle');
        statusBadgeEl.classList.remove('is-suborbital', 'is-circular', 'is-elliptical', 'is-escape');
        statusBadgeEl.classList.add('is-idle');
        statusBadgeEl.style.color = '#94A3B8';
        statusBadgeEl.style.backgroundColor = 'rgba(148, 163, 184, 0.14)';
        statusBadgeEl.style.borderColor = 'rgba(148, 163, 184, 0.34)';
      }
      setText(
        feedbackTextEl,
        'Escolha uma velocidade horizontal no controle ou nos presets e clique em "Disparar" para testar o Canhão de Newton.'
      );
      updateLiveTelemetry(selectedVelocity, LAUNCH_ALTITUDE_KM, 0, true);
    }

    // =========================================================================
    // 7. ATUALIZAÇÃO FÍSICA (RK4 COM SUBPASSOS + CÂMERA DINÂMICA)
    // =========================================================================
    function stepSimulation(dtReal) {
      // Atualiza partículas de impacto e anéis pulsantes mesmo se o projétil já impactou
      var i;
      for (i = particles.length - 1; i >= 0; i--) {
        var p = particles[i];
        p.x += p.vx * dtReal;
        p.y += p.vy * dtReal;
        p.vx *= 0.94;
        p.vy *= 0.94;
        p.life -= p.decay * dtReal;
        if (p.life <= 0) particles.splice(i, 1);
      }

      for (i = pulseRings.length - 1; i >= 0; i--) {
        var ring = pulseRings[i];
        ring.life -= dtReal * 1.45;
        ring.radiusKm = ring.maxRadiusKm * (1 - Math.max(0, ring.life));
        if (ring.life <= 0) pulseRings.splice(i, 1);
      }

      if (muzzleFlash > 0) {
        muzzleFlash = Math.max(0, muzzleFlash - dtReal * 3.8);
      }

      // Interpolação suave da câmera (zoom e enquadramento da elipse/escape)
      var camLerp = 1 - Math.exp(-dtReal * 3.2);
      camViewRadiusKm += (targetViewRadiusKm - camViewRadiusKm) * camLerp;
      camOffsetYKm += (targetOffsetYKm - camOffsetYKm) * camLerp;

      if (!activeShot || activeShot.status !== 'flying') return;

      var dtSimTotal = dtReal * TIME_SCALE;
      var subDt = dtSimTotal / RK4_SUBSTEPS;

      for (var step = 0; step < RK4_SUBSTEPS; step++) {
        var prevX = activeShot.state[0];
        var prevY = activeShot.state[1];

        var nextState = rk4Step(activeShot.state, subDt, orbitalDerivatives);
        var nx = nextState[0];
        var ny = nextState[1];
        var nvx = nextState[2];
        var nvy = nextState[3];
        var r = Math.sqrt(nx * nx + ny * ny);

        activeShot.state = nextState;
        activeShot.elapsedSimS += subDt;
        if (r > activeShot.maxRadiusKm) {
          activeShot.maxRadiusKm = r;
        }

        // Acumula ângulo polar para contagem precisa de órbitas completas (2π rad)
        var angle = Math.atan2(ny, nx);
        var deltaAngle = angle - activeShot.prevAngle;
        if (deltaAngle > Math.PI) deltaAngle -= Math.PI * 2;
        if (deltaAngle < -Math.PI) deltaAngle += Math.PI * 2;
        activeShot.cumulativeAngle += deltaAngle;
        activeShot.prevAngle = angle;

        var completedOrbits = Math.floor(Math.abs(activeShot.cumulativeAngle) / (Math.PI * 2));
        if (completedOrbits > activeShot.orbitCount) {
          activeShot.orbitCount = completedOrbits;
          spawnOrbitPulse();
        }

        // Amostragem limpa do rastro proporcional à distância percorrida
        var segDist = Math.hypot(nx - prevX, ny - prevY);
        activeShot.trailAccumKm += segDist;
        var minSampleKm = Math.max(140, camViewRadiusKm * 0.015);
        if (activeShot.trailAccumKm >= minSampleKm) {
          activeShot.trail.push({ x: nx, y: ny });
          if (activeShot.trail.length > MAX_TRAIL_POINTS) {
            activeShot.trail.shift();
          }
          activeShot.trailAccumKm = 0;
        }

        // Checagem de colisão com a superfície da Terra (r <= R_COLLISION_KM)
        if (r <= R_COLLISION_KM) {
          // Projeta exatamente sobre a superfície para sparks impecáveis
          var surfScale = R_COLLISION_KM / Math.max(1, r);
          var impactX = nx * surfScale;
          var impactY = ny * surfScale;
          activeShot.state[0] = impactX;
          activeShot.state[1] = impactY;
          activeShot.state[2] = 0;
          activeShot.state[3] = 0;
          activeShot.trail.push({ x: impactX, y: impactY });
          activeShot.status = 'impacted';

          spawnImpactSparks(impactX, impactY);
          updateRegimeFeedback(activeShot.v0, 'Impacto na Superfície');
          updateLiveTelemetry(0, 0, activeShot.orbitCount, true);
          return;
        }

        // Se está em rota de escape, afasta a câmera suavemente até o limite panorâmico
        if (activeShot.regime.id === 'escape') {
          var desiredZoom = Math.min(34000, Math.max(15000, r * 1.18));
          if (desiredZoom > targetViewRadiusKm) {
            targetViewRadiusKm = desiredZoom;
          }
          if (r > ESCAPE_LIMIT_KM) {
            activeShot.status = 'escaped';
            updateRegimeFeedback(activeShot.v0, 'Escapou da Terra!');
            break;
          }
        } else if (r * 1.2 > targetViewRadiusKm && targetViewRadiusKm < 44000) {
          // Garante que nenhuma órbita elíptica muito alongada saia da tela
          targetViewRadiusKm = Math.min(44000, r * 1.22);
        }

        // Atualiza telemetria ao final do último subpasso
        if (step === RK4_SUBSTEPS - 1) {
          var speed = Math.hypot(nvx, nvy);
          var altitude = Math.max(0, r - R_COLLISION_KM);
          updateLiveTelemetry(speed, altitude, activeShot.orbitCount, false);
        }
      }
    }

    // =========================================================================
    // 8. RENDERIZAÇÃO PROCEDURAL 60 FPS NO CANVAS 2D
    // =========================================================================
    function getTransform() {
      var w = viewport.width;
      var h = viewport.height;
      var minDim = Math.min(w, h);
      var pxPerKm = (minDim * 0.425) / Math.max(1000, camViewRadiusKm);
      var cx = w * 0.5;
      // Leve deslocamento vertical para dar respiro à legenda de vetores no topo do palco
      var cy = h * 0.525 - camOffsetYKm * pxPerKm;
      return { cx: cx, cy: cy, pxPerKm: pxPerKm, w: w, h: h };
    }

    function worldToScreen(xKm, yKm, tf) {
      return {
        x: tf.cx + xKm * tf.pxPerKm,
        y: tf.cy + yKm * tf.pxPerKm
      };
    }

    function drawBackgroundTo(targetCtx, tf) {
      var grad = targetCtx.createRadialGradient(
        tf.cx, tf.cy, 20,
        tf.w * 0.5, tf.h * 0.5, Math.max(tf.w, tf.h) * 0.78
      );
      grad.addColorStop(0, '#0D1736');
      grad.addColorStop(0.55, '#070C1D');
      grad.addColorStop(1, COLORS.voidBg);
      targetCtx.fillStyle = grad;
      targetCtx.fillRect(0, 0, tf.w, tf.h);

      // Estrelas de fundo sutis (estáticas no cache)
      for (var i = 0; i < bgStars.length; i++) {
        var st = bgStars[i];
        var tw = 0.72 + 0.28 * Math.sin(st.phase);
        targetCtx.globalAlpha = st.alpha * tw;
        targetCtx.fillStyle = st.tint;
        targetCtx.beginPath();
        targetCtx.arc(st.nx * tf.w, st.ny * tf.h, st.size, 0, Math.PI * 2);
        targetCtx.fill();
      }
      targetCtx.globalAlpha = 1;
    }

    function drawReferenceRingsTo(targetCtx, tf) {
      // Anel de referência da Órbita Circular (tipo ISS)
      var rOrbPx = R_LAUNCH_KM * tf.pxPerKm;
      targetCtx.save();
      targetCtx.setLineDash([5, 7]);
      targetCtx.strokeStyle = 'rgba(0, 229, 255, 0.22)';
      targetCtx.lineWidth = 1.1;
      targetCtx.beginPath();
      targetCtx.arc(tf.cx, tf.cy, rOrbPx, 0, Math.PI * 2);
      targetCtx.stroke();

      // Anel externo de referência para órbitas elípticas (2 × R_Terra)
      var rOuterPx = (R_COLLISION_KM * 2) * tf.pxPerKm;
      if (rOuterPx < Math.max(tf.w, tf.h) * 0.85) {
        targetCtx.strokeStyle = 'rgba(139, 92, 246, 0.16)';
        targetCtx.beginPath();
        targetCtx.arc(tf.cx, tf.cy, rOuterPx, 0, Math.PI * 2);
        targetCtx.stroke();

        // Rótulo discreto do anel externo
        targetCtx.setLineDash([]);
        targetCtx.font = '500 10px "JetBrains Mono", monospace';
        targetCtx.fillStyle = 'rgba(148, 163, 184, 0.55)';
        targetCtx.textAlign = 'center';
        targetCtx.fillText('Zona Elíptica (~6.100 km alt.)', tf.cx, tf.cy + rOuterPx - 6);
      }

      // Rótulo discreto no anel de órbita circular
      targetCtx.setLineDash([]);
      if (rOrbPx > 60 && tf.w >= 420) {
        targetCtx.font = '500 10px "JetBrains Mono", monospace';
        targetCtx.fillStyle = 'rgba(0, 229, 255, 0.62)';
        targetCtx.textAlign = 'left';
        var labelAngle = Math.PI * 0.22;
        var lx = tf.cx + Math.cos(labelAngle) * (rOrbPx + 8);
        var ly = tf.cy + Math.sin(labelAngle) * (rOrbPx + 8);
        if (lx < tf.w - 172 && ly < tf.h - 14) {
          targetCtx.fillText('Órbita Circular (~7,9 km/s)', lx, ly);
        }
      }
      targetCtx.restore();
    }

    function drawEarthAndCannonTo(targetCtx, tf) {
      var earthR = Math.max(14, R_COLLISION_KM * tf.pxPerKm);
      var launchR = Math.max(earthR + 4, R_LAUNCH_KM * tf.pxPerKm);

      // 1. Halo atmosférico ciano externo
      var atmoGrad = targetCtx.createRadialGradient(
        tf.cx, tf.cy, earthR * 0.92,
        tf.cx, tf.cy, earthR * 1.24
      );
      atmoGrad.addColorStop(0, 'rgba(0, 229, 255, 0.42)');
      atmoGrad.addColorStop(0.45, 'rgba(0, 229, 255, 0.14)');
      atmoGrad.addColorStop(1, 'rgba(0, 229, 255, 0)');
      targetCtx.fillStyle = atmoGrad;
      targetCtx.beginPath();
      targetCtx.arc(tf.cx, tf.cy, earthR * 1.24, 0, Math.PI * 2);
      targetCtx.fill();

      // 2. Globo terrestre com clip circular
      targetCtx.save();
      targetCtx.beginPath();
      targetCtx.arc(tf.cx, tf.cy, earthR, 0, Math.PI * 2);
      targetCtx.clip();

      // Oceano profundo (iluminação vinda do canto superior esquerdo)
      var oceanGrad = targetCtx.createRadialGradient(
        tf.cx - earthR * 0.34, tf.cy - earthR * 0.34, earthR * 0.08,
        tf.cx, tf.cy, earthR * 1.05
      );
      oceanGrad.addColorStop(0, '#1D74C6');
      oceanGrad.addColorStop(0.48, '#0D3E84');
      oceanGrad.addColorStop(0.84, '#07204D');
      oceanGrad.addColorStop(1, '#041028');
      targetCtx.fillStyle = oceanGrad;
      targetCtx.fillRect(tf.cx - earthR, tf.cy - earthR, earthR * 2, earthR * 2);

      // Continentes procedurais suaves
      for (var c = 0; c < CONTINENTS.length; c++) {
        var poly = CONTINENTS[c];
        var isPolar = c === CONTINENTS.length - 1;
        targetCtx.fillStyle = isPolar ? 'rgba(226, 232, 240, 0.55)' : '#1E8268';
        targetCtx.beginPath();
        for (var k = 0; k < poly.length; k++) {
          var px = tf.cx + poly[k][0] * earthR;
          var py = tf.cy + poly[k][1] * earthR;
          if (k === 0) targetCtx.moveTo(px, py);
          else targetCtx.lineTo(px, py);
        }
        targetCtx.closePath();
        targetCtx.fill();

        if (!isPolar) {
          targetCtx.strokeStyle = 'rgba(52, 211, 153, 0.25)';
          targetCtx.lineWidth = Math.max(0.8, earthR * 0.012);
          targetCtx.stroke();
        }
      }

      // Faixas sutis de nuvens atmosféricas
      targetCtx.strokeStyle = 'rgba(248, 250, 252, 0.16)';
      targetCtx.lineCap = 'round';
      targetCtx.lineWidth = Math.max(1.2, earthR * 0.032);
      targetCtx.beginPath();
      targetCtx.arc(tf.cx - earthR * 0.1, tf.cy - earthR * 0.05, earthR * 0.62, -2.5, -1.6);
      targetCtx.stroke();
      targetCtx.beginPath();
      targetCtx.arc(tf.cx + earthR * 0.08, tf.cy + earthR * 0.12, earthR * 0.54, -0.5, 0.45);
      targetCtx.stroke();
      targetCtx.beginPath();
      targetCtx.arc(tf.cx - earthR * 0.14, tf.cy + earthR * 0.22, earthR * 0.48, 1.5, 2.35);
      targetCtx.stroke();

      // Sombreamento do lado noturno (terminador suave no quadrante inferior direito)
      var nightGrad = targetCtx.createRadialGradient(
        tf.cx - earthR * 0.42, tf.cy - earthR * 0.42, earthR * 0.35,
        tf.cx + earthR * 0.2, tf.cy + earthR * 0.2, earthR * 1.18
      );
      nightGrad.addColorStop(0, 'rgba(3, 5, 12, 0)');
      nightGrad.addColorStop(0.55, 'rgba(3, 5, 12, 0.14)');
      nightGrad.addColorStop(0.85, 'rgba(3, 5, 12, 0.62)');
      nightGrad.addColorStop(1, 'rgba(3, 5, 12, 0.85)');
      targetCtx.fillStyle = nightGrad;
      targetCtx.fillRect(tf.cx - earthR, tf.cy - earthR, earthR * 2, earthR * 2);

      targetCtx.restore();

      // Borda luminosa fina da atmosfera terrestre
      targetCtx.strokeStyle = 'rgba(0, 229, 255, 0.55)';
      targetCtx.lineWidth = 1.4;
      targetCtx.beginPath();
      targetCtx.arc(tf.cx, tf.cy, earthR, 0, Math.PI * 2);
      targetCtx.stroke();

      // 3. Montanha de Newton e Lançador Orbital no topo (12 horas)
      var peakY = tf.cy - launchR;
      var baseY = tf.cy - earthR * 0.96;
      var mountainHalfW = Math.max(5, Math.min(18, earthR * 0.14));

      // Silhueta da montanha
      var mtnGrad = targetCtx.createLinearGradient(tf.cx, peakY, tf.cx, baseY);
      mtnGrad.addColorStop(0, '#64748B');
      mtnGrad.addColorStop(0.45, '#334155');
      mtnGrad.addColorStop(1, '#1E293B');

      targetCtx.fillStyle = mtnGrad;
      targetCtx.beginPath();
      targetCtx.moveTo(tf.cx - mountainHalfW, baseY);
      targetCtx.lineTo(tf.cx - mountainHalfW * 0.35, peakY + 2);
      targetCtx.lineTo(tf.cx + mountainHalfW * 0.35, peakY + 2);
      targetCtx.lineTo(tf.cx + mountainHalfW, baseY);
      targetCtx.closePath();
      targetCtx.fill();

      targetCtx.strokeStyle = 'rgba(0, 229, 255, 0.45)';
      targetCtx.lineWidth = 1;
      targetCtx.stroke();

      // Canhão orbital futurista apontando horizontalmente (+x)
      var barrelLen = Math.max(10, Math.min(20, earthR * 0.18));
      var barrelH = Math.max(3.5, Math.min(5.5, earthR * 0.048));

      // Base do lançador
      targetCtx.fillStyle = '#0F172A';
      targetCtx.strokeStyle = COLORS.cyan;
      targetCtx.lineWidth = 1.2;
      targetCtx.beginPath();
      targetCtx.arc(tf.cx, peakY, Math.max(3.2, barrelH * 0.85), 0, Math.PI * 2);
      targetCtx.fill();
      targetCtx.stroke();

      // Cano horizontal
      targetCtx.fillStyle = '#E2E8F0';
      targetCtx.fillRect(tf.cx, peakY - barrelH * 0.5, barrelLen, barrelH);
      targetCtx.fillStyle = COLORS.cyan;
      targetCtx.fillRect(tf.cx + barrelLen - 3, peakY - barrelH * 0.5, 3, barrelH);
    }

    function drawHistoryTrails(tf) {
      if (historyTrails.length === 0) return;
      ctx.save();
      ctx.setLineDash([4, 5]);
      ctx.lineCap = 'round';
      for (var t = 0; t < historyTrails.length; t++) {
        var item = historyTrails[t];
        var ageFactor = (t + 1) / (historyTrails.length + 1);
        ctx.globalAlpha = 0.16 + ageFactor * 0.16;
        ctx.strokeStyle = item.color;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (var i = 0; i < item.points.length; i++) {
          var sp = worldToScreen(item.points[i].x, item.points[i].y, tf);
          if (i === 0) ctx.moveTo(sp.x, sp.y);
          else ctx.lineTo(sp.x, sp.y);
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawActiveTrailAndProbe(tf) {
      if (!activeShot) return;

      var pts = activeShot.trail;
      var pos = worldToScreen(activeShot.state[0], activeShot.state[1], tf);

      // Rastro luminoso com degradê progressivo de opacidade
      if (pts.length >= 2) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Camada externa de brilho suave (glow)
        ctx.strokeStyle = activeShot.regime.color;
        ctx.globalAlpha = 0.22;
        ctx.lineWidth = 6;
        ctx.beginPath();
        for (var g = 0; g < pts.length; g++) {
          var gp = worldToScreen(pts[g].x, pts[g].y, tf);
          if (g === 0) ctx.moveTo(gp.x, gp.y);
          else ctx.lineTo(gp.x, gp.y);
        }
        if (activeShot.status === 'flying') ctx.lineTo(pos.x, pos.y);
        ctx.stroke();

        // Segmentos com intensidade crescente até a ponta do projétil
        var totalSegs = pts.length;
        var batchSize = Math.max(1, Math.floor(totalSegs / 14));
        for (var start = 0; start < totalSegs; start += batchSize) {
          var end = Math.min(totalSegs - 1, start + batchSize);
          var progress = (end + 1) / totalSegs;
          ctx.globalAlpha = 0.25 + 0.75 * progress;
          ctx.strokeStyle = progress > 0.72 ? COLORS.cyan : activeShot.regime.color;
          ctx.lineWidth = 1.6 + 1.6 * progress;
          ctx.beginPath();
          for (var j = start; j <= end; j++) {
            var sp = worldToScreen(pts[j].x, pts[j].y, tf);
            if (j === start) ctx.moveTo(sp.x, sp.y);
            else ctx.lineTo(sp.x, sp.y);
          }
          if (end === totalSegs - 1 && activeShot.status === 'flying') {
            ctx.lineTo(pos.x, pos.y);
          }
          ctx.stroke();
        }
        ctx.restore();
      }

      // Não desenha o satélite após colisão já finalizada
      if (activeShot.status === 'impacted') return;

      // Halo luminoso do projétil / satélite
      var glowGrad = ctx.createRadialGradient(pos.x, pos.y, 1, pos.x, pos.y, 18);
      glowGrad.addColorStop(0, 'rgba(248, 250, 252, 0.95)');
      glowGrad.addColorStop(0.35, 'rgba(0, 229, 255, 0.65)');
      glowGrad.addColorStop(1, 'rgba(0, 229, 255, 0)');
      ctx.fillStyle = glowGrad;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, 18, 0, Math.PI * 2);
      ctx.fill();

      // Mini painéis solares alinhados perpendicularmente ao movimento (visual de satélite!)
      var vx = activeShot.state[2];
      var vy = activeShot.state[3];
      var velAngle = Math.atan2(vy, vx);
      ctx.save();
      ctx.translate(pos.x, pos.y);
      ctx.rotate(velAngle);
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(-2, -10, 4, 6);
      ctx.fillRect(-2, 4, 4, 6);
      ctx.fillStyle = '#F8FAFC';
      ctx.beginPath();
      ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Vetores Fg (Força Gravitacional) e v (Velocidade Tangencial)
      if (showVectors && activeShot.status === 'flying') {
        drawForceAndVelocityVectors(tf, pos);
      }
    }

    function drawArrow(x1, y1, dx, dy, color, label) {
      var len = Math.hypot(dx, dy);
      if (len < 6) return;

      var x2 = x1 + dx;
      var y2 = y1 + dy;
      var angle = Math.atan2(dy, dx);
      var headLen = Math.min(11, Math.max(7, len * 0.25));

      ctx.save();
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';

      // Haste com brilho sutil em camada dupla (sem shadowBlur custoso)
      var endX = x2 - Math.cos(angle) * (headLen * 0.6);
      var endY = y2 - Math.sin(angle) * (headLen * 0.6);

      ctx.globalAlpha = 0.24;
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(endX, endY);
      ctx.stroke();

      ctx.globalAlpha = 1;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(endX, endY);
      ctx.stroke();

      // Ponta da seta
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(
        x2 - headLen * Math.cos(angle - Math.PI / 6.2),
        y2 - headLen * Math.sin(angle - Math.PI / 6.2)
      );
      ctx.lineTo(
        x2 - headLen * Math.cos(angle + Math.PI / 6.2),
        y2 - headLen * Math.sin(angle + Math.PI / 6.2)
      );
      ctx.closePath();
      ctx.fill();

      // Rótulo legível com pílula escura ao lado da ponta da seta
      var lx = x2 + Math.cos(angle) * 14;
      var ly = y2 + Math.sin(angle) * 14;
      // Mantém rótulo sempre dentro dos limites visíveis do canvas
      lx = Math.max(18, Math.min(viewport.width - 18, lx));
      ly = Math.max(16, Math.min(viewport.height - 14, ly));

      ctx.font = '700 12px "JetBrains Mono", monospace';
      var textW = ctx.measureText(label).width;
      ctx.fillStyle = 'rgba(3, 5, 12, 0.78)';
      ctx.beginPath();
      if (ctx.roundRect) {
        ctx.roundRect(lx - textW * 0.5 - 5, ly - 9, textW + 10, 18, 5);
      } else {
        ctx.rect(lx - textW * 0.5 - 5, ly - 9, textW + 10, 18);
      }
      ctx.fill();

      ctx.fillStyle = color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, lx, ly);
      ctx.restore();
    }

    function drawForceAndVelocityVectors(tf, pos) {
      var x = activeShot.state[0];
      var y = activeShot.state[1];
      var vx = activeShot.state[2];
      var vy = activeShot.state[3];

      var r = Math.hypot(x, y);
      var speed = Math.hypot(vx, vy);

      // 1. Vetor Força Gravitacional (Fg): sempre aponta diretamente para o centro da Terra
      //    e sua magnitude cai com o inverso do quadrado da distância (1 / r²)!
      if (r > 1) {
        var ux = -x / r;
        var uy = -y / r;
        var invSqRatio = Math.pow(R_LAUNCH_KM / r, 2);
        var fgLen = Math.max(18, Math.min(82, 62 * invSqRatio));
        // Evita atravessar completamente o centro da Terra em zooms muito fechados
        var distToCenterPx = Math.hypot(tf.cx - pos.x, tf.cy - pos.y);
        fgLen = Math.min(fgLen, Math.max(18, distToCenterPx * 0.75));
        drawArrow(pos.x, pos.y, ux * fgLen, uy * fgLen, COLORS.amber, 'Fg');
      }

      // 2. Vetor Velocidade Tangencial (v): tangente à trajetória, proporcional à velocidade instantânea
      if (speed > 0.05) {
        var tvx = vx / speed;
        var tvy = vy / speed;
        var vLen = Math.max(18, Math.min(92, (speed / V_CIRCULAR_KMS) * 60));
        drawArrow(pos.x, pos.y, tvx * vLen, tvy * vLen, COLORS.cyan, 'v');
      }
    }

    function drawEffects(tf) {
      var i;
      // Clarão energético no instante do disparo
      if (muzzleFlash > 0) {
        var earthR = Math.max(14, R_COLLISION_KM * tf.pxPerKm);
        var launchR = Math.max(earthR + 4, R_LAUNCH_KM * tf.pxPerKm);
        var peakY = tf.cy - launchR;
        var barrelLen = Math.max(10, Math.min(20, earthR * 0.18));
        var flashR = 10 + (1 - muzzleFlash) * 18;
        var flashGrad = ctx.createRadialGradient(
          tf.cx + barrelLen, peakY, 1,
          tf.cx + barrelLen, peakY, flashR
        );
        flashGrad.addColorStop(0, 'rgba(255, 255, 255, ' + (muzzleFlash * 0.95) + ')');
        flashGrad.addColorStop(0.4, 'rgba(0, 229, 255, ' + (muzzleFlash * 0.7) + ')');
        flashGrad.addColorStop(1, 'rgba(0, 229, 255, 0)');
        ctx.fillStyle = flashGrad;
        ctx.beginPath();
        ctx.arc(tf.cx + barrelLen, peakY, flashR, 0, Math.PI * 2);
        ctx.fill();
      }

      // Anéis de choque / conclusão de órbita
      for (i = 0; i < pulseRings.length; i++) {
        var ring = pulseRings[i];
        var sp = worldToScreen(ring.x, ring.y, tf);
        var rPx = Math.max(2, ring.radiusKm * tf.pxPerKm);
        ctx.save();
        ctx.globalAlpha = Math.max(0, ring.life * 0.75);
        ctx.strokeStyle = ring.color;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, rPx, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Faíscas de impacto na superfície terrestre
      for (i = 0; i < particles.length; i++) {
        var p = particles[i];
        var pp = worldToScreen(p.x, p.y, tf);
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(pp.x, pp.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    function ensureStaticCache(tf) {
      if (!staticCacheCtx) {
        drawBackgroundTo(ctx, tf);
        drawReferenceRingsTo(ctx, tf);
        drawEarthAndCannonTo(ctx, tf);
        return false;
      }

      var key =
        tf.w + 'x' + tf.h + '@' + viewport.dpr + ':' +
        Math.round(camViewRadiusKm * 2) + ':' + Math.round(camOffsetYKm * 2);

      if (staticCacheKey !== key) {
        var pxW = Math.max(1, Math.round(tf.w * viewport.dpr));
        var pxH = Math.max(1, Math.round(tf.h * viewport.dpr));
        if (staticCacheCanvas.width !== pxW || staticCacheCanvas.height !== pxH) {
          staticCacheCanvas.width = pxW;
          staticCacheCanvas.height = pxH;
        }
        staticCacheCtx.setTransform(viewport.dpr, 0, 0, viewport.dpr, 0, 0);
        drawBackgroundTo(staticCacheCtx, tf);
        drawReferenceRingsTo(staticCacheCtx, tf);
        drawEarthAndCannonTo(staticCacheCtx, tf);
        staticCacheKey = key;
      }
      return true;
    }

    function render() {
      var tf = getTransform();
      if (ensureStaticCache(tf)) {
        ctx.drawImage(staticCacheCanvas, 0, 0, tf.w, tf.h);
      }
      drawHistoryTrails(tf);
      drawActiveTrailAndProbe(tf);
      drawEffects(tf);
    }

    // =========================================================================
    // 9. EVENTOS DE CONTROLE E REDIMENSIONAMENTO RESPONSIVO
    // =========================================================================
    if (sliderEl) {
      sliderEl.addEventListener('input', function () {
        var val = parseFloat(sliderEl.value);
        if (!isFinite(val)) return;
        updateVelocityUI(val);
        updateRegimeFeedback(val);
      });
    }

    for (var b = 0; b < presetBtns.length; b++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          var v = parseFloat(btn.getAttribute('data-velocity'));
          if (!isFinite(v)) return;
          fireProjectile(v);
        });
      })(presetBtns[b]);
    }

    if (fireBtn) {
      fireBtn.addEventListener('click', function () {
        fireProjectile(selectedVelocity);
      });
    }

    if (vectorsToggle) {
      vectorsToggle.addEventListener('change', function () {
        showVectors = Boolean(vectorsToggle.checked);
        needsRender = true;
      });
    }

    if (pauseBtn) {
      pauseBtn.addEventListener('click', function () {
        isPaused = !isPaused;
        needsRender = true;
        updatePauseUI();
      });
    }

    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        clearLab();
        needsRender = true;
      });
    }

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
            staticCacheKey = '';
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
    // 10. LOOP PRINCIPAL 60 FPS E DEMO INICIAL AUTOMÁTICA (7,9 km/s)
    // =========================================================================
    var lastTime = 0;

    function frame(now) {
      if (!isVisible || document.hidden) {
        rafId = 0;
        return;
      }

      if (!lastTime) lastTime = now;
      var dt = Math.min(MAX_FRAME_DT, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      if (!isPaused) {
        animTime += dt;
        stepSimulation(dt);
        needsRender = true;
      }

      if (needsRender) {
        render();
        needsRender = false;
      }

      rafId = window.requestAnimationFrame(frame);
    }

    function startLoop() {
      if (rafId || !isVisible || document.hidden) return;
      lastTime = 0;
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

    // Dispara automaticamente a demonstração de órbita circular (7,9 km/s) ao abrir!
    updatePauseUI();
    fireProjectile(7.9);
    render();
    startLoop();

    // Expõe API útil para depuração ou controle externo
    window.Gravidade.LabNewton = {
      fire: fireProjectile,
      clear: clearLab,
      setPaused: function (paused) {
        isPaused = Boolean(paused);
        updatePauseUI();
      },
      getConstants: function () {
        return {
          earthRadiusRealKm: EARTH_RADIUS_REAL_KM,
          launchRadiusKm: R_LAUNCH_KM,
          collisionRadiusKm: R_COLLISION_KM,
          circularSpeedKmS: V_CIRCULAR_KMS,
          escapeSpeedKmS: V_ESCAPE_KMS
        };
      }
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initNewtonLab);
  } else {
    initNewtonLab();
  }
})();
