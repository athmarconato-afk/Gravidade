(function () {
  'use strict';

  /**
   * ============================================================================
   * MOTOR DE FÍSICA COMPARTILHADO — window.Gravidade.Physics
   * ============================================================================
   * Fornece constantes físicas reais, cálculos da Lei da Gravitação Universal,
   * integrador numérico Runge-Kutta de 4ª ordem (RK4), utilitários HiDPI para
   * Canvas 2D e catálogo astrofísico usado pelos laboratórios interativos.
   */

  // Constantes físicas fundamentais (Sistema Internacional — SI)
  const G = 6.67430e-11;          // Constante da Gravitação Universal (N·m²/kg²)
  const EARTH_MASS = 5.9722e24;   // Massa da Terra (kg)
  const EARTH_RADIUS_KM = 6371;   // Raio médio da Terra (km)
  const EARTH_G0 = 9.81;          // Aceleração gravitacional média na superfície (m/s²)
  const EARTH_MU = 3.986004418e14; // Parâmetro gravitacional padrão da Terra μ = G·M (m³/s²)
  const EARTH_MU_KM3 = 3.986004418e5; // μ da Terra em km³/s² (útil para órbitas em km)
  const ASTRONAUT_MASS_KG = 70;   // Massa de referência do astronauta (kg)

  /**
   * Calcula a gravidade terrestre e o peso de um astronauta de 70 kg a uma
   * determinada altitude `hKm` acima da superfície da Terra.
   *
   * Fórmula da Lei da Gravitação Universal:
   *   g(h) = G · M / (R + h)² = g₀ · (R / (R + h))²
   *
   * Observe a diferença fundamental entre:
   * - Torre estática (parado à altitude h): sente força normal igual ao peso real P = m·g(h).
   * - Órbita (queda livre contínua): a gravidade continua atuando com g(h), mas como a nave
   *   e o astronauta caem juntos na mesma taxa, a força de apoio (peso aparente) é 0 N!
   *
   * @param {number} hKm - Altitude acima da superfície da Terra, em quilômetros.
   * @returns {{
   *   altitudeKm: number,
   *   ratio: number,
   *   g: number,
   *   percent: number,
   *   staticWeightN: number,
   *   staticWeightKgf: number,
   *   orbitApparentN: number,
   *   orbitApparentKgf: number
   * }}
   */
  function gravityAtAltitude(hKm) {
    const h = Math.max(0, Number.isFinite(Number(hKm)) ? Number(hKm) : 0);
    const R = EARTH_RADIUS_KM;

    // Fator de atenuação pelo inverso do quadrado da distância ao centro da Terra
    const ratio = Math.pow(R / (R + h), 2);
    const g = EARTH_G0 * ratio;
    const percent = 100 * ratio;

    // Peso real sentido sobre uma plataforma estática (sem velocidade orbital)
    const staticWeightN = ASTRONAUT_MASS_KG * g;
    const staticWeightKgf = ASTRONAUT_MASS_KG * ratio;

    // Peso aparente em órbita (queda livre contínua -> sensação de imponderabilidade)
    const orbitApparentN = 0;
    const orbitApparentKgf = 0;

    return {
      altitudeKm: h,
      ratio: ratio,
      g: g,
      percent: percent,
      staticWeightN: staticWeightN,
      staticWeightKgf: staticWeightKgf,
      orbitApparentN: orbitApparentN,
      orbitApparentKgf: orbitApparentKgf
    };
  }

  /**
   * Executa um passo do integrador Runge-Kutta de 4ª ordem (RK4) para sistemas
   * de equações diferenciais ordinárias de 1ª ordem: dy/dt = f(y, t).
   *
   * Em simulações orbitais, o método de Euler simples acumula erro de energia
   * rapidamente (fazendo órbitas circulares espiralarem). O RK4 combina quatro
   * avaliações de inclinação por passo:
   *   k1 = f(y, t)
   *   k2 = f(y + (dt/2)·k1, t + dt/2)
   *   k3 = f(y + (dt/2)·k2, t + dt/2)
   *   k4 = f(y + dt·k3, t + dt)
   *   y(t + dt) = y(t) + (dt/6)·(k1 + 2·k2 + 2·k3 + k4)
   *
   * Isso garante erro local O(dt⁵) e conservação estável de órbitas fechadas.
   *
   * @param {number[]} state - Vetor de estado atual (ex.: [x, y, vx, vy]).
   * @param {number} dt - Passo de tempo da integração.
   * @param {function(number[], number=): number[]} derivFn - Função que retorna dy/dt.
   * @param {number} [t=0] - Instante atual (opcional).
   * @returns {number[]} Novo vetor de estado após o intervalo dt.
   */
  function rk4Step(state, dt, derivFn, t) {
    const time = typeof t === 'number' ? t : 0;
    const n = state.length;
    const halfDt = dt * 0.5;

    const k1 = derivFn(state, time);

    const s2 = new Array(n);
    for (let i = 0; i < n; i++) {
      s2[i] = state[i] + halfDt * k1[i];
    }
    const k2 = derivFn(s2, time + halfDt);

    const s3 = new Array(n);
    for (let i = 0; i < n; i++) {
      s3[i] = state[i] + halfDt * k2[i];
    }
    const k3 = derivFn(s3, time + halfDt);

    const s4 = new Array(n);
    for (let i = 0; i < n; i++) {
      s4[i] = state[i] + dt * k3[i];
    }
    const k4 = derivFn(s4, time + dt);

    const next = new Array(n);
    const factor = dt / 6;
    for (let i = 0; i < n; i++) {
      next[i] = state[i] + factor * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
    }
    return next;
  }

  /**
   * Converte expoente numérico para caracteres sobrescritos Unicode (ex.: 12 -> "¹²").
   * @param {number} exp
   * @returns {string}
   */
  function toSuperscript(exp) {
    const map = {
      '-': '⁻',
      '+': '',
      '0': '⁰',
      '1': '¹',
      '2': '²',
      '3': '³',
      '4': '⁴',
      '5': '⁵',
      '6': '⁶',
      '7': '⁷',
      '8': '⁸',
      '9': '⁹'
    };
    return String(exp)
      .split('')
      .map(function (ch) { return map[ch] !== undefined ? map[ch] : ch; })
      .join('');
  }

  /**
   * Formata valores numéricos no padrão brasileiro (pt-BR), tratando
   * com segurança infinito, NaN e grandezas astronômicas muito grandes.
   *
   * @param {number} num - Valor numérico a formatar.
   * @param {number} [decimals=2] - Casas decimais desejadas.
   * @returns {string}
   */
  function formatPtBR(num, decimals) {
    const d = typeof decimals === 'number' && decimals >= 0 ? Math.min(Math.floor(decimals), 10) : 2;

    if (typeof num !== 'number' || Number.isNaN(num)) {
      return '—';
    }
    if (num === Infinity) {
      return '∞';
    }
    if (num === -Infinity) {
      return '-∞';
    }

    const absVal = Math.abs(num);

    // Para grandezas astrofísicas extremas (>= 1 bilhão), exibe notação científica legível
    if (absVal >= 1e9) {
      const exp = Math.floor(Math.log10(absVal));
      const mantissa = num / Math.pow(10, exp);
      const mantissaStr = mantissa.toFixed(Math.min(d, 2)).replace('.', ',');
      return mantissaStr + ' × 10' + toSuperscript(exp);
    }

    try {
      return num.toLocaleString('pt-BR', {
        minimumFractionDigits: d,
        maximumFractionDigits: d
      });
    } catch (_err) {
      return num.toFixed(d).replace('.', ',');
    }
  }

  /**
   * Configura um elemento <canvas> para telas de alta densidade (Retina/HiDPI),
   * limitando o DPR a `maxDpr` (padrão 1.5) para equilibrar nitidez cristalina e 60 FPS constantes.
   *
   * @param {HTMLCanvasElement} canvas
   * @param {number} [maxDpr=1.5]
   * @returns {{ ctx: CanvasRenderingContext2D | null, width: number, height: number, dpr: number }}
   */
  function setupHiDPICanvas(canvas, maxDpr) {
    if (!canvas) {
      return { ctx: null, width: 0, height: 0, dpr: 1 };
    }

    const dprCap = typeof maxDpr === 'number' && maxDpr > 0 ? maxDpr : 1.5;
    const dpr = Math.min(window.devicePixelRatio || 1, dprCap);
    const rect = canvas.getBoundingClientRect();
    const parent = canvas.parentElement;

    const cssWidth = rect.width || canvas.clientWidth || (parent ? parent.clientWidth : 0) || 640;
    const cssHeight = rect.height || canvas.clientHeight || (parent ? parent.clientHeight : 0) || 400;

    const width = Math.max(1, Math.round(cssWidth));
    const height = Math.max(1, Math.round(cssHeight));

    const pixelWidth = Math.round(width * dpr);
    const pixelHeight = Math.round(height * dpr);

    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }

    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    return { ctx: ctx, width: width, height: height, dpr: dpr };
  }

  /**
   * Catálogo dos 6 corpos celestes do Laboratório 1 (Malha do Espaço-Tempo).
   * - Os rótulos exibem dados astrofísicos reais (massa, gravidade superficial, velocidade de escape).
   * - `massFactor` e `visualRadius` são calibrados em escala logarítmica/didática para que
   *   desde a Lua até um Buraco Negro sejam exploráveis na mesma malha interativa.
   */
  const CELESTIAL_BODIES = {
    lua: {
      id: 'lua',
      name: 'Lua',
      relativeMassLabel: '0,012 M⊕ (7,35 × 10²² kg)',
      massFactor: 0.35,
      surfaceG: 1.62,
      surfaceGLabel: '1,62 m/s² (16,5% da Terra)',
      escapeKmS: 2.38,
      escapeLabel: '2,38 km/s',
      curvatureLabel: 'Leve',
      visualRadius: 15,
      primaryColor: '#CBD5E1',
      glowColor: 'rgba(203, 213, 225, 0.40)',
      description: 'Mesmo com apenas 1,2% da massa terrestre, a Lua deforma suavemente o espaço-tempo e mantém sondas lunares em órbita estável.'
    },
    terra: {
      id: 'terra',
      name: 'Terra',
      relativeMassLabel: '1,00 M⊕ (5,97 × 10²⁴ kg)',
      massFactor: 1.0,
      surfaceG: 9.81,
      surfaceGLabel: '9,81 m/s² (1,00 g)',
      escapeKmS: 11.19,
      escapeLabel: '11,19 km/s',
      curvatureLabel: 'Moderada',
      visualRadius: 21,
      primaryColor: '#38BDF8',
      glowColor: 'rgba(0, 229, 255, 0.48)',
      description: 'O poço gravitacional da Terra mantém a ISS, satélites GPS e até a Lua presos em órbita — provando que a gravidade vai muito além da atmosfera.'
    },
    jupiter: {
      id: 'jupiter',
      name: 'Júpiter',
      relativeMassLabel: '317,8 M⊕ (1,90 × 10²⁷ kg)',
      massFactor: 2.1,
      surfaceG: 24.79,
      surfaceGLabel: '24,79 m/s² (2,53 g)',
      escapeKmS: 59.5,
      escapeLabel: '59,5 km/s',
      curvatureLabel: 'Forte',
      visualRadius: 28,
      primaryColor: '#F59E0B',
      glowColor: 'rgba(245, 158, 11, 0.48)',
      description: 'O gigante gasoso reúne mais massa que todos os demais planetas somados, criando uma depressão profunda que governa mais de 90 luas.'
    },
    sol: {
      id: 'sol',
      name: 'Sol',
      relativeMassLabel: '332.950 M⊕ (1,99 × 10³⁰ kg)',
      massFactor: 3.4,
      surfaceG: 274.0,
      surfaceGLabel: '274,0 m/s² (27,9 g)',
      escapeKmS: 617.7,
      escapeLabel: '617,7 km/s',
      curvatureLabel: 'Intensa',
      visualRadius: 34,
      primaryColor: '#FBBF24',
      glowColor: 'rgba(251, 191, 36, 0.62)',
      description: 'Com 99,86% da massa do Sistema Solar, o Sol curva o espaço-tempo por bilhões de quilômetros, guiando as órbitas de todos os planetas.'
    },
    'estrela-neutrons': {
      id: 'estrela-neutrons',
      name: 'Estrela de Nêutrons',
      relativeMassLabel: '~1,4 M☉ em R ≈ 10 km',
      massFactor: 4.8,
      surfaceG: 1.9e12,
      surfaceGLabel: '~1,9 × 10¹² m/s² (200 bi g)',
      escapeKmS: 193000,
      escapeLabel: '~193.000 km/s (0,64 c)',
      curvatureLabel: 'Extrema',
      visualRadius: 13,
      primaryColor: '#00E5FF',
      glowColor: 'rgba(139, 92, 246, 0.72)',
      description: 'Um núcleo estelar colapsado que concentra a massa de um Sol no tamanho de uma cidade, gerando um poço gravitacional tão íngreme que encurva a própria luz.'
    },
    'buraco-negro': {
      id: 'buraco-negro',
      name: 'Buraco Negro',
      relativeMassLabel: '10 M☉ (Horizonte ~30 km)',
      massFactor: 6.5,
      surfaceG: Infinity,
      surfaceGLabel: 'Extrema (Horizonte de Eventos)',
      escapeKmS: 299792.458,
      escapeLabel: '≥ 299.792 km/s (Luz não escapa)',
      curvatureLabel: 'Singularidade',
      visualRadius: 20,
      primaryColor: '#05070F',
      glowColor: 'rgba(245, 158, 11, 0.75)',
      description: 'A curvatura do espaço-tempo atinge o limite extremo: após o horizonte de eventos, nenhuma partícula — nem mesmo a luz — consegue escapar.'
    }
  };

  // Publicação no namespace global compartilhado (compatível com file:// e HTTP)
  window.Gravidade = window.Gravidade || {};
  window.Gravidade.Physics = {
    G: G,
    EARTH_MASS: EARTH_MASS,
    EARTH_RADIUS_KM: EARTH_RADIUS_KM,
    EARTH_G0: EARTH_G0,
    EARTH_MU: EARTH_MU,
    EARTH_MU_KM3: EARTH_MU_KM3,
    ASTRONAUT_MASS_KG: ASTRONAUT_MASS_KG,
    gravityAtAltitude: gravityAtAltitude,
    rk4Step: rk4Step,
    formatPtBR: formatPtBR,
    setupHiDPICanvas: setupHiDPICanvas,
    CELESTIAL_BODIES: CELESTIAL_BODIES
  };
})();
