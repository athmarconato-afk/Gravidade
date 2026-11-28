/**
 * Laboratório 1 — Malha do Espaço-Tempo Interativa (Relatividade Geral & Órbitas)
 * ================================================================================
 * Simulação interativa em 60 FPS no canvas `#spacetime-canvas` que ilustra como
 * a massa curva o tecido do espaço-tempo (visão de Einstein) e como sondas em
 * órbita seguem trajetórias estáveis dentro desse poço gravitacional.
 *
 * Recursos principais:
 *  - Malha 3D em perspectiva inclinada com inversão exata tela -> plano orbital;
 *  - Superposição suave de múltiplos poços gravitacionais (até 4 astros + binário);
 *  - 6 astros procedurais desenhados em Canvas 2D (zero imagens externas);
 *  - Integração numérica Runge-Kutta de 4ª ordem (RK4) com sub-passos;
 *  - Lançamento por clique/arraste (mouse e toque) com prévia de trajetória RK4;
 *  - Mapa de calor gravitacional (heatmap) otimizado por agrupamento de cores.
 */
(function () {
  'use strict';

  const Gravidade = (window.Gravidade = window.Gravidade || {});

  /* ==========================================================================
   * 1. CONSTANTES DE SIMULAÇÃO E PROJEÇÃO 3D
   * ========================================================================== */

  // Domínio lógico do plano orbital: [-WORLD_HALF, +WORLD_HALF] em X e Y
  const WORLD_HALF = 280;

  // Constante gravitacional calibrada da simulação (unidades lógicas³ / (M_sim · s²))
  // Calibrada para que a Terra (simMass = 1.0) gere uma órbita circular graciosa
  // de período ~7 segundos em r = 140 unidades lógicas.
  const G_SIM = 2200000;

  // Parâmetros da câmera em perspectiva inclinada (possui inversa analítica exata em z = 0)
  const CAM_DIST = 1050;     // Distância focal virtual da câmera
  const CAM_PERSP_K = 0.62;  // Intensidade da convergência em perspectiva
  const CAM_Y_SQUASH = 0.50; // Inclinação vertical do plano orbital (~30°)
  const MAX_WELL_DEPTH = 205; // Teto assintótico suave (via tanh) para profundidade do funil

  // Resolução da malha do espaço-tempo:
  // Malha amostrada em 49×49 vértices (48 segmentos por linha) desenhando 25×25 linhas
  // principais com curvas suaves mesmo em funis extremos (estrela de nêutrons / buraco negro).
  const GRID_SAMPLES = 49;
  const GRID_STEP_LINES = 2; // Desenha linhas nos índices 0, 2, 4, ..., 48 (25 linhas por eixo)
  const TOTAL_VERTS = GRID_SAMPLES * GRID_SAMPLES;

  // Limites da simulação
  const MAX_BODIES = 4;
  const MAX_PROBES = 24;
  const MAX_TRAIL_POINTS = 128;
  const LAUNCH_VEL_SCALE = 2.05; // Conversão entre arraste lógico e velocidade de lançamento

  // Paleta de cores luminosas para sondas orbitais (combinando com o tema espacial)
  const PROBE_PALETTE = [
    { stroke: '#00E5FF', glow: 'rgba(0, 229, 255, 0.55)', rgb: '0, 229, 255' },
    { stroke: '#F59E0B', glow: 'rgba(245, 158, 11, 0.55)', rgb: '245, 158, 11' },
    { stroke: '#A78BFA', glow: 'rgba(167, 139, 250, 0.55)', rgb: '167, 139, 250' },
    { stroke: '#34D399', glow: 'rgba(52, 211, 153, 0.55)', rgb: '52, 211, 153' },
    { stroke: '#FB7185', glow: 'rgba(251, 113, 133, 0.55)', rgb: '251, 113, 133' }
  ];

  /* ==========================================================================
   * 2. CATÁLOGO DOS 6 ASTROS (FÍSICA REAL + PARÂMETROS VISUAIS E DE SIMULAÇÃO)
   * ========================================================================== */

  const BODY_SPECS = {
    lua: {
      id: 'lua',
      name: 'Lua',
      simMass: 0.42,
      wellPeak: 30,
      wellSoften: 42,
      physSoftening: 9,
      visualRadius: 15,
      captureFactor: 0.92,
      baseMassDisplay: 0.0123,
      massUnit: 'M⊕',
      massDecimals: 3,
      surfaceG: 1.62,
      escapeKmS: 2.38,
      compactness: 0.35,
      accentColor: '#CBD5E1',
      glowColor: 'rgba(203, 213, 225, 0.35)',
      description:
        'Com apenas 1,2% da massa da Terra, a Lua cria uma depressão suave no espaço-tempo — mas ainda suficiente para manter sondas em órbita lunar estável.'
    },
    terra: {
      id: 'terra',
      name: 'Terra',
      simMass: 1.0,
      wellPeak: 64,
      wellSoften: 48,
      physSoftening: 10,
      visualRadius: 22,
      captureFactor: 0.92,
      baseMassDisplay: 1.0,
      massUnit: 'M⊕',
      massDecimals: 2,
      surfaceG: 9.81,
      escapeKmS: 11.19,
      compactness: 0.55,
      accentColor: '#00E5FF',
      glowColor: 'rgba(0, 229, 255, 0.45)',
      description:
        'A massa da Terra curva o espaço-tempo ao seu redor: satélites e a ISS seguem geodésicas nesse poço gravitacional, caindo continuamente sem tocar o solo.'
    },
    jupiter: {
      id: 'jupiter',
      name: 'Júpiter',
      simMass: 1.85,
      wellPeak: 96,
      wellSoften: 58,
      physSoftening: 12,
      visualRadius: 29,
      captureFactor: 0.92,
      baseMassDisplay: 317.8,
      massUnit: 'M⊕',
      massDecimals: 0,
      surfaceG: 24.79,
      escapeKmS: 59.5,
      compactness: 0.72,
      accentColor: '#F59E0B',
      glowColor: 'rgba(245, 158, 11, 0.42)',
      description:
        'Maior planeta do Sistema Solar (318 massas terrestres). Seu amplo e profundo poço gravitacional aprisiona dezenas de luas e desvia cometas de longe.'
    },
    sol: {
      id: 'sol',
      name: 'Sol',
      simMass: 3.1,
      wellPeak: 128,
      wellSoften: 64,
      physSoftening: 13,
      visualRadius: 34,
      captureFactor: 0.92,
      baseMassDisplay: 1.0,
      massUnit: 'M☉',
      massDecimals: 2,
      surfaceG: 274.0,
      escapeKmS: 617.5,
      compactness: 0.85,
      accentColor: '#FBBF24',
      glowColor: 'rgba(245, 158, 11, 0.62)',
      description:
        'Concentrando 99,86% de toda a massa do Sistema Solar, o Sol esculpe um imenso vale no espaço-tempo que mantém todos os planetas em órbita a bilhões de quilômetros.'
    },
    'estrela-neutrons': {
      id: 'estrela-neutrons',
      name: 'Estrela de Nêutrons',
      simMass: 4.6,
      wellPeak: 158,
      wellSoften: 25,
      physSoftening: 8,
      visualRadius: 11,
      captureFactor: 1.15,
      baseMassDisplay: 1.4,
      massUnit: 'M☉',
      massDecimals: 2,
      surfaceG: 2.0e12,
      escapeKmS: 190000,
      compactness: 1.35,
      accentColor: '#00E5FF',
      glowColor: 'rgba(0, 229, 255, 0.72)',
      description:
        'Mais massa que o Sol comprimida em uma esfera de ~20 km! Essa densidade extrema cria um funil estreito e abrupto, acompanhado de feixes relativísticos de pulsar.'
    },
    'buraco-negro': {
      id: 'buraco-negro',
      name: 'Buraco Negro',
      simMass: 6.4,
      wellPeak: 196,
      wellSoften: 27,
      physSoftening: 9,
      visualRadius: 21,
      captureFactor: 1.02,
      baseMassDisplay: 10.0,
      massUnit: 'M☉',
      massDecimals: 1,
      surfaceG: Infinity,
      escapeKmS: 299792,
      compactness: 1.8,
      accentColor: '#F59E0B',
      glowColor: 'rgba(245, 158, 11, 0.58)',
      description:
        'Curvatura extrema do espaço-tempo: além do horizonte de eventos, a velocidade de escape supera a da luz (c), e nem fótons conseguem escapar do funil gravitacional.'
    }
  };

  /* ==========================================================================
   * 3. UTILITÁRIOS SEGUROS (INTEGRANDO `window.Gravidade.Physics` + FALLBACKS)
   * ========================================================================== */

  function getPhysicsApi() {
    return (window.Gravidade && window.Gravidade.Physics) || {};
  }

  /**
   * Formatação segura de números em Português do Brasil (pt-BR).
   */
  function formatPtBR(num, decimals) {
    const api = getPhysicsApi();
    if (typeof api.formatPtBR === 'function') {
      return api.formatPtBR(num, decimals);
    }
    if (!Number.isFinite(num)) return '∞';
    const d = typeof decimals === 'number' ? decimals : 2;
    return num.toLocaleString('pt-BR', {
      minimumFractionDigits: d,
      maximumFractionDigits: d
    });
  }

  /**
   * Formata valores muito grandes em notação científica elegante em pt-BR
   * (ex.: 2,0 × 10¹² m/s²).
   */
  function formatScientificPtBR(value, decimals) {
    if (!Number.isFinite(value)) return '→ ∞';
    if (value === 0) return '0';
    const exp = Math.floor(Math.log10(Math.abs(value)));
    const mantissa = value / Math.pow(10, exp);
    const superscripts = {
      '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³',
      '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹'
    };
    const expStr = String(exp)
      .split('')
      .map(function (ch) { return superscripts[ch] || ch; })
      .join('');
    return formatPtBR(mantissa, decimals) + ' × 10' + expStr;
  }

  /**
   * Configura o canvas para telas HiDPI (Retina), limitando DPR a 2 para 60 FPS.
   */
  function setupCanvasHiDPI(canvas) {
    const api = getPhysicsApi();
    if (typeof api.setupHiDPICanvas === 'function') {
      const res = api.setupHiDPICanvas(canvas);
      if (res && res.width > 0 && res.height > 0) {
        return res;
      }
    }
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(280, Math.round(rect.width || canvas.clientWidth || 720));
    const height = Math.max(240, Math.round(rect.height || canvas.clientHeight || 520));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx: ctx, width: width, height: height, dpr: dpr };
  }

  /**
   * Integrador Runge-Kutta de 4ª ordem (RK4) para sistemas de EDOs de 1ª ordem.
   * Utiliza `window.Gravidade.Physics.rk4Step` se disponível, com fallback local exato.
   *
   * Para um estado y = [x, y, vx, vy], avalia quatro inclinações (k1, k2, k3, k4)
   * e combina com pesos (1/6, 2/6, 2/6, 1/6), garantindo erro local O(dt⁵) e alta
   * conservação de energia e momento angular em órbitas fechadas.
   */
  function rk4Step(state, dt, derivFn) {
    const api = getPhysicsApi();
    if (typeof api.rk4Step === 'function') {
      return api.rk4Step(state, dt, derivFn);
    }
    const n = state.length;
    const k1 = derivFn(state);
    const s2 = new Array(n);
    for (let i = 0; i < n; i++) s2[i] = state[i] + 0.5 * dt * k1[i];
    const k2 = derivFn(s2);
    const s3 = new Array(n);
    for (let i = 0; i < n; i++) s3[i] = state[i] + 0.5 * dt * k2[i];
    const k3 = derivFn(s3);
    const s4 = new Array(n);
    for (let i = 0; i < n; i++) s4[i] = state[i] + dt * k3[i];
    const k4 = derivFn(s4);
    const next = new Array(n);
    for (let i = 0; i < n; i++) {
      next[i] = state[i] + (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
    }
    return next;
  }

  function clamp(val, min, max) {
    return val < min ? min : val > max ? max : val;
  }

  /* ==========================================================================
   * 4. TABELAS DE CORES PRÉ-COMPUTADAS (LUT) PARA RENDERIZAÇÃO 60 FPS
   * ========================================================================== */

  const HEAT_BUCKETS = 24;
  const HEATMAP_LUT = [];
  const CYAN_LUT = [];
  const LINE_WIDTH_LUT = [];

  /**
   * Pré-computa gradientes RGBA em 24 faixas de intensidade gravitacional:
   *  - Heatmap ON:  espaço plano (ciano sutil) -> ciano brilhante -> violeta -> âmbar solar -> núcleo dourado
   *  - Heatmap OFF: malha holográfica clássica em Ciano Estelar (#00E5FF) com brilho por profundidade
   */
  function buildColorLuts() {
    // Pontos de controle [t, r, g, b, alpha] do mapa de calor
    const stops = [
      [0.0, 0, 215, 255, 0.17],
      [0.24, 0, 229, 255, 0.44],
      [0.54, 139, 92, 246, 0.78],
      [0.82, 245, 158, 11, 0.94],
      [1.0, 254, 240, 138, 1.0]
    ];

    for (let i = 0; i < HEAT_BUCKETS; i++) {
      const t = i / (HEAT_BUCKETS - 1);

      // Interpolação linear por trechos para o modo Heatmap
      let s0 = stops[0];
      let s1 = stops[stops.length - 1];
      for (let k = 0; k < stops.length - 1; k++) {
        if (t >= stops[k][0] && t <= stops[k + 1][0]) {
          s0 = stops[k];
          s1 = stops[k + 1];
          break;
        }
      }
      const span = s1[0] - s0[0] || 1;
      const u = (t - s0[0]) / span;
      const r = Math.round(s0[1] + (s1[1] - s0[1]) * u);
      const g = Math.round(s0[2] + (s1[2] - s0[2]) * u);
      const b = Math.round(s0[3] + (s1[3] - s0[3]) * u);
      const a = (s0[4] + (s1[4] - s0[4]) * u).toFixed(3);
      HEATMAP_LUT.push('rgba(' + r + ',' + g + ',' + b + ',' + a + ')');

      // Modo holográfico clássico em Ciano Estelar (#00E5FF)
      const cr = Math.round(0 + 135 * Math.pow(t, 2.2));
      const cg = Math.round(215 + 40 * t);
      const cb = 255;
      const ca = (0.18 + 0.72 * Math.pow(t, 0.95)).toFixed(3);
      CYAN_LUT.push('rgba(' + cr + ',' + cg + ',' + cb + ',' + ca + ')');

      // Espessura de linha cresce sutilmente nas paredes íngremes do poço
      LINE_WIDTH_LUT.push(0.85 + 0.85 * Math.pow(t, 1.25));
    }
  }
  buildColorLuts();

  /* ==========================================================================
   * 5. INICIALIZAÇÃO DO LABORATÓRIO
   * ========================================================================== */

  function initSpacetimeLab() {
    const canvas = document.getElementById('spacetime-canvas');
    if (!canvas) return;

    // Captura de referências do DOM (contrato compartilhado)
    const dom = {
      canvas: canvas,
      bodyBtns: Array.prototype.slice.call(document.querySelectorAll('.body-selector-btn')),
      massSlider: document.getElementById('spacetime-mass-slider'),
      massValue: document.getElementById('spacetime-mass-value'),
      modeProbeBtn: document.getElementById('spacetime-mode-probe'),
      modeBodyBtn: document.getElementById('spacetime-mode-body'),
      binaryBtn: document.getElementById('spacetime-binary-btn'),
      demoOrbitBtn: document.getElementById('spacetime-demo-orbit-btn'),
      heatmapToggle: document.getElementById('spacetime-heatmap-toggle'),
      pauseBtn: document.getElementById('spacetime-pause-btn'),
      resetBtn: document.getElementById('spacetime-reset-btn'),
      telBodyName: document.getElementById('tel-body-name'),
      telMass: document.getElementById('tel-mass'),
      telGravity: document.getElementById('tel-gravity'),
      telEscape: document.getElementById('tel-escape'),
      telCurvature: document.getElementById('tel-curvature'),
      telProbesCount: document.getElementById('tel-probes-count'),
      telBodyDesc: document.getElementById('tel-body-desc')
    };

    // Garante interação fluida por toque sem rolar a tela durante o arraste
    canvas.style.touchAction = 'none';

    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    /* ------------------------------------------------------------------------
     * Estado interno da simulação
     * ------------------------------------------------------------------------ */
    let ctx = null;
    let viewW = 720;
    let viewH = 520;
    let viewDpr = 1;
    let camCX = 360;
    let camCY = 215;
    let camScale = 1.0;

    // Cache offscreen para fundo + malha 3D deformada (reconstruído apenas quando os astros/massa mudam)
    const meshCacheCanvas = document.createElement('canvas');
    const meshCacheCtx = meshCacheCanvas.getContext('2d');
    let meshDirty = true;
    let needsRender = true;
    let isVisible = true;
    let rafId = 0;
    let wellMorph = null; // Transição fluida da malha e do astro ao trocar de corpo celeste

    function markMeshDirty() {
      meshDirty = true;
      needsRender = true;
    }

    let selectedBodyId = 'terra';
    let massMultiplier = dom.massSlider ? parseFloat(dom.massSlider.value) || 1.0 : 1.0;
    let interactionMode = 'probe'; // 'probe' | 'body'
    let isBinaryMode = false;
    let binaryAngle = 0.35;
    let binaryOmega = 0.56;
    let binaryRadius = 78;
    let heatmapEnabled = dom.heatmapToggle ? Boolean(dom.heatmapToggle.checked) : true;
    let isPaused = false;

    let simTime = 0;
    let visualTime = 0;
    let probeColorIdx = 0;
    let lastFrameTs = 0;

    // Corpos celestes ativos na malha
    let bodies = [];
    // Sondas orbitais ativas
    let probes = [];
    // Partículas de colisão / captura gravitacional
    let sparks = [];
    // Ondas de impacto na malha
    let shockwaves = [];

    // Partículas de poeira cósmica sutil no fundo do canvas
    const bgStars = [];
    for (let i = 0; i < 42; i++) {
      bgStars.push({
        u: Math.random(),
        v: Math.random(),
        r: 0.6 + Math.random() * 1.15,
        phase: Math.random() * Math.PI * 2,
        tint: i % 5 === 0 ? '0, 229, 255' : i % 7 === 0 ? '167, 139, 250' : '248, 250, 252'
      });
    }

    // Partículas orbitais persistentes do disco de acreção (Buraco Negro)
    const accretionParticles = [];
    for (let i = 0; i < 34; i++) {
      accretionParticles.push({
        radiusFactor: 1.42 + Math.random() * 1.45,
        angle: Math.random() * Math.PI * 2,
        speed: 1.5 + Math.random() * 2.1,
        size: 1.0 + Math.random() * 1.7,
        hue: i % 4 === 0 ? '#A78BFA' : i % 3 === 0 ? '#FEF08A' : '#F59E0B'
      });
    }

    // Estado de interação com mouse / toque (Pointer Events)
    const pointer = {
      active: false,
      pointerId: null,
      hovering: false,
      startSX: 0,
      startSY: 0,
      currSX: 0,
      currSY: 0,
      startWX: 0,
      startWY: 0,
      currWX: 0,
      currWY: 0
    };

    // Buffers tipados reutilizáveis para a malha 3D (zero alocação por frame)
    const gridWX = new Float32Array(TOTAL_VERTS);
    const gridWY = new Float32Array(TOTAL_VERTS);
    const gridWZ = new Float32Array(TOTAL_VERTS);
    const gridSX = new Float32Array(TOTAL_VERTS);
    const gridSY = new Float32Array(TOTAL_VERTS);
    const gridHeat = new Float32Array(TOTAL_VERTS);

    // Pré-preenche as coordenadas lógicas (x, y) fixas da grade
    for (let iy = 0; iy < GRID_SAMPLES; iy++) {
      const wy = -WORLD_HALF + (2 * WORLD_HALF * iy) / (GRID_SAMPLES - 1);
      for (let ix = 0; ix < GRID_SAMPLES; ix++) {
        const wx = -WORLD_HALF + (2 * WORLD_HALF * ix) / (GRID_SAMPLES - 1);
        const idx = iy * GRID_SAMPLES + ix;
        gridWX[idx] = wx;
        gridWY[idx] = wy;
      }
    }

    // Baldes pré-alocados de segmentos [x0, y0, x1, y1, ...] agrupados por cor
    const strokeBuckets = [];
    for (let b = 0; b < HEAT_BUCKETS; b++) {
      strokeBuckets.push([]);
    }

    /* ========================================================================
     * 6. FUNÇÕES DE PROJEÇÃO 3D E INVERSA EXATA
     * ======================================================================== */

    function updateCameraMetrics() {
      const setup = setupCanvasHiDPI(canvas);
      ctx = setup.ctx;
      const nextW = setup.width;
      const nextH = setup.height;
      const nextDpr = setup.dpr || 1;
      const changed = nextW !== viewW || nextH !== viewH || nextDpr !== viewDpr;
      viewW = nextW;
      viewH = nextH;
      viewDpr = nextDpr;

      // Calcula a escala ideal para encaixar tanto a borda frontal da grade quanto
      // o funil máximo de um buraco negro em telas desktop (1440px) e mobile (360px).
      const scaleW = (viewW * 0.91) / 672;
      const scaleH = (viewH * 0.86) / 326;
      camScale = Math.max(0.32, Math.min(scaleW, scaleH));
      camCX = viewW * 0.5;
      camCY = viewH * 0.41;

      if (changed) {
        markMeshDirty();
      }
    }

    /**
     * Projeta um ponto 3D (wx, wy, wz) do espaço-tempo para coordenadas de tela (sx, sy).
     *  - +wx: direita
     *  - +wy: frente (em direção ao observador)
     *  - wz < 0: depressão para baixo no poço gravitacional
     */
    function project3D(wx, wy, wz) {
      const denom = Math.max(240, CAM_DIST - wy * CAM_PERSP_K);
      const p = CAM_DIST / denom;
      return {
        sx: camCX + wx * camScale * p,
        sy: camCY + (wy * CAM_Y_SQUASH - wz) * camScale * p,
        p: p
      };
    }

    /**
     * Inversa analítica exata da projeção no plano orbital plano (z = 0).
     * Permite que cliques e arrastes no canvas apontem com precisão para o ponto
     * correspondente (wx, wy) do espaço físico.
     */
    function unprojectToPlane(sx, sy) {
      const rawDy = (sy - camCY) / (camScale * CAM_Y_SQUASH);
      // Limita o domínio para evitar assíntotas acima do horizonte da câmera
      const maxY = WORLD_HALF * 1.15;
      const minDy = (-maxY * CAM_DIST) / (CAM_DIST + maxY * CAM_PERSP_K);
      const maxDy = (maxY * CAM_DIST) / (CAM_DIST - maxY * CAM_PERSP_K);
      const dy = clamp(rawDy, minDy, maxDy);

      const wy = (dy * CAM_DIST) / (CAM_DIST + dy * CAM_PERSP_K);
      const p = CAM_DIST / Math.max(240, CAM_DIST - wy * CAM_PERSP_K);
      const wx = clamp((sx - camCX) / (camScale * p), -WORLD_HALF * 1.12, WORLD_HALF * 1.12);

      return { x: wx, y: wy };
    }

    /* ========================================================================
     * 7. POTENCIAL GRAVITACIONAL, CURVATURA DA MALHA E FÍSICA RK4
     * ======================================================================== */

    /**
     * Retorna os parâmetros efetivos (massa de simulação, profundidade do poço,
     * suavização e raio visual) de um astro levando em conta seu multiplicador de massa.
     */
    function easeInOutCubic(t) {
      return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    }

    function getBodyEffectiveParams(body) {
      const spec = BODY_SPECS[body.typeId] || BODY_SPECS.terra;
      const mult = body.isPrimary ? massMultiplier : body.localMassMult;
      let simMass = spec.simMass * mult;

      // Profundidade visual cresce de modo sublinear (m^0,42) para que 0,2× achate
      // claramente a malha e 10× aprofunde dramaticamente o funil sem estourar o canvas.
      const depthScale = Math.pow(mult, 0.42);
      let peakDepth = spec.wellPeak * depthScale;
      let soften = spec.wellSoften;

      // Raio visual acompanha levemente o ajuste de massa (raiz cúbica/sexta)
      const radiusScale = Math.pow(mult, 0.14);
      let visualRadius = spec.visualRadius * radiusScale;

      if (body.isPrimary && wellMorph && wellMorph.progress < 1) {
        const e = easeInOutCubic(wellMorph.progress);
        peakDepth = wellMorph.fromPeak + (peakDepth - wellMorph.fromPeak) * e;
        soften = wellMorph.fromSoften + (soften - wellMorph.fromSoften) * e;
        visualRadius = wellMorph.fromRadius + (visualRadius - wellMorph.fromRadius) * e;
        simMass = wellMorph.fromSimMass + (simMass - wellMorph.fromSimMass) * e;
      }

      const depthConst = peakDepth * soften;
      const captureRadius = visualRadius * spec.captureFactor;

      return {
        spec: spec,
        mult: mult,
        simMass: simMass,
        peakDepth: peakDepth,
        soften: soften,
        depthConst: depthConst,
        physSoftening: spec.physSoftening,
        visualRadius: visualRadius,
        captureRadius: captureRadius
      };
    }

    /**
     * Calcula a depressão vertical z(x, y) da malha do espaço-tempo pela superposição
     * dos poços gravitacionais de TODOS os astros ativos:
     *
     *     z_bruto(x, y) = Σ [ profundidade_i / sqrt(r_i² + suavizacao_i²) ]
     *     z(x, y)       = -MAX_WELL_DEPTH · tanh(z_bruto / MAX_WELL_DEPTH)
     *
     * A função tanh garante suavidade infinita (C∞) e impede que buracos negros em
     * 10× ou múltiplos astros sobrepostos escapem dos limites verticais do canvas.
     */
    function sampleSpacetimeZ(x, y) {
      let rawDepth = 0;
      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        const eff = b._eff;
        const dx = x - b.x;
        const dy = y - b.y;
        const dist = Math.sqrt(dx * dx + dy * dy + eff.soften * eff.soften);
        rawDepth += eff.depthConst / dist;
      }
      return -MAX_WELL_DEPTH * Math.tanh(rawDepth / MAX_WELL_DEPTH);
    }

    /**
     * Calcula simultaneamente a depressão z(x, y) e a intensidade local do campo
     * gravitacional (combinando profundidade do potencial + gradiente espacial |∇z|)
     * para colorir o mapa de calor da malha com fidelidade física.
     */
    function sampleSpacetimeField(x, y) {
      let rawDepth = 0;
      let gx = 0;
      let gy = 0;

      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        const eff = b._eff;
        const dx = x - b.x;
        const dy = y - b.y;
        const r2s2 = dx * dx + dy * dy + eff.soften * eff.soften;
        const invR = 1 / Math.sqrt(r2s2);
        const pot = eff.depthConst * invR;
        rawDepth += pot;

        // Derivada espacial do poço: ∇(depth / sqrt(r² + s²)) ~ campo gravitacional local
        const gradFactor = pot * invR * invR;
        gx += dx * gradFactor;
        gy += dy * gradFactor;
      }

      const z = -MAX_WELL_DEPTH * Math.tanh(rawDepth / MAX_WELL_DEPTH);
      const slopeMag = Math.sqrt(gx * gx + gy * gy);

      // Normaliza a intensidade térmica no intervalo [0, 1]
      const depthNorm = Math.min(1, Math.abs(z) / 145);
      const slopeNorm = Math.min(1, slopeMag / 1.95);
      const heat = clamp(depthNorm * 0.64 + slopeNorm * 0.56, 0, 1);

      return { z: z, heat: heat };
    }

    /**
     * Atualiza o cache `_eff` de todos os astros antes de cada quadro físico/visual.
     */
    function refreshBodiesCache() {
      for (let i = 0; i < bodies.length; i++) {
        bodies[i]._eff = getBodyEffectiveParams(bodies[i]);
      }
    }

    /**
     * Calcula a aceleração gravitacional resultante a(x, y) sobre uma sonda de teste
     * segundo a Lei da Gravitação Universal somada sobre todos os astros ativos:
     *
     *     a = Σ [ -G_sim · M_i · r_vec / (r² + ε²)^(3/2) ]
     *
     * O termo de suavização ε (muito menor que o raio de captura) evita divisões por
     * zero sem alterar a lei do inverso do quadrado nas regiões orbitais válidas.
     */
    function computeAcceleration(px, py) {
      let ax = 0;
      let ay = 0;

      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        const eff = b._eff;
        const dx = b.x - px;
        const dy = b.y - py;
        const r2 = dx * dx + dy * dy;
        const eps = eff.physSoftening;
        const denom = Math.pow(r2 + eps * eps, 1.5);
        const factor = (G_SIM * eff.simMass) / denom;
        ax += dx * factor;
        ay += dy * factor;
      }

      return { ax: ax, ay: ay };
    }

    /**
     * Função de derivadas do espaço de fase [x, y, vx, vy] -> [vx, vy, ax, ay]
     * utilizada pelo integrador Runge-Kutta de 4ª ordem (RK4).
     */
    function probeDerivatives(state) {
      const acc = computeAcceleration(state[0], state[1]);
      return [state[2], state[3], acc.ax, acc.ay];
    }

    /**
     * Calcula a velocidade orbital circular exata em (px, py):
     *   - Para 1 astro: equilíbrio centrípeto exato compatível com o termo ε:
     *         v² / r = G_sim · M · r / (r² + ε²)^(3/2)
     *         => v_circ = sqrt( G_sim · M · r² / (r² + ε²)^(3/2) )
     *   - Para múltiplos astros / binário: utiliza o centro de massa (baricentro)
     *     e a massa total para órbitas externas, ou o astro mais próximo se estiver perto dele.
     */
    function computeCircularVelocityAt(px, py, clockwise) {
      if (bodies.length === 0) return { vx: 0, vy: 0, speed: 0 };

      let cx = 0;
      let cy = 0;
      let totalMass = 0;
      let eps = 10;

      // Se há múltiplos astros, verifica se a sonda está próxima de um astro específico
      // ou suficientemente distante para orbitar o baricentro do sistema.
      let nearest = bodies[0];
      let nearestDist = Infinity;
      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        const d = Math.hypot(px - b.x, py - b.y);
        if (d < nearestDist) {
          nearestDist = d;
          nearest = b;
        }
        totalMass += b._eff.simMass;
        cx += b.x * b._eff.simMass;
        cy += b.y * b._eff.simMass;
      }
      cx /= totalMass || 1;
      cy /= totalMass || 1;

      const distToBary = Math.hypot(px - cx, py - cy);
      let refX = cx;
      let refY = cy;
      let refMass = totalMass;

      if (bodies.length === 1) {
        refX = bodies[0].x;
        refY = bodies[0].y;
        refMass = bodies[0]._eff.simMass;
        eps = bodies[0]._eff.physSoftening;
      } else if (!isBinaryMode && nearestDist < distToBary * 0.65 && nearestDist < 120) {
        refX = nearest.x;
        refY = nearest.y;
        refMass = nearest._eff.simMass;
        eps = nearest._eff.physSoftening;
      } else {
        eps = 12;
      }

      const rx = px - refX;
      const ry = py - refY;
      const r = Math.max(24, Math.hypot(rx, ry));
      const vCirc = Math.sqrt((G_SIM * refMass * r * r) / Math.pow(r * r + eps * eps, 1.5));

      // Vetor unitário tangencial perpendicular ao raio (anti-horário por padrão)
      const dir = clockwise ? -1 : 1;
      const tx = (-ry / r) * dir;
      const ty = (rx / r) * dir;

      return {
        vx: tx * vCirc,
        vy: ty * vCirc,
        speed: vCirc
      };
    }

    /**
     * Simula ~44 passos RK4 adiante (sem alterar o estado real) para desenhar
     * uma prévia pontilhada da órbita enquanto o usuário arrasta para mirar.
     */
    function computeOrbitPreview(x0, y0, vx0, vy0) {
      const pts = [];
      let state = [x0, y0, vx0, vy0];
      const stepDt = 0.022;
      const totalSteps = 44;

      for (let s = 0; s < totalSteps; s++) {
        // Dois sub-passos RK4 por ponto de prévia para alta precisão perto do poço
        state = rk4Step(state, stepDt * 0.5, probeDerivatives);
        state = rk4Step(state, stepDt * 0.5, probeDerivatives);

        const px = state[0];
        const py = state[1];

        // Interrompe a prévia se atingir algum astro ou sair demais do espaço visível
        let collided = false;
        for (let i = 0; i < bodies.length; i++) {
          const b = bodies[i];
          const d = Math.hypot(px - b.x, py - b.y);
          if (d < b._eff.captureRadius * 0.95) {
            collided = true;
            break;
          }
        }
        pts.push({ x: px, y: py, collided: collided });
        if (collided || Math.abs(px) > WORLD_HALF * 1.75 || Math.abs(py) > WORLD_HALF * 1.75) {
          break;
        }
      }
      return pts;
    }

    /* ========================================================================
     * 8. GERENCIAMENTO DE ASTROS, SONDAS E CENÁRIOS PREDEFINIDOS
     * ======================================================================== */

    function createBody(typeId, x, y, isPrimary) {
      return {
        typeId: BODY_SPECS[typeId] ? typeId : 'terra',
        x: x,
        y: y,
        isPrimary: Boolean(isPrimary),
        localMassMult: 1.0,
        phase: Math.random() * Math.PI * 2,
        _eff: null
      };
    }

    function createTrailPoint(x, y) {
      const wz = sampleSpacetimeZ(x, y) + 4.5;
      const proj = project3D(x, y, wz);
      return { x: x, y: y, sx: proj.sx, sy: proj.sy };
    }

    function spawnProbe(x, y, vx, vy, customColor) {
      if (probes.length >= MAX_PROBES) {
        probes.shift();
      }
      const color = customColor || PROBE_PALETTE[probeColorIdx % PROBE_PALETTE.length];
      probeColorIdx++;

      probes.push({
        x: x,
        y: y,
        vx: vx,
        vy: vy,
        color: color,
        trail: [createTrailPoint(x, y)],
        trailProjDirty: false,
        trailDistAccum: 0,
        age: 0
      });
      needsRender = true;
      updateTelemetry();
    }

    function spawnImpactBurst(wx, wy, wz, probeColor, bodyColor) {
      const count = 20;
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.3;
        const speed = 35 + Math.random() * 115;
        sparks.push({
          x: wx,
          y: wy,
          z: wz,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          vz: 20 + Math.random() * 65,
          life: 1.0,
          decay: 1.45 + Math.random() * 1.1,
          size: 1.5 + Math.random() * 2.2,
          color: i % 2 === 0 ? probeColor : bodyColor
        });
      }
      shockwaves.push({
        x: wx,
        y: wy,
        radius: 6,
        maxRadius: 46,
        life: 1.0,
        color: probeColor
      });
    }

    /**
     * Configura um único astro centralizado com o tipo selecionado.
     */
    function setSingleBodyScene(bodyId, launchInitialOrbits, animateMorph) {
      const nextId = BODY_SPECS[bodyId] ? bodyId : 'terra';
      const prevBody = bodies[0];
      const shouldMorph =
        Boolean(animateMorph) &&
        !prefersReducedMotion &&
        prevBody &&
        prevBody._eff &&
        (prevBody.typeId !== nextId || isBinaryMode);

      if (shouldMorph) {
        wellMorph = {
          fromTypeId: prevBody.typeId,
          fromPeak: prevBody._eff.peakDepth,
          fromSoften: prevBody._eff.soften,
          fromRadius: prevBody._eff.visualRadius,
          fromSimMass: prevBody._eff.simMass,
          progress: 0,
          duration: 0.48
        };
      } else {
        wellMorph = null;
      }

      selectedBodyId = nextId;
      isBinaryMode = false;
      bodies = [createBody(selectedBodyId, 0, 0, true)];
      refreshBodiesCache();
      sparks = [];
      shockwaves = [];
      markMeshDirty();

      if (launchInitialOrbits) {
        probes = [];
        launchStableOrbits(2);
      }

      syncUiControls();
      updateTelemetry();
    }

    /**
     * Lança sondas em órbitas circulares matematicamente estáveis em raios distintos.
     */
    function launchStableOrbits(count) {
      refreshBodiesCache();
      const num = count || 3;

      // Mantém a cena limpa quando o usuário aciona o botão de demonstração
      if (probes.length > MAX_PROBES - num) {
        probes = probes.slice(probes.length - (MAX_PROBES - num));
      }

      if (isBinaryMode && bodies.length >= 2) {
        // Órbitas circumbinárias estáveis ao redor dos dois astros
        const radii = num === 2 ? [175, 222] : [168, 202, 236];
        for (let i = 0; i < radii.length; i++) {
          const angle = i * ((Math.PI * 2) / radii.length) + 0.4;
          const px = Math.cos(angle) * radii[i];
          const py = Math.sin(angle) * radii[i];
          const orb = computeCircularVelocityAt(px, py, false);
          spawnProbe(px, py, orb.vx, orb.vy);
        }
        return;
      }

      const primary = bodies[0] || createBody(selectedBodyId, 0, 0, true);
      const minSafeR = Math.max(76, primary._eff.visualRadius * 2.55 + 32);
      const radiiList =
        num === 2
          ? [Math.max(minSafeR, 118), Math.min(224, Math.max(minSafeR + 68, 186))]
          : [
              Math.max(minSafeR, 102),
              Math.min(182, Math.max(minSafeR + 52, 152)),
              Math.min(230, Math.max(minSafeR + 102, 204))
            ];

      for (let i = 0; i < radiiList.length; i++) {
        const r = radiiList[i];
        const angle = -0.35 + i * 2.15;
        const px = primary.x + Math.cos(angle) * r;
        const py = primary.y + Math.sin(angle) * r;
        const orb = computeCircularVelocityAt(px, py, false);
        spawnProbe(px, py, orb.vx, orb.vy);
      }
    }

    /**
     * Ativa o modo Sistema Binário: dois astros massivos orbitando seu baricentro
     * comum, gerando dois poços gravitacionais dinâmicos + sondas dançando entre eles.
     */
    function activateBinarySystem() {
      wellMorph = null;
      isBinaryMode = true;
      binaryAngle = 0.32;
      binaryRadius = 78;

      // Se o astro atual for compacto/extremo (Buraco Negro ou Estrela de Nêutrons),
      // cria um par binário desse mesmo tipo; caso contrário, cria um par estelar luminoso!
      const pairType =
        selectedBodyId === 'buraco-negro' || selectedBodyId === 'estrela-neutrons'
          ? selectedBodyId
          : 'sol';

      const b1 = createBody(pairType, Math.cos(binaryAngle) * binaryRadius, Math.sin(binaryAngle) * binaryRadius, true);
      const b2 = createBody(pairType, -Math.cos(binaryAngle) * binaryRadius, -Math.sin(binaryAngle) * binaryRadius, true);
      // Leve assimetria visual/dinâmica no segundo astro para ficar ainda mais interessante
      b2.localMassMult = 0.85;

      bodies = [b1, b2];
      refreshBodiesCache();
      markMeshDirty();

      probes = [];
      sparks = [];
      shockwaves = [];

      // 1) Duas sondas circumbinárias externas estáveis
      const outerRadii = [182, 224];
      for (let i = 0; i < outerRadii.length; i++) {
        const a = 0.55 + i * Math.PI;
        const px = Math.cos(a) * outerRadii[i];
        const py = Math.sin(a) * outerRadii[i];
        const orb = computeCircularVelocityAt(px, py, false);
        spawnProbe(px, py, orb.vx, orb.vy);
      }

      // 2) Uma sonda dinâmica cruzando a região entre os dois poços (trajetória complexa)
      const midOrb = computeCircularVelocityAt(0, 148, false);
      spawnProbe(0, 148, midOrb.vx * 0.82, midOrb.vy * 0.82);

      // Mantém o modo de lançar sondas ativo para facilitar testes no sistema binário
      interactionMode = 'probe';
      syncUiControls();
      updateTelemetry();
    }

    /**
     * Adiciona um novo astro secundário na posição clicada (até MAX_BODIES = 4).
     */
    function addExtraBodyAt(wx, wy) {
      const clampedX = clamp(wx, -WORLD_HALF * 0.78, WORLD_HALF * 0.78);
      const clampedY = clamp(wy, -WORLD_HALF * 0.78, WORLD_HALF * 0.78);

      // Evita sobreposição exata em cima de um astro existente
      for (let i = 0; i < bodies.length; i++) {
        const dist = Math.hypot(clampedX - bodies[i].x, clampedY - bodies[i].y);
        if (dist < 42) {
          return;
        }
      }

      // Ao adicionar manualmente, desativa a rotação automática binária para manter os astros fixos
      isBinaryMode = false;

      if (bodies.length >= MAX_BODIES) {
        // Substitui o astro secundário mais antigo preservando o astro principal (índice 0)
        bodies.splice(1, 1);
      }

      const newBody = createBody(selectedBodyId, clampedX, clampedY, false);
      newBody.localMassMult = 0.85;
      bodies.push(newBody);
      refreshBodiesCache();
      markMeshDirty();

      // Pulso visual suave indicando a formação do novo poço gravitacional
      const spec = BODY_SPECS[selectedBodyId] || BODY_SPECS.terra;
      shockwaves.push({
        x: clampedX,
        y: clampedY,
        radius: 10,
        maxRadius: 68,
        life: 1.0,
        color: spec.accentColor
      });

      syncUiControls();
      updateTelemetry();
    }

    /**
     * Reseta completamente o laboratório para o estado limpo do astro selecionado.
     */
    function resetSimulation() {
      massMultiplier = 1.0;
      if (dom.massSlider) {
        dom.massSlider.value = '1.0';
      }
      interactionMode = 'probe';
      isPaused = false;
      setSingleBodyScene(selectedBodyId, true);
    }

    /* ========================================================================
     * 9. TELEMETRIA EM TEMPO REAL E SINCRONIZAÇÃO DE CONTROLES
     * ======================================================================== */

    function syncUiControls() {
      // Botões seletores de astros
      dom.bodyBtns.forEach(function (btn) {
        const active = !isBinaryMode && btn.getAttribute('data-body') === selectedBodyId;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });

      // Botões de modo de interação
      if (dom.modeProbeBtn) {
        const active = interactionMode === 'probe';
        dom.modeProbeBtn.classList.toggle('is-active', active);
        dom.modeProbeBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
      }
      if (dom.modeBodyBtn) {
        const active = interactionMode === 'body';
        dom.modeBodyBtn.classList.toggle('is-active', active);
        dom.modeBodyBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
      }
      if (dom.binaryBtn) {
        dom.binaryBtn.classList.toggle('is-active', isBinaryMode);
        dom.binaryBtn.setAttribute('aria-pressed', isBinaryMode ? 'true' : 'false');
      }

      // Botão Pausar / Retomar
      if (dom.pauseBtn) {
        dom.pauseBtn.textContent = isPaused ? 'Retomar' : 'Pausar';
        dom.pauseBtn.classList.toggle('is-active', isPaused);
      }

      // Leitura do multiplicador de massa
      if (dom.massValue) {
        dom.massValue.textContent = formatPtBR(massMultiplier, 1) + '×';
      }

      // Cursor contextual no canvas
      canvas.style.cursor = interactionMode === 'body' ? 'cell' : 'crosshair';
    }

    function computeCurvatureLabel(spec, mult) {
      if (spec.id === 'buraco-negro') {
        return mult >= 3 ? 'Singularidade Profunda (Horizonte Ampliado)' : 'Extrema · Horizonte de Eventos';
      }
      if (spec.id === 'estrela-neutrons') {
        return mult >= 2.2 ? 'Relativística Crítica (Quase Colapso)' : 'Extrema · Funil Hiperdenso';
      }
      const score = spec.simMass * mult * spec.compactness;
      if (score < 0.28) return 'Suave · Depressão Rasa';
      if (score < 0.85) return 'Moderada · Poço Planetário';
      if (score < 2.2) return 'Forte · Poço Profundo';
      if (score < 5.5) return 'Intensa · Vale Estelar';
      return 'Muito Intensa · Curvatura Severa';
    }

    function updateTelemetry() {
      const api = getPhysicsApi();
      const catalog = api.CELESTIAL_BODIES || {};
      const primary = bodies[0];
      const spec = BODY_SPECS[primary ? primary.typeId : selectedBodyId] || BODY_SPECS.terra;
      const physBody = catalog[spec.id] || null;
      const k = massMultiplier;
      const isUnitMass = Math.abs(k - 1.0) < 0.001;
      const bodyName = physBody && physBody.name ? physBody.name : spec.name;

      // Nome do astro / sistema
      if (dom.telBodyName) {
        if (isBinaryMode) {
          dom.telBodyName.textContent = 'Sistema Binário (' + bodyName + ')';
        } else if (bodies.length > 1) {
          dom.telBodyName.textContent =
            bodyName + ' (+' + (bodies.length - 1) + ' ' + (bodies.length === 2 ? 'astro' : 'astros') + ')';
        } else {
          dom.telBodyName.textContent = bodyName;
        }
      }

      // Massa escalada em tempo real (M' = k · M0)
      if (dom.telMass) {
        if (isUnitMass && !isBinaryMode && physBody && physBody.relativeMassLabel) {
          dom.telMass.textContent = physBody.relativeMassLabel;
        } else {
          const scaledMass = spec.baseMassDisplay * k * (isBinaryMode ? 2 : 1);
          const dec = scaledMass >= 100 ? 0 : scaledMass >= 10 ? 1 : spec.massDecimals;
          dom.telMass.textContent = formatPtBR(scaledMass, dec) + ' ' + spec.massUnit;
        }
      }

      // Gravidade superficial (g = G·M / R², portanto escala linearmente com k para R fixo)
      if (dom.telGravity) {
        if (isUnitMass && !isBinaryMode && physBody && physBody.surfaceGLabel) {
          dom.telGravity.textContent = physBody.surfaceGLabel;
        } else if (spec.id === 'buraco-negro') {
          dom.telGravity.textContent = 'Extrema (Horizonte de Eventos)';
        } else if (spec.surfaceG >= 1e6) {
          dom.telGravity.textContent = formatScientificPtBR(spec.surfaceG * k, 1) + ' m/s²';
        } else {
          const gVal = spec.surfaceG * k;
          const gRatio = gVal / (api.EARTH_G0 || 9.81);
          const dec = gVal >= 100 ? 1 : 2;
          dom.telGravity.textContent =
            formatPtBR(gVal, dec) + ' m/s² (' + formatPtBR(gRatio, gRatio >= 10 ? 1 : 2) + ' g)';
        }
      }

      // Velocidade de escape (v_esc = sqrt(2·G·M / R), escala com sqrt(k))
      if (dom.telEscape) {
        if (isUnitMass && !isBinaryMode && physBody && physBody.escapeLabel) {
          dom.telEscape.textContent = physBody.escapeLabel;
        } else if (spec.id === 'buraco-negro') {
          dom.telEscape.textContent = '≥ 299.792 km/s (Luz não escapa)';
        } else {
          const vEsc = spec.escapeKmS * Math.sqrt(k);
          if (vEsc >= 299792) {
            dom.telEscape.textContent = '≥ c (colapso relativístico)';
          } else if (vEsc >= 1000) {
            dom.telEscape.textContent = formatPtBR(vEsc, 0) + ' km/s';
          } else {
            dom.telEscape.textContent = formatPtBR(vEsc, vEsc >= 100 ? 1 : 2) + ' km/s';
          }
        }
      }

      // Grau de curvatura do espaço-tempo
      if (dom.telCurvature) {
        if (isBinaryMode) {
          dom.telCurvature.textContent = 'Poço Duplo Dinâmico';
        } else if (isUnitMass && physBody && physBody.curvatureLabel) {
          dom.telCurvature.textContent = physBody.curvatureLabel;
        } else {
          dom.telCurvature.textContent = computeCurvatureLabel(spec, k);
        }
      }

      // Contagem de sondas (e astros se houver mais de 1)
      if (dom.telProbesCount) {
        const pCount = probes.length;
        dom.telProbesCount.textContent =
          bodies.length > 1 ? pCount + ' · ' + bodies.length + ' astros' : String(pCount);
      }

      // Descrição didática
      if (dom.telBodyDesc) {
        if (isBinaryMode) {
          dom.telBodyDesc.textContent =
            'Dois astros massivos orbitam o centro de massa comum, deformando continuamente a malha em um poço duplo onde sondas podem executar órbitas externas ou complexas entre os funis.';
        } else if (bodies.length > 1) {
          dom.telBodyDesc.textContent =
            'Múltiplos poços gravitacionais se somam no espaço-tempo! Observe como as sondas aceleram e desviam ao cruzar os vales gravitacionais combinados.';
        } else {
          dom.telBodyDesc.textContent =
            physBody && physBody.description ? physBody.description : spec.description;
        }
      }
    }

    /* ========================================================================
     * 10. PASSO DE FÍSICA (RK4 COM SUB-PASSOS ADAPTATIVOS)
     * ======================================================================== */

    function stepPhysics(dt) {
      refreshBodiesCache();

      // Atualiza o movimento orbital do Sistema Binário em torno do baricentro (0, 0)
      if (isBinaryMode && bodies.length >= 2) {
        // Velocidade angular do par binário acompanha sqrt(massMultiplier) pela 3ª Lei de Kepler
        const effectiveOmega = binaryOmega * Math.sqrt(Math.max(0.25, massMultiplier));
        binaryAngle += effectiveOmega * dt;
        const cosA = Math.cos(binaryAngle);
        const sinA = Math.sin(binaryAngle);
        bodies[0].x = cosA * binaryRadius;
        bodies[0].y = sinA * binaryRadius;
        bodies[1].x = -cosA * binaryRadius;
        bodies[1].y = -sinA * binaryRadius;
        meshDirty = true;
      }

      // Determina sub-passos RK4 adaptativos conforme a maior massa ativa
      // (garante órbitas ultra-estáveis mesmo em Buraco Negro a 10× de massa)
      let maxSimMass = 1;
      for (let i = 0; i < bodies.length; i++) {
        if (bodies[i]._eff.simMass > maxSimMass) {
          maxSimMass = bodies[i]._eff.simMass;
        }
      }
      const subSteps = maxSimMass > 15 ? 10 : maxSimMass > 5 ? 8 : 6;
      const subDt = dt / subSteps;

      let probesChanged = false;

      // Integra cada sonda via RK4
      for (let pIdx = probes.length - 1; pIdx >= 0; pIdx--) {
        const probe = probes[pIdx];
        let state = [probe.x, probe.y, probe.vx, probe.vy];
        let captured = false;

        for (let s = 0; s < subSteps; s++) {
          state = rk4Step(state, subDt, probeDerivatives);

          // Verifica captura gravitacional / horizonte de eventos em todos os astros
          for (let bIdx = 0; bIdx < bodies.length; bIdx++) {
            const b = bodies[bIdx];
            const dist = Math.hypot(state[0] - b.x, state[1] - b.y);
            if (dist < b._eff.captureRadius) {
              const hitZ = sampleSpacetimeZ(state[0], state[1]);
              spawnImpactBurst(state[0], state[1], hitZ, probe.color.stroke, b._eff.spec.accentColor);
              captured = true;
              break;
            }
          }
          if (captured) break;
        }

        if (captured) {
          probes.splice(pIdx, 1);
          probesChanged = true;
          continue;
        }

        const movedDist = Math.hypot(state[0] - probe.x, state[1] - probe.y);
        probe.x = state[0];
        probe.y = state[1];
        probe.vx = state[2];
        probe.vy = state[3];
        probe.age += dt;
        probe.trailDistAccum += movedDist;

        // Amostra novos pontos de rastro por distância percorrida para curvas sempre suaves
        if (probe.trailDistAccum >= 3.2) {
          probe.trail.push(createTrailPoint(probe.x, probe.y));
          probe.trailDistAccum = 0;
          if (probe.trail.length > MAX_TRAIL_POINTS) {
            probe.trail.shift();
          }
        }

        // Remove sondas que escaparam definitivamente para muito longe do laboratório
        const distFromOrigin = Math.hypot(probe.x, probe.y);
        const radialOutward = probe.x * probe.vx + probe.y * probe.vy > 0;
        if (distFromOrigin > WORLD_HALF * 3.5 && radialOutward) {
          probes.splice(pIdx, 1);
          probesChanged = true;
        }
      }

      if (probesChanged) {
        updateTelemetry();
      }

      // Atualiza partículas de impacto (faíscas 3D)
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.z += sp.vz * dt;
        sp.vx *= Math.pow(0.22, dt);
        sp.vy *= Math.pow(0.22, dt);
        sp.vz -= 120 * dt;
        sp.life -= sp.decay * dt;
        if (sp.life <= 0) {
          sparks.splice(i, 1);
        }
      }

      // Atualiza ondas de impacto na malha
      for (let i = shockwaves.length - 1; i >= 0; i--) {
        const sw = shockwaves[i];
        sw.life -= dt * 1.85;
        sw.radius = sw.maxRadius * (1 - Math.pow(Math.max(0, sw.life), 2));
        if (sw.life <= 0) {
          shockwaves.splice(i, 1);
        }
      }
    }

    /* ========================================================================
     * 11. RENDERIZAÇÃO 3D DA MALHA DO ESPAÇO-TEMPO (OTIMIZADA POR BUCKETS)
     * ======================================================================== */

    function renderBackgroundTo(targetCtx) {
      // Fundo cósmico profundo com leve brilho nebular central
      const bgGrad = targetCtx.createRadialGradient(
        camCX,
        camCY + 16,
        12,
        camCX,
        camCY + 16,
        Math.max(viewW, viewH) * 0.78
      );
      bgGrad.addColorStop(0, '#0D1433');
      bgGrad.addColorStop(0.55, '#070B1C');
      bgGrad.addColorStop(1, '#03050C');
      targetCtx.fillStyle = bgGrad;
      targetCtx.fillRect(0, 0, viewW, viewH);

      // Estrelas sutis de fundo dentro da moldura do laboratório (estáticas no cache)
      for (let i = 0; i < bgStars.length; i++) {
        const st = bgStars[i];
        const alpha = 0.35 + 0.25 * Math.sin(st.phase);
        targetCtx.fillStyle = 'rgba(' + st.tint + ',' + alpha.toFixed(3) + ')';
        targetCtx.beginPath();
        targetCtx.arc(st.u * viewW, st.v * viewH, st.r, 0, Math.PI * 2);
        targetCtx.fill();
      }
    }

    function renderSpacetimeMeshTo(targetCtx) {
      // 1) Calcula z(x, y), intensidade térmica e projeção 3D para todos os vértices da malha
      for (let i = 0; i < TOTAL_VERTS; i++) {
        const wx = gridWX[i];
        const wy = gridWY[i];
        const field = sampleSpacetimeField(wx, wy);
        gridWZ[i] = field.z;
        gridHeat[i] = field.heat;

        const proj = project3D(wx, wy, field.z);
        gridSX[i] = proj.sx;
        gridSY[i] = proj.sy;
      }

      // 2) Brilho sutil sob o fundo de cada poço gravitacional para realçar a profundidade 3D
      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        const eff = b._eff;
        const wellZ = sampleSpacetimeZ(b.x, b.y);
        const wellProj = project3D(b.x, b.y, wellZ);
        const glowR = (eff.soften * 1.45 + Math.abs(wellZ) * 0.42) * camScale * wellProj.p;
        const glowGrad = targetCtx.createRadialGradient(
          wellProj.sx,
          wellProj.sy,
          2,
          wellProj.sx,
          wellProj.sy,
          Math.max(18, glowR)
        );
        if (heatmapEnabled) {
          glowGrad.addColorStop(0, 'rgba(245, 158, 11, 0.20)');
          glowGrad.addColorStop(0.42, 'rgba(139, 92, 246, 0.14)');
          glowGrad.addColorStop(1, 'rgba(0, 229, 255, 0)');
        } else {
          glowGrad.addColorStop(0, 'rgba(0, 229, 255, 0.22)');
          glowGrad.addColorStop(0.5, 'rgba(0, 229, 255, 0.08)');
          glowGrad.addColorStop(1, 'rgba(0, 229, 255, 0)');
        }
        targetCtx.fillStyle = glowGrad;
        targetCtx.beginPath();
        targetCtx.arc(wellProj.sx, wellProj.sy, Math.max(18, glowR), 0, Math.PI * 2);
        targetCtx.fill();
      }

      // 3) Limpa os baldes de cor reutilizáveis
      for (let b = 0; b < HEAT_BUCKETS; b++) {
        strokeBuckets[b].length = 0;
      }

      // 4) Agrupa todos os segmentos horizontais (linhas de Y constante) por faixa de intensidade
      for (let iy = 0; iy < GRID_SAMPLES; iy += GRID_STEP_LINES) {
        const rowOffset = iy * GRID_SAMPLES;
        for (let ix = 0; ix < GRID_SAMPLES - 1; ix++) {
          const i0 = rowOffset + ix;
          const i1 = i0 + 1;
          const avgHeat = 0.5 * (gridHeat[i0] + gridHeat[i1]);
          const bucketIdx = Math.min(HEAT_BUCKETS - 1, Math.floor(avgHeat * (HEAT_BUCKETS - 1) + 0.5));
          const bucket = strokeBuckets[bucketIdx];
          bucket.push(gridSX[i0], gridSY[i0], gridSX[i1], gridSY[i1]);
        }
      }

      // 5) Agrupa todos os segmentos longitudinais (linhas de X constante) por faixa de intensidade
      for (let ix = 0; ix < GRID_SAMPLES; ix += GRID_STEP_LINES) {
        for (let iy = 0; iy < GRID_SAMPLES - 1; iy++) {
          const i0 = iy * GRID_SAMPLES + ix;
          const i1 = i0 + GRID_SAMPLES;
          const avgHeat = 0.5 * (gridHeat[i0] + gridHeat[i1]);
          const bucketIdx = Math.min(HEAT_BUCKETS - 1, Math.floor(avgHeat * (HEAT_BUCKETS - 1) + 0.5));
          const bucket = strokeBuckets[bucketIdx];
          bucket.push(gridSX[i0], gridSY[i0], gridSX[i1], gridSY[i1]);
        }
      }

      // 6) Desenha todos os segmentos em apenas ~24 chamadas `ctx.stroke()` (ultraveloz!)
      const activeLut = heatmapEnabled ? HEATMAP_LUT : CYAN_LUT;
      targetCtx.lineCap = 'round';
      for (let b = 0; b < HEAT_BUCKETS; b++) {
        const segs = strokeBuckets[b];
        if (segs.length === 0) continue;
        targetCtx.beginPath();
        targetCtx.strokeStyle = activeLut[b];
        targetCtx.lineWidth = LINE_WIDTH_LUT[b];
        for (let k = 0; k < segs.length; k += 4) {
          targetCtx.moveTo(segs[k], segs[k + 1]);
          targetCtx.lineTo(segs[k + 2], segs[k + 3]);
        }
        targetCtx.stroke();
      }

      // 7) Contorno luminoso sutil nas bordas externas da malha para enquadramento espacial
      targetCtx.beginPath();
      const c00 = project3D(-WORLD_HALF, -WORLD_HALF, gridWZ[0]);
      const c10 = project3D(WORLD_HALF, -WORLD_HALF, gridWZ[GRID_SAMPLES - 1]);
      const c11 = project3D(WORLD_HALF, WORLD_HALF, gridWZ[TOTAL_VERTS - 1]);
      const c01 = project3D(-WORLD_HALF, WORLD_HALF, gridWZ[TOTAL_VERTS - GRID_SAMPLES]);
      targetCtx.moveTo(c00.sx, c00.sy);
      targetCtx.lineTo(c10.sx, c10.sy);
      targetCtx.lineTo(c11.sx, c11.sy);
      targetCtx.lineTo(c01.sx, c01.sy);
      targetCtx.closePath();
      targetCtx.strokeStyle = 'rgba(0, 229, 255, 0.24)';
      targetCtx.lineWidth = 1.1;
      targetCtx.stroke();
    }

    function ensureMeshCache() {
      if (!meshCacheCtx) {
        renderBackgroundTo(ctx);
        renderSpacetimeMeshTo(ctx);
        return false;
      }

      const targetW = Math.max(1, Math.round(viewW * viewDpr));
      const targetH = Math.max(1, Math.round(viewH * viewDpr));
      if (meshCacheCanvas.width !== targetW || meshCacheCanvas.height !== targetH) {
        meshCacheCanvas.width = targetW;
        meshCacheCanvas.height = targetH;
        meshDirty = true;
      }

      if (meshDirty) {
        meshCacheCtx.setTransform(viewDpr, 0, 0, viewDpr, 0, 0);
        renderBackgroundTo(meshCacheCtx);
        renderSpacetimeMeshTo(meshCacheCtx);
        for (let i = 0; i < probes.length; i++) {
          probes[i].trailProjDirty = true;
        }
        meshDirty = false;
      }
      return true;
    }

    /* ========================================================================
     * 12. RENDERIZAÇÃO PROCEDURAL DOS 6 ASTROS (ZERO IMAGENS EXTERNAS)
     * ======================================================================== */

    /**
     * Calcula a posição 3D do centro de um astro repousando no interior do seu poço.
     */
    function getBodyScreenPlacement(body) {
      const eff = body._eff;
      const wellZ = sampleSpacetimeZ(body.x, body.y);

      // Planetas e estrelas repousam sobre a depressão do tecido;
      // Buraco Negro e Estrela de Nêutrons afundam mais profundamente na garganta do funil.
      const sinkFactor =
        body.typeId === 'buraco-negro'
          ? 0.46
          : body.typeId === 'estrela-neutrons'
            ? 0.50
            : 0.42;

      const bodyZ = wellZ * sinkFactor + eff.visualRadius * 0.28;
      const proj = project3D(body.x, body.y, bodyZ);
      const rPx = Math.max(6, eff.visualRadius * camScale * proj.p);

      return {
        sx: proj.sx,
        sy: proj.sy,
        p: proj.p,
        r: rPx,
        bodyZ: bodyZ,
        wellZ: wellZ
      };
    }

    function drawMoon(sx, sy, r) {
      // Halo prateado sutil
      const halo = ctx.createRadialGradient(sx, sy, r * 0.85, sx, sy, r * 1.9);
      halo.addColorStop(0, 'rgba(203, 213, 225, 0.26)');
      halo.addColorStop(1, 'rgba(203, 213, 225, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(sx, sy, r * 1.9, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.clip();

      // Esfera rochosa iluminada 3D
      const grad = ctx.createRadialGradient(sx - r * 0.34, sy - r * 0.34, r * 0.08, sx, sy, r * 1.06);
      grad.addColorStop(0, '#F1F5F9');
      grad.addColorStop(0.48, '#94A3B8');
      grad.addColorStop(0.84, '#475569');
      grad.addColorStop(1, '#1E293B');
      ctx.fillStyle = grad;
      ctx.fillRect(sx - r, sy - r, r * 2, r * 2);

      // Mares lunares (manchas basálticas sutis)
      ctx.fillStyle = 'rgba(51, 65, 85, 0.35)';
      ctx.beginPath();
      ctx.ellipse(sx - r * 0.18, sy - r * 0.12, r * 0.34, r * 0.24, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(sx + r * 0.24, sy + r * 0.16, r * 0.28, r * 0.20, 0.4, 0, Math.PI * 2);
      ctx.fill();

      // Crateras procedurais nítidas com sombra e borda iluminada
      const craters = [
        [-0.36, 0.22, 0.18],
        [0.18, -0.34, 0.15],
        [0.34, 0.08, 0.13],
        [-0.08, 0.38, 0.12],
        [-0.22, -0.35, 0.10],
        [0.04, 0.02, 0.14]
      ];
      for (let i = 0; i < craters.length; i++) {
        const cx = sx + craters[i][0] * r;
        const cy = sy + craters[i][1] * r;
        const cr = craters[i][2] * r;
        ctx.fillStyle = 'rgba(30, 41, 59, 0.42)';
        ctx.beginPath();
        ctx.arc(cx, cy, cr, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(241, 245, 249, 0.36)';
        ctx.lineWidth = Math.max(0.7, r * 0.04);
        ctx.beginPath();
        ctx.arc(cx + cr * 0.12, cy + cr * 0.12, cr * 0.85, 0.2, Math.PI * 1.15);
        ctx.stroke();
      }
      ctx.restore();

      // Brilho de borda prateado
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    function drawEarth(sx, sy, r) {
      // Halo atmosférico ciano luminoso (dispersão de Rayleigh)
      const halo = ctx.createRadialGradient(sx, sy, r * 0.88, sx, sy, r * 1.85);
      halo.addColorStop(0, 'rgba(0, 229, 255, 0.48)');
      halo.addColorStop(0.45, 'rgba(56, 189, 248, 0.18)');
      halo.addColorStop(1, 'rgba(0, 229, 255, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(sx, sy, r * 1.85, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.clip();

      // Oceano azul profundo 3D
      const ocean = ctx.createRadialGradient(sx - r * 0.32, sy - r * 0.34, r * 0.08, sx, sy, r * 1.08);
      ocean.addColorStop(0, '#38BDF8');
      ocean.addColorStop(0.45, '#0284C7');
      ocean.addColorStop(0.82, '#1E3A8A');
      ocean.addColorStop(1, '#0B132B');
      ctx.fillStyle = ocean;
      ctx.fillRect(sx - r, sy - r, r * 2, r * 2);

      // Continentes procedurais em esmeralda/verde-azulado com rotação planetária sutil
      const spin = prefersReducedMotion ? 0 : (visualTime * 0.16) % (Math.PI * 2);
      const wrapShift = ((spin / (Math.PI * 2)) * 2.4 - 1.2) * r;

      ctx.fillStyle = 'rgba(16, 185, 129, 0.80)';
      const drawContinentSet = function (offsetX) {
        // Massa continental 1 (estilo Américas)
        ctx.beginPath();
        ctx.ellipse(sx + offsetX - r * 0.32, sy - r * 0.18, r * 0.28, r * 0.22, -0.35, 0, Math.PI * 2);
        ctx.ellipse(sx + offsetX - r * 0.18, sy + r * 0.24, r * 0.20, r * 0.28, 0.28, 0, Math.PI * 2);
        ctx.fill();

        // Massa continental 2 (estilo Eurásia/África)
        ctx.fillStyle = 'rgba(20, 184, 166, 0.78)';
        ctx.beginPath();
        ctx.ellipse(sx + offsetX + r * 0.42, sy - r * 0.26, r * 0.36, r * 0.20, 0.15, 0, Math.PI * 2);
        ctx.ellipse(sx + offsetX + r * 0.36, sy + r * 0.16, r * 0.22, r * 0.26, -0.1, 0, Math.PI * 2);
        ctx.fill();
      };
      drawContinentSet(wrapShift);
      drawContinentSet(wrapShift - r * 2.4);
      drawContinentSet(wrapShift + r * 2.4);

      // Faixas sutis de nuvens atmosféricas translúcidas
      const cloudShift = prefersReducedMotion ? 0 : ((visualTime * 0.24) % 2.4 - 1.2) * r;
      ctx.fillStyle = 'rgba(248, 250, 252, 0.32)';
      for (let c = -1; c <= 1; c++) {
        const ox = cloudShift + c * r * 2.4;
        ctx.beginPath();
        ctx.ellipse(sx + ox - r * 0.1, sy - r * 0.44, r * 0.46, r * 0.08, 0.08, 0, Math.PI * 2);
        ctx.ellipse(sx + ox + r * 0.22, sy + r * 0.06, r * 0.52, r * 0.075, -0.12, 0, Math.PI * 2);
        ctx.ellipse(sx + ox - r * 0.28, sy + r * 0.48, r * 0.38, r * 0.07, 0.05, 0, Math.PI * 2);
        ctx.fill();
      }

      // Sombreamento esférico (terminador dia/noite)
      const shade = ctx.createRadialGradient(sx - r * 0.38, sy - r * 0.38, r * 0.25, sx, sy, r * 1.05);
      shade.addColorStop(0, 'rgba(255, 255, 255, 0.14)');
      shade.addColorStop(0.62, 'rgba(0, 0, 0, 0)');
      shade.addColorStop(1, 'rgba(3, 7, 18, 0.62)');
      ctx.fillStyle = shade;
      ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
      ctx.restore();

      // Anel atmosférico brilhante em Ciano Estelar
      ctx.strokeStyle = 'rgba(0, 229, 255, 0.72)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    function drawJupiter(sx, sy, r) {
      // Halo dourado suave
      const halo = ctx.createRadialGradient(sx, sy, r * 0.85, sx, sy, r * 1.75);
      halo.addColorStop(0, 'rgba(245, 158, 11, 0.34)');
      halo.addColorStop(0.5, 'rgba(217, 119, 6, 0.12)');
      halo.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(sx, sy, r * 1.75, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.clip();

      // Base quente gasosa
      ctx.fillStyle = '#D99B58';
      ctx.fillRect(sx - r, sy - r, r * 2, r * 2);

      // Faixas atmosféricas zonais (creme, ocre, âmbar, terracota)
      const bands = [
        [-0.95, 0.22, '#78350F'],
        [-0.73, 0.18, '#FDE68A'],
        [-0.55, 0.20, '#B45309'],
        [-0.35, 0.18, '#FEF3C7'],
        [-0.17, 0.24, '#D97706'],
        [0.07, 0.19, '#FDE68A'],
        [0.26, 0.24, '#C2410C'],
        [0.50, 0.20, '#FCD34D'],
        [0.70, 0.30, '#92400E']
      ];
      const drift = prefersReducedMotion ? 0 : Math.sin(visualTime * 0.7) * r * 0.04;
      for (let i = 0; i < bands.length; i++) {
        const yTop = sy + bands[i][0] * r;
        const h = bands[i][1] * r;
        ctx.fillStyle = bands[i][2];
        ctx.beginPath();
        ctx.moveTo(sx - r - 2, yTop);
        ctx.quadraticCurveTo(sx + drift, yTop + r * 0.05 * (i % 2 === 0 ? 1 : -1), sx + r + 2, yTop);
        ctx.lineTo(sx + r + 2, yTop + h + 1);
        ctx.quadraticCurveTo(sx - drift, yTop + h + r * 0.05 * (i % 2 === 0 ? -1 : 1), sx - r - 2, yTop + h + 1);
        ctx.closePath();
        ctx.fill();
      }

      // Grande Mancha Vermelha rotacionando suavemente no cinturão sul
      const spotPhase = prefersReducedMotion ? 0.22 : Math.sin(visualTime * 0.35) * 0.45;
      const spotX = sx + spotPhase * r;
      const spotY = sy + 0.34 * r;
      ctx.fillStyle = 'rgba(220, 38, 38, 0.85)';
      ctx.beginPath();
      ctx.ellipse(spotX, spotY, r * 0.22, r * 0.12, -0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(254, 215, 170, 0.55)';
      ctx.lineWidth = Math.max(0.8, r * 0.03);
      ctx.stroke();

      // Sombreamento 3D esférico
      const shade = ctx.createRadialGradient(sx - r * 0.35, sy - r * 0.35, r * 0.2, sx, sy, r * 1.05);
      shade.addColorStop(0, 'rgba(255, 251, 235, 0.22)');
      shade.addColorStop(0.58, 'rgba(0, 0, 0, 0)');
      shade.addColorStop(1, 'rgba(15, 10, 5, 0.62)');
      ctx.fillStyle = shade;
      ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
      ctx.restore();

      ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    function drawSun(sx, sy, r) {
      const pulse = prefersReducedMotion ? 1 : 1 + 0.045 * Math.sin(visualTime * 2.6);

      // Bloom atmosférico externo / coroa solar dourada
      const corona = ctx.createRadialGradient(sx, sy, r * 0.72, sx, sy, r * 2.45 * pulse);
      corona.addColorStop(0, 'rgba(254, 240, 138, 0.72)');
      corona.addColorStop(0.32, 'rgba(245, 158, 11, 0.40)');
      corona.addColorStop(0.68, 'rgba(234, 88, 12, 0.12)');
      corona.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = corona;
      ctx.beginPath();
      ctx.arc(sx, sy, r * 2.45 * pulse, 0, Math.PI * 2);
      ctx.fill();

      // Raios sutis da coroa solar girando lentamente
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(prefersReducedMotion ? 0 : visualTime * 0.14);
      const rayCount = 12;
      for (let i = 0; i < rayCount; i++) {
        const a = (Math.PI * 2 * i) / rayCount;
        const len = r * (1.28 + 0.18 * Math.sin(visualTime * 3.1 + i * 1.7));
        const rayGrad = ctx.createLinearGradient(0, 0, Math.cos(a) * len, Math.sin(a) * len);
        rayGrad.addColorStop(0.55, 'rgba(253, 224, 71, 0.34)');
        rayGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
        ctx.strokeStyle = rayGrad;
        ctx.lineWidth = Math.max(1.5, r * 0.11);
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r * 0.82, Math.sin(a) * r * 0.82);
        ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
        ctx.stroke();
      }
      ctx.restore();

      // Núcleo de plasma incandescente branco-amarelo-âmbar
      const core = ctx.createRadialGradient(sx - r * 0.18, sy - r * 0.18, r * 0.08, sx, sy, r);
      core.addColorStop(0, '#FFFFFF');
      core.addColorStop(0.32, '#FEF08A');
      core.addColorStop(0.68, '#F59E0B');
      core.addColorStop(1, '#EA580C');
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();

      // Granulação sutil brilhante na fotosfera
      ctx.save();
      ctx.beginPath();
      ctx.arc(sx, sy, r * 0.94, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.20)';
      for (let i = 0; i < 6; i++) {
        const ga = i * 1.05 + visualTime * 0.35;
        const gr = r * (0.28 + 0.18 * Math.sin(i * 2.1 + visualTime));
        ctx.beginPath();
        ctx.arc(sx + Math.cos(ga) * gr, sy + Math.sin(ga) * gr, r * 0.14, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    function drawNeutronStar(sx, sy, r) {
      const spin = prefersReducedMotion ? 0.65 : visualTime * 3.4;

      // 1) Arcos do campo magnético dipolar (violeta & ciano)
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(Math.sin(spin * 0.35) * 0.28 - 0.35);

      ctx.strokeStyle = 'rgba(139, 92, 246, 0.52)';
      ctx.lineWidth = 1.25;
      for (let side = -1; side <= 1; side += 2) {
        ctx.beginPath();
        ctx.ellipse(side * r * 2.1, 0, r * 2.1, r * 1.45, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(0, 229, 255, 0.36)';
      ctx.lineWidth = 1.0;
      for (let side = -1; side <= 1; side += 2) {
        ctx.beginPath();
        ctx.ellipse(side * r * 3.1, 0, r * 3.1, r * 2.1, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 2) Feixes polares relativísticos rotativos de pulsar (dois cones opostos)
      const beamPulse = prefersReducedMotion ? 1 : 0.85 + 0.25 * Math.abs(Math.cos(spin));
      const beamLen = r * (6.2 + 1.2 * beamPulse);
      const beamSpread = r * 1.35;
      const beamTilt = Math.sin(spin) * 0.32;
      ctx.rotate(beamTilt);

      for (let dir = -1; dir <= 1; dir += 2) {
        const beamGrad = ctx.createLinearGradient(0, 0, 0, dir * beamLen);
        beamGrad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
        beamGrad.addColorStop(0.22, 'rgba(0, 229, 255, 0.68)');
        beamGrad.addColorStop(0.65, 'rgba(139, 92, 246, 0.24)');
        beamGrad.addColorStop(1, 'rgba(0, 229, 255, 0)');
        ctx.fillStyle = beamGrad;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-beamSpread, dir * beamLen);
        ctx.lineTo(beamSpread, dir * beamLen);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // 3) Halo brilhante ciano-violeta
      const glow = ctx.createRadialGradient(sx, sy, r * 0.5, sx, sy, r * 3.8);
      glow.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
      glow.addColorStop(0.25, 'rgba(0, 229, 255, 0.72)');
      glow.addColorStop(0.6, 'rgba(139, 92, 246, 0.26)');
      glow.addColorStop(1, 'rgba(0, 229, 255, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(sx, sy, r * 3.8, 0, Math.PI * 2);
      ctx.fill();

      // 4) Núcleo ultracompacto branco-ciano + brilho estelar em cruz
      const core = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
      core.addColorStop(0, '#FFFFFF');
      core.addColorStop(0.55, '#A5F3FC');
      core.addColorStop(1, '#00E5FF');
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(sx - r * 2.2, sy);
      ctx.lineTo(sx + r * 2.2, sy);
      ctx.moveTo(sx, sy - r * 2.2);
      ctx.lineTo(sx, sy + r * 2.2);
      ctx.stroke();
    }

    function drawBlackHole(sx, sy, r) {
      const diskTilt = -0.18;
      const diskOuterRX = r * 3.15;
      const diskOuterRY = r * 0.94;
      const diskInnerRX = r * 1.24;
      const diskInnerRY = r * 0.37;

      // 1) Halo gravitacional relativístico + lente gravitacional (arco superior de luz dobrada)
      const lensGlow = ctx.createRadialGradient(sx, sy, r * 0.95, sx, sy, r * 3.2);
      lensGlow.addColorStop(0, 'rgba(245, 158, 11, 0.45)');
      lensGlow.addColorStop(0.32, 'rgba(234, 88, 12, 0.26)');
      lensGlow.addColorStop(0.62, 'rgba(139, 92, 246, 0.16)');
      lensGlow.addColorStop(1, 'rgba(139, 92, 246, 0)');
      ctx.fillStyle = lensGlow;
      ctx.beginPath();
      ctx.arc(sx, sy, r * 3.2, 0, Math.PI * 2);
      ctx.fill();

      // Arco luminoso de lente gravitacional sobre o polo norte do horizonte de eventos
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(diskTilt);

      ctx.strokeStyle = 'rgba(253, 224, 71, 0.55)';
      ctx.lineWidth = Math.max(2.2, r * 0.16);
      ctx.beginPath();
      ctx.arc(0, -r * 0.04, r * 1.18, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(245, 158, 11, 0.32)';
      ctx.lineWidth = Math.max(3.5, r * 0.28);
      ctx.beginPath();
      ctx.arc(0, -r * 0.05, r * 1.28, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();

      // 2) METADE TRASEIRA DO DISCO DE ACREÇÃO (atrás do horizonte de eventos: π .. 2π)
      const drawDiskHalf = function (isFront) {
        const startA = isFront ? 0 : Math.PI;
        const endA = isFront ? Math.PI : Math.PI * 2;
        const rings = [
          { f: 1.0, w: r * 0.30, col: 'rgba(139, 92, 246, 0.34)' },
          { f: 0.84, w: r * 0.34, col: 'rgba(234, 88, 12, 0.54)' },
          { f: 0.68, w: r * 0.30, col: 'rgba(245, 158, 11, 0.78)' },
          { f: 0.52, w: r * 0.20, col: 'rgba(254, 240, 138, 0.92)' }
        ];
        for (let i = 0; i < rings.length; i++) {
          const t = rings[i].f;
          const rx = diskInnerRX + (diskOuterRX - diskInnerRX) * t;
          const ry = diskInnerRY + (diskOuterRY - diskInnerRY) * t;
          ctx.strokeStyle = rings[i].col;
          ctx.lineWidth = Math.max(1.5, rings[i].w);
          ctx.beginPath();
          ctx.ellipse(0, 0, rx, ry, 0, startA, endA);
          ctx.stroke();
        }

        // Partículas luminosas orbitando no disco de acreção (separadas em trás/frente)
        for (let i = 0; i < accretionParticles.length; i++) {
          const ap = accretionParticles[i];
          const a = ap.angle + (prefersReducedMotion ? 0 : visualTime * ap.speed);
          const sinA = Math.sin(a);
          if ((isFront && sinA >= 0) || (!isFront && sinA < 0)) {
            const px = Math.cos(a) * r * ap.radiusFactor;
            const py = sinA * r * ap.radiusFactor * 0.30;
            ctx.fillStyle = ap.hue;
            ctx.globalAlpha = isFront ? 0.9 : 0.55;
            ctx.beginPath();
            ctx.arc(px, py, Math.max(0.9, ap.size * (r / 20)), 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.globalAlpha = 1;
      };

      drawDiskHalf(false);
      ctx.restore();

      // 3) HORIZONTE DE EVENTOS (preto absoluto) + ANEL DE FÓTONS INCANDESCENTE
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();

      // Anel de fótons finíssimo e extremamente luminoso
      ctx.strokeStyle = 'rgba(255, 251, 235, 0.95)';
      ctx.lineWidth = Math.max(1.4, r * 0.075);
      ctx.beginPath();
      ctx.arc(sx, sy, r * 1.02, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(245, 158, 11, 0.65)';
      ctx.lineWidth = Math.max(2.6, r * 0.14);
      ctx.beginPath();
      ctx.arc(sx, sy, r * 1.07, 0, Math.PI * 2);
      ctx.stroke();

      // 4) METADE FRONTAL DO DISCO DE ACREÇÃO (passando NA FRENTE do horizonte de eventos!)
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(diskTilt);
      drawDiskHalf(true);
      ctx.restore();
    }

    function drawBodyByType(typeId, sx, sy, r) {
      switch (typeId) {
        case 'lua':
          drawMoon(sx, sy, r);
          break;
        case 'jupiter':
          drawJupiter(sx, sy, r);
          break;
        case 'sol':
          drawSun(sx, sy, r);
          break;
        case 'estrela-neutrons':
          drawNeutronStar(sx, sy, r);
          break;
        case 'buraco-negro':
          drawBlackHole(sx, sy, r);
          break;
        case 'terra':
        default:
          drawEarth(sx, sy, r);
          break;
      }
    }

    function drawCelestialBody(body) {
      const place = getBodyScreenPlacement(body);
      if (body.isPrimary && wellMorph && wellMorph.progress < 1) {
        const e = easeInOutCubic(wellMorph.progress);
        ctx.save();
        ctx.globalAlpha = 1 - e;
        drawBodyByType(wellMorph.fromTypeId, place.sx, place.sy, place.r);
        ctx.globalAlpha = e;
        drawBodyByType(body.typeId, place.sx, place.sy, place.r);
        ctx.restore();
        return;
      }
      drawBodyByType(body.typeId, place.sx, place.sy, place.r);
    }

    /* ========================================================================
     * 13. RENDERIZAÇÃO DE SONDAS, RASTROS CURVOS, FAÍSCAS E MIRA INTERATIVA
     * ======================================================================== */

    function renderShockwaves() {
      for (let i = 0; i < shockwaves.length; i++) {
        const sw = shockwaves[i];
        const steps = 28;
        ctx.beginPath();
        for (let k = 0; k <= steps; k++) {
          const a = (Math.PI * 2 * k) / steps;
          const wx = sw.x + Math.cos(a) * sw.radius;
          const wy = sw.y + Math.sin(a) * sw.radius;
          const wz = sampleSpacetimeZ(wx, wy) + 3;
          const pt = project3D(wx, wy, wz);
          if (k === 0) ctx.moveTo(pt.sx, pt.sy);
          else ctx.lineTo(pt.sx, pt.sy);
        }
        ctx.strokeStyle = sw.color;
        ctx.globalAlpha = Math.max(0, sw.life * 0.72);
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }

    /**
     * Desenha o rastro luminoso de uma sonda projetado diretamente sobre a malha
     * curva z(x, y), permitindo enxergar a trajetória deslizando pelo funil!
     */
    function renderProbeTrail(probe) {
      const trail = probe.trail;
      const len = trail.length;
      if (len < 2) return;

      // Recalcula projeções do rastro apenas quando a malha ou sistema binário mudou
      if (probe.trailProjDirty) {
        for (let i = 0; i < len; i++) {
          const tp = trail[i];
          const wz = sampleSpacetimeZ(tp.x, tp.y) + 4.5;
          const proj = project3D(tp.x, tp.y, wz);
          tp.sx = proj.sx;
          tp.sy = proj.sy;
        }
        probe.trailProjDirty = false;
      }

      // Divide o rastro em 8 faixas de opacidade crescente (tail -> head) para suavidade + velocidade
      const bands = 8;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      for (let b = 0; b < bands; b++) {
        const startIdx = Math.floor((b * (len - 1)) / bands);
        const endIdx = Math.floor(((b + 1) * (len - 1)) / bands);
        if (endIdx <= startIdx) continue;

        const frac = (b + 1) / bands;
        ctx.beginPath();
        for (let i = startIdx; i <= endIdx; i++) {
          const tp = trail[i];
          if (i === startIdx) ctx.moveTo(tp.sx, tp.sy);
          else ctx.lineTo(tp.sx, tp.sy);
        }
        ctx.strokeStyle = 'rgba(' + probe.color.rgb + ',' + (0.08 + 0.84 * frac * frac).toFixed(3) + ')';
        ctx.lineWidth = 0.7 + 2.1 * frac;
        ctx.stroke();
      }
    }

    function renderProbeHead(probe) {
      const meshZ = sampleSpacetimeZ(probe.x, probe.y);
      const probeZ = meshZ + 5.5;
      const proj = project3D(probe.x, probe.y, probeZ);
      const r = Math.max(3.2, 4.4 * camScale * proj.p);

      // Sombra/âncora suave diretamente na malha sob a sonda
      const shadowProj = project3D(probe.x, probe.y, meshZ);
      ctx.fillStyle = 'rgba(' + probe.color.rgb + ', 0.28)';
      ctx.beginPath();
      ctx.ellipse(shadowProj.sx, shadowProj.sy, r * 1.25, r * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();

      // Halo luminoso da sonda
      const halo = ctx.createRadialGradient(proj.sx, proj.sy, 0.5, proj.sx, proj.sy, r * 3.1);
      halo.addColorStop(0, '#FFFFFF');
      halo.addColorStop(0.28, probe.color.stroke);
      halo.addColorStop(0.65, probe.color.glow);
      halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(proj.sx, proj.sy, r * 3.1, 0, Math.PI * 2);
      ctx.fill();

      // Núcleo branco nítido da sonda
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(proj.sx, proj.sy, r * 0.58, 0, Math.PI * 2);
      ctx.fill();
    }

    function renderSparks() {
      for (let i = 0; i < sparks.length; i++) {
        const sp = sparks[i];
        const proj = project3D(sp.x, sp.y, sp.z);
        ctx.globalAlpha = Math.max(0, sp.life);
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.arc(proj.sx, proj.sy, Math.max(1, sp.size * camScale * proj.p), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    /**
     * Renderiza o indicador de mira interativo:
     *  - Modo Lançar Sondas: ponto na malha + seta de velocidade + prévia pontilhada RK4!
     *  - Modo Adicionar Astro: anel fantasma indicando onde o novo poço será criado.
     */
    function renderInteractionOverlay() {
      // Prévia fantasma no modo "Adicionar Astro"
      if (interactionMode === 'body' && pointer.hovering && !pointer.active) {
        const spec = BODY_SPECS[selectedBodyId] || BODY_SPECS.terra;
        const wx = clamp(pointer.currWX, -WORLD_HALF * 0.78, WORLD_HALF * 0.78);
        const wy = clamp(pointer.currWY, -WORLD_HALF * 0.78, WORLD_HALF * 0.78);
        const wz = sampleSpacetimeZ(wx, wy) + 6;
        const proj = project3D(wx, wy, wz);
        const rPx = Math.max(10, spec.visualRadius * camScale * proj.p);

        ctx.save();
        ctx.setLineDash([5, 5]);
        ctx.strokeStyle = spec.accentColor;
        ctx.globalAlpha = 0.75;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(proj.sx, proj.sy, rPx, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = spec.glowColor;
        ctx.globalAlpha = 0.25;
        ctx.beginPath();
        ctx.arc(proj.sx, proj.sy, rPx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        return;
      }

      // Mira de lançamento com seta vetorial + prévia de órbita RK4
      if (interactionMode === 'probe' && pointer.active) {
        const x0 = pointer.startWX;
        const y0 = pointer.startWY;
        const z0 = sampleSpacetimeZ(x0, y0) + 5.5;
        const p0 = project3D(x0, y0, z0);

        const dragDistPx = Math.hypot(pointer.currSX - pointer.startSX, pointer.currSY - pointer.startSY);
        let vx = 0;
        let vy = 0;

        if (dragDistPx < 10) {
          // Clique rápido: mostra a prévia da órbita circular tangencial automática
          const autoOrb = computeCircularVelocityAt(x0, y0, false);
          vx = autoOrb.vx;
          vy = autoOrb.vy;
        } else {
          // Arraste direcional: o vetor do ponto inicial ao cursor define a velocidade de lançamento
          vx = (pointer.currWX - x0) * LAUNCH_VEL_SCALE;
          vy = (pointer.currWY - y0) * LAUNCH_VEL_SCALE;
        }

        // 1) Prévia pontilhada da trajetória RK4 projetada sobre a malha curva!
        const previewPts = computeOrbitPreview(x0, y0, vx, vy);
        ctx.save();
        for (let i = 0; i < previewPts.length; i++) {
          const pp = previewPts[i];
          const pz = sampleSpacetimeZ(pp.x, pp.y) + 5;
          const sp = project3D(pp.x, pp.y, pz);
          const alpha = (1 - i / previewPts.length) * 0.85;
          ctx.fillStyle = pp.collided
            ? 'rgba(248, 113, 113, ' + alpha.toFixed(3) + ')'
            : 'rgba(0, 229, 255, ' + alpha.toFixed(3) + ')';
          ctx.beginPath();
          ctx.arc(sp.sx, sp.sy, i % 3 === 0 ? 2.4 : 1.7, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        // 2) Seta vetorial luminosa de lançamento
        const tipWX = x0 + vx / LAUNCH_VEL_SCALE;
        const tipWY = y0 + vy / LAUNCH_VEL_SCALE;
        const tipZ = sampleSpacetimeZ(tipWX, tipWY) + 5.5;
        const pTip = project3D(tipWX, tipWY, tipZ);

        ctx.save();
        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(p0.sx, p0.sy);
        ctx.lineTo(pTip.sx, pTip.sy);
        ctx.stroke();

        // Ponta da seta
        const arrowAngle = Math.atan2(pTip.sy - p0.sy, pTip.sx - p0.sx);
        const headLen = 10;
        ctx.fillStyle = '#F59E0B';
        ctx.beginPath();
        ctx.moveTo(pTip.sx, pTip.sy);
        ctx.lineTo(
          pTip.sx - headLen * Math.cos(arrowAngle - 0.42),
          pTip.sy - headLen * Math.sin(arrowAngle - 0.42)
        );
        ctx.lineTo(
          pTip.sx - headLen * Math.cos(arrowAngle + 0.42),
          pTip.sy - headLen * Math.sin(arrowAngle + 0.42)
        );
        ctx.closePath();
        ctx.fill();

        // Anel pulsante na origem da sonda
        ctx.strokeStyle = '#00E5FF';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(p0.sx, p0.sy, 7 + 2 * Math.sin(visualTime * 8), 0, Math.PI * 2);
        ctx.stroke();

        // Etiqueta compacta comparando a velocidade com a órbita circular local
        const refOrb = computeCircularVelocityAt(x0, y0, false);
        const speed = Math.hypot(vx, vy);
        const ratio = refOrb.speed > 0 ? speed / refOrb.speed : 1;
        let regimeTag = 'Órbita Circular';
        if (ratio < 0.72) regimeTag = 'Trajetória Suborbital';
        else if (ratio > 1.38) regimeTag = 'Escape Gravitacional';
        else if (ratio < 0.9 || ratio > 1.12) regimeTag = 'Órbita Elíptica';

        const labelText = Math.round(ratio * 100) + '% v_orb · ' + regimeTag;
        ctx.font = '600 11px "JetBrains Mono", "Inter", monospace';
        const tw = ctx.measureText(labelText).width;
        const bx = clamp(pTip.sx + 10, 12, viewW - tw - 22);
        const by = clamp(pTip.sy - 26, 12, viewH - 32);
        ctx.fillStyle = 'rgba(11, 16, 38, 0.86)';
        ctx.strokeStyle = 'rgba(0, 229, 255, 0.45)';
        ctx.lineWidth = 1;
        drawRoundedRect(bx, by, tw + 14, 22, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#F8FAFC';
        ctx.fillText(labelText, bx + 7, by + 15);
        ctx.restore();
      }
    }

    function drawRoundedRect(x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    }

    /**
     * Etiqueta discreta no canto inferior do canvas indicando o modo ativo ou pausa.
     */
    function renderCanvasHud() {
      const modeText = isPaused
        ? 'PAUSADO · Ajuste a massa ou clique em Retomar'
        : interactionMode === 'body'
          ? 'Modo: Adicionar Astro · Clique na malha (' + bodies.length + '/' + MAX_BODIES + ')'
          : 'Clique rápido: órbita automática · Arraste: mirar lançamento';

      ctx.save();
      ctx.font = '500 11px "Inter", system-ui, sans-serif';
      const padX = 11;
      const textW = ctx.measureText(modeText).width;
      const pillW = Math.min(viewW - 24, textW + padX * 2 + 12);
      const pillH = 24;
      const px = 12;
      const py = viewH - pillH - 12;

      ctx.fillStyle = 'rgba(7, 11, 28, 0.74)';
      ctx.strokeStyle = isPaused ? 'rgba(245, 158, 11, 0.5)' : 'rgba(139, 92, 246, 0.35)';
      ctx.lineWidth = 1;
      drawRoundedRect(px, py, pillW, pillH, 12);
      ctx.fill();
      ctx.stroke();

      // Ponto indicador colorido
      ctx.fillStyle = isPaused ? '#F59E0B' : interactionMode === 'body' ? '#8B5CF6' : '#00E5FF';
      ctx.beginPath();
      ctx.arc(px + 11, py + pillH * 0.5, 3.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#CBD5E1';
      ctx.save();
      ctx.beginPath();
      ctx.rect(px + 18, py, pillW - 24, pillH);
      ctx.clip();
      ctx.fillText(modeText, px + 20, py + 15.5);
      ctx.restore();
      ctx.restore();
    }

    /**
     * Quadro completo de renderização com ordenação 3D por profundidade (Painter's Algorithm):
     *   1. Fundo espacial
     *   2. Malha 3D deformada do espaço-tempo
     *   3. Ondas de choque e rastros orbitais sobre a malha
     *   4. Astros e sondas ordenados de trás (-y) para frente (+y) para oclusão 3D real!
     *   5. Faíscas de impacto, mira interativa e HUD discreto
     */
    function renderFrame() {
      if (!ctx) return;
      refreshBodiesCache();

      if (ensureMeshCache()) {
        ctx.drawImage(meshCacheCanvas, 0, 0, viewW, viewH);
      }
      renderShockwaves();

      // Desenha os rastros sobre a malha (com profundidade sutil)
      for (let i = 0; i < probes.length; i++) {
        renderProbeTrail(probes[i]);
      }

      // Lista unificada ordenada por coordenada Y (longe -> perto) para que sondas
      // realmente passem ATRÁS de planetas/estrelas e emerjam NA FRENTE deles!
      const drawables = [];
      for (let i = 0; i < bodies.length; i++) {
        drawables.push({ kind: 'body', y: bodies[i].y, ref: bodies[i] });
      }
      for (let i = 0; i < probes.length; i++) {
        drawables.push({ kind: 'probe', y: probes[i].y, ref: probes[i] });
      }
      drawables.sort(function (a, b) {
        return a.y - b.y;
      });

      for (let i = 0; i < drawables.length; i++) {
        if (drawables[i].kind === 'body') {
          drawCelestialBody(drawables[i].ref);
        } else {
          renderProbeHead(drawables[i].ref);
        }
      }

      renderSparks();
      renderInteractionOverlay();
      renderCanvasHud();
    }

    /* ========================================================================
     * 14. LOOP PRINCIPAL (60 FPS VIA REQUESTANIMATIONFRAME)
     * ======================================================================== */

    function animationLoop(timestamp) {
      if (!isVisible || document.hidden) {
        rafId = 0;
        return;
      }

      if (!lastFrameTs) lastFrameTs = timestamp;
      // Limita dt a 33 ms (~30 FPS mínimo) para evitar saltos numéricos ao trocar de aba
      const rawDt = (timestamp - lastFrameTs) / 1000;
      const dt = clamp(rawDt, 0, 0.033);
      lastFrameTs = timestamp;

      if (wellMorph && dt > 0) {
        wellMorph.progress = Math.min(1, wellMorph.progress + dt / wellMorph.duration);
        markMeshDirty();
        if (wellMorph.progress >= 1) {
          wellMorph = null;
        }
      }

      if (!isPaused && dt > 0) {
        visualTime += dt;
        simTime += dt;
        stepPhysics(dt);
        needsRender = true;
      } else if (pointer.active || sparks.length > 0 || shockwaves.length > 0) {
        visualTime += dt;
        needsRender = true;
      }

      if (needsRender) {
        renderFrame();
        needsRender = false;
      }

      rafId = window.requestAnimationFrame(animationLoop);
    }

    function startLoop() {
      if (rafId || !isVisible || document.hidden) return;
      lastFrameTs = 0;
      rafId = window.requestAnimationFrame(animationLoop);
    }

    function stopLoop() {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    }

    /* ========================================================================
     * 15. EVENTOS DE INTERAÇÃO (MOUSE, TOQUE, CONTROLES E RESIZE)
     * ======================================================================== */

    function getCanvasLocalPoint(ev) {
      const rect = canvas.getBoundingClientRect();
      return {
        sx: ev.clientX - rect.left,
        sy: ev.clientY - rect.top
      };
    }

    canvas.addEventListener('pointerdown', function (ev) {
      if (ev.button !== undefined && ev.button !== 0 && ev.pointerType === 'mouse') return;
      const pt = getCanvasLocalPoint(ev);
      const world = unprojectToPlane(pt.sx, pt.sy);

      if (interactionMode === 'body') {
        addExtraBodyAt(world.x, world.y);
        return;
      }

      pointer.active = true;
      pointer.pointerId = ev.pointerId;
      pointer.startSX = pt.sx;
      pointer.startSY = pt.sy;
      pointer.currSX = pt.sx;
      pointer.currSY = pt.sy;
      pointer.startWX = world.x;
      pointer.startWY = world.y;
      pointer.currWX = world.x;
      pointer.currWY = world.y;

      try {
        canvas.setPointerCapture(ev.pointerId);
      } catch (_err) {
        // Ignora silenciosamente para eventos sintéticos sem captura ativa
      }
    });

    canvas.addEventListener('pointermove', function (ev) {
      const pt = getCanvasLocalPoint(ev);
      const world = unprojectToPlane(pt.sx, pt.sy);
      pointer.hovering = true;
      pointer.currSX = pt.sx;
      pointer.currSY = pt.sy;
      pointer.currWX = world.x;
      pointer.currWY = world.y;
      if (pointer.active || interactionMode === 'body') {
        needsRender = true;
      }
    });

    function finishProbeLaunch(ev) {
      if (!pointer.active) return;
      if (ev && pointer.pointerId !== null && ev.pointerId !== pointer.pointerId) return;

      if (ev) {
        const pt = getCanvasLocalPoint(ev);
        const world = unprojectToPlane(pt.sx, pt.sy);
        pointer.currSX = pt.sx;
        pointer.currSY = pt.sy;
        pointer.currWX = world.x;
        pointer.currWY = world.y;
      }

      const x0 = pointer.startWX;
      const y0 = pointer.startWY;
      const dragDistPx = Math.hypot(pointer.currSX - pointer.startSX, pointer.currSY - pointer.startSY);

      refreshBodiesCache();

      // Impede lançamento dentro do horizonte/superfície de um astro (empurra para fora com suavidade)
      let launchX = x0;
      let launchY = y0;
      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        const dx = launchX - b.x;
        const dy = launchY - b.y;
        const dist = Math.hypot(dx, dy);
        const minR = b._eff.captureRadius + 14;
        if (dist < minR) {
          const ang = dist > 0.001 ? Math.atan2(dy, dx) : 0;
          launchX = b.x + Math.cos(ang) * minR;
          launchY = b.y + Math.sin(ang) * minR;
        }
      }

      if (dragDistPx < 10) {
        // Clique simples sem arrastar -> velocidade orbital circular automática
        const orb = computeCircularVelocityAt(launchX, launchY, false);
        spawnProbe(launchX, launchY, orb.vx, orb.vy);
      } else {
        const vx = (pointer.currWX - x0) * LAUNCH_VEL_SCALE;
        const vy = (pointer.currWY - y0) * LAUNCH_VEL_SCALE;
        spawnProbe(launchX, launchY, vx, vy);
      }

      pointer.active = false;
      pointer.pointerId = null;
    }

    canvas.addEventListener('pointerup', finishProbeLaunch);
    canvas.addEventListener('pointercancel', function () {
      pointer.active = false;
      pointer.pointerId = null;
    });
    canvas.addEventListener('pointerleave', function () {
      pointer.hovering = false;
    });

    // Seleção dos 6 astros (com transição fluida da malha e do astro)
    dom.bodyBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        const bodyId = btn.getAttribute('data-body');
        if (!bodyId || !BODY_SPECS[bodyId]) return;
        setSingleBodyScene(bodyId, true, true);
      });
    });

    // Slider multiplicador de massa
    if (dom.massSlider) {
      dom.massSlider.addEventListener('input', function () {
        const val = parseFloat(dom.massSlider.value);
        if (Number.isFinite(val)) {
          massMultiplier = clamp(val, 0.2, 10.0);
          refreshBodiesCache();
          markMeshDirty();
          syncUiControls();
          updateTelemetry();
        }
      });
    }

    // Modo: Lançar Sondas
    if (dom.modeProbeBtn) {
      dom.modeProbeBtn.addEventListener('click', function () {
        interactionMode = 'probe';
        needsRender = true;
        syncUiControls();
      });
    }

    // Modo: Adicionar Astro
    if (dom.modeBodyBtn) {
      dom.modeBodyBtn.addEventListener('click', function () {
        interactionMode = 'body';
        needsRender = true;
        syncUiControls();
      });
    }

    // Botão: Sistema Binário
    if (dom.binaryBtn) {
      dom.binaryBtn.addEventListener('click', function () {
        activateBinarySystem();
      });
    }

    // Botão: Órbita Estável
    if (dom.demoOrbitBtn) {
      dom.demoOrbitBtn.addEventListener('click', function () {
        if (isPaused) {
          isPaused = false;
        }
        launchStableOrbits(3);
        needsRender = true;
        syncUiControls();
      });
    }

    // Checkbox: Cor por Intensidade (Heatmap)
    if (dom.heatmapToggle) {
      dom.heatmapToggle.addEventListener('change', function () {
        heatmapEnabled = Boolean(dom.heatmapToggle.checked);
        markMeshDirty();
      });
    }

    // Botão: Pausar / Retomar
    if (dom.pauseBtn) {
      dom.pauseBtn.addEventListener('click', function () {
        isPaused = !isPaused;
        needsRender = true;
        syncUiControls();
      });
    }

    // Botão: Resetar
    if (dom.resetBtn) {
      dom.resetBtn.addEventListener('click', function () {
        resetSimulation();
      });
    }

    // Responsividade do canvas com ResizeObserver + fallback window resize
    let resizeRaf = 0;
    function scheduleResize() {
      if (resizeRaf) return;
      resizeRaf = window.requestAnimationFrame(function () {
        resizeRaf = 0;
        updateCameraMetrics();
        if (!rafId && isVisible) {
          renderFrame();
        }
      });
    }

    if (typeof window.ResizeObserver === 'function') {
      const ro = new window.ResizeObserver(scheduleResize);
      ro.observe(canvas.parentElement || canvas);
    }
    window.addEventListener('resize', scheduleResize);

    // Pausa o loop quando o laboratório sai da área visível ou a aba é ocultada
    if (typeof window.IntersectionObserver === 'function') {
      const visObserver = new window.IntersectionObserver(
        function (entries) {
          for (let i = 0; i < entries.length; i++) {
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

    // Exposição limpa da API de inspeção no namespace compartilhado
    Gravidade.LabSpacetime = {
      setBody: function (id) { setSingleBodyScene(id, true); },
      activateBinary: activateBinarySystem,
      launchStableOrbits: launchStableOrbits,
      reset: resetSimulation,
      getState: function () {
        return {
          selectedBodyId: selectedBodyId,
          massMultiplier: massMultiplier,
          interactionMode: interactionMode,
          isBinaryMode: isBinaryMode,
          heatmapEnabled: heatmapEnabled,
          isPaused: isPaused,
          bodiesCount: bodies.length,
          probesCount: probes.length
        };
      }
    };

    /* ------------------------------------------------------------------------
     * Arranque imediato com a Terra + 2 sondas em órbita estável!
     * ------------------------------------------------------------------------ */
    updateCameraMetrics();
    setSingleBodyScene('terra', true);
    renderFrame();
    startLoop();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSpacetimeLab);
  } else {
    initSpacetimeLab();
  }
})();
