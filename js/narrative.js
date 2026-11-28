/**
 * narrative.js
 * Interações narrativas e educacionais em Português (Brasil):
 * 1. Mini-desafio do Hero (#hero-challenge)
 * 2. Explorador interativo da fórmula g = (G · M) / (R + h)²
 * 3. Ponte interativa Newton vs. Einstein
 * 4. Quiz final "Mito ou Verdade?" (#quiz-container) e persistência do rodapé
 */
(function () {
  'use strict';

  window.Gravidade = window.Gravidade || {};

  // =========================================================================
  // UTILITÁRIO: ROLAGEM SUAVE RESPEITANDO PREFERS-REDUCED-MOTION
  // =========================================================================
  function smoothScrollToTarget(selector) {
    var target = document.querySelector(selector);
    if (!target) return;

    var reducedMotion = Boolean(
      window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );

    try {
      target.scrollIntoView({
        behavior: reducedMotion ? 'auto' : 'smooth',
        block: 'start'
      });
    } catch (_err) {
      target.scrollIntoView();
    }
  }

  // =========================================================================
  // 1. HERO MINI-CHALLENGE (#hero-challenge)
  // =========================================================================
  function initHeroChallenge() {
    var container = document.getElementById('hero-challenge');
    var feedbackBox = document.getElementById('hero-challenge-feedback');
    var startBtn = document.getElementById('hero-start-btn');

    // Rolagem suave para #ciencia no botão CTA (preservado mesmo dentro do feedback)
    if (startBtn) {
      startBtn.addEventListener('click', function (event) {
        var href = startBtn.getAttribute('href');
        var targetSelector = href && href.charAt(0) === '#' ? href : '#ciencia';
        if (document.querySelector(targetSelector)) {
          event.preventDefault();
          smoothScrollToTarget(targetSelector);
        }
      });
    }

    if (!container) return;

    var optionButtons = Array.prototype.slice.call(
      container.querySelectorAll('.hero-quiz-btn')
    );
    if (!optionButtons.length) return;

    var FEEDBACK_COPY = {
      '89': {
        badge: 'Acertou em cheio! ~89% da gravidade da Terra!',
        text:
          'A 400 km de altitude, a gravidade terrestre ainda vale cerca de 8,69 m/s² (~89% dos 9,81 m/s² na superfície). Os astronautas flutuam não porque a gravidade sumiu, mas porque a Estação Espacial Internacional (ISS) está em queda livre contínua ao redor da Terra a ~27.600 km/h!'
      },
      '0': {
        badge: 'Mito desmascarado! Na verdade ainda restam ~89%!',
        text:
          'Muita gente acha que não há gravidade no espaço porque os astronautas flutuam. Mas, a 400 km de altura, a gravidade da Terra ainda é de ~8,7 m/s² (~89% da superfície)! A sensação de ausência de peso (imponderabilidade) acontece porque a ISS e os astronautas caem continuamente juntos em órbita a ~27.600 km/h.'
      },
      '15': {
        badge: 'Ainda é muito mais forte: ~89% da gravidade terrestre!',
        text:
          '400 km parece bem alto, mas equivale a apenas ~6,3% do raio da Terra (6.371 km). Por isso, na ISS a gravidade ainda chega a ~8,7 m/s² (~89% da superfície)! Astronautas flutuam devido à imponderabilidade — um estado de queda livre contínua em órbita a ~27.600 km/h.'
      }
    };

    /**
     * Atualiza o conteúdo textual dentro de #hero-challenge-feedback sem
     * destruir o botão #hero-start-btn caso ele esteja dentro da caixa.
     */
    function renderFeedbackContent(copy) {
      if (!feedbackBox) return;

      // Procura por um contêiner de texto dedicado já existente no HTML
      var dedicatedText =
        feedbackBox.querySelector('#hero-challenge-feedback-text') ||
        feedbackBox.querySelector('#hero-feedback-text') ||
        feedbackBox.querySelector('.hero-feedback-text') ||
        feedbackBox.querySelector('.feedback-text');

      var dedicatedTitle =
        feedbackBox.querySelector('#hero-challenge-feedback-title') ||
        feedbackBox.querySelector('.hero-feedback-title') ||
        feedbackBox.querySelector('.feedback-title');

      if (dedicatedTitle && dedicatedText) {
        dedicatedTitle.textContent = copy.badge;
        dedicatedText.textContent = copy.text;
        return;
      }

      if (dedicatedText) {
        dedicatedText.innerHTML =
          '<strong>' + copy.badge + '</strong> ' + copy.text;
        return;
      }

      // Caso o HTML tenha parágrafos internos (sem conter #hero-start-btn)
      var paragraphs = feedbackBox.querySelectorAll('p');
      var safeParagraphs = [];
      for (var p = 0; p < paragraphs.length; p++) {
        if (!startBtn || !paragraphs[p].contains(startBtn)) {
          safeParagraphs.push(paragraphs[p]);
        }
      }

      if (safeParagraphs.length >= 2) {
        safeParagraphs[0].innerHTML = '<strong>' + copy.badge + '</strong>';
        safeParagraphs[1].textContent = copy.text;
        return;
      }

      if (safeParagraphs.length === 1) {
        safeParagraphs[0].innerHTML =
          '<strong>' + copy.badge + '</strong><br>' + copy.text;
        return;
      }

      // Fallback genérico: cria/reutiliza um bloco .hero-feedback-body antes do #hero-start-btn
      var bodyBlock = feedbackBox.querySelector('.hero-feedback-body');
      if (!bodyBlock) {
        bodyBlock = document.createElement('div');
        bodyBlock.className = 'hero-feedback-body';

        if (startBtn && feedbackBox.contains(startBtn)) {
          // Insere logo antes do ancestral direto de startBtn dentro de feedbackBox
          var anchorNode = startBtn;
          while (anchorNode.parentNode && anchorNode.parentNode !== feedbackBox) {
            anchorNode = anchorNode.parentNode;
          }
          feedbackBox.insertBefore(bodyBlock, anchorNode);
        } else {
          feedbackBox.appendChild(bodyBlock);
        }
      }

      bodyBlock.innerHTML =
        '<p class="hero-feedback-headline"><strong>' +
        copy.badge +
        '</strong></p>' +
        '<p class="hero-feedback-detail">' +
        copy.text +
        '</p>';
    }

    function handleHeroAnswer(clickedBtn) {
      var chosen = String(clickedBtn.getAttribute('data-answer') || '').trim();
      var isCorrect = chosen === '89';

      for (var i = 0; i < optionButtons.length; i++) {
        var btn = optionButtons[i];
        var val = String(btn.getAttribute('data-answer') || '').trim();

        btn.classList.remove('is-correct', 'is-wrong', 'is-selected');
        btn.setAttribute('aria-pressed', btn === clickedBtn ? 'true' : 'false');

        if (val === '89') {
          btn.classList.add('is-correct');
        }
        if (btn === clickedBtn) {
          btn.classList.add('is-selected');
          if (!isCorrect) {
            btn.classList.add('is-wrong');
          }
        }
      }

      if (feedbackBox) {
        var copy = FEEDBACK_COPY[chosen] || FEEDBACK_COPY['0'];
        renderFeedbackContent(copy);

        feedbackBox.classList.remove('is-hidden', 'is-correct', 'is-wrong');
        feedbackBox.classList.add(isCorrect ? 'is-correct' : 'is-wrong');
        feedbackBox.setAttribute('aria-live', 'polite');
      }
    }

    for (var i = 0; i < optionButtons.length; i++) {
      optionButtons[i].setAttribute('aria-pressed', 'false');
      optionButtons[i].addEventListener('click', function () {
        handleHeroAnswer(this);
      });
    }
  }

  // =========================================================================
  // 2. EXPLORADOR INTERATIVO DA FÓRMULA g = (G · M) / (R + h)²
  // =========================================================================
  function initFormulaExplorer() {
    var termButtons = Array.prototype.slice.call(
      document.querySelectorAll('.formula-term')
    );
    var symbolEl = document.getElementById('formula-term-symbol');
    var nameEl = document.getElementById('formula-term-name');
    var valueEl = document.getElementById('formula-term-value');
    var descEl = document.getElementById('formula-term-desc');

    if (!termButtons.length) return;

    var TERMS_DATA = {
      g: {
        symbol: 'g',
        name: 'Aceleração da Gravidade',
        value: '9,81 m/s² na superfície · 8,69 m/s² (~89%) na ISS a 400 km',
        desc:
          'Mede a intensidade do campo gravitacional em uma determinada altitude. Mesmo a 400 km acima do solo, a Terra ainda puxa a Estação Espacial com quase 89% da gravidade que sentimos aqui embaixo.'
      },
      G: {
        symbol: 'G',
        name: 'Constante da Gravitação Universal',
        value: '6,674 × 10⁻¹¹ N·m²/kg²',
        desc:
          'Constante fundamental da natureza que mede a intensidade intrínseca da gravidade em todo o universo. Seu valor é o mesmo na Terra, na Lua, em Júpiter ou próximo a um buraco negro.'
      },
      M: {
        symbol: 'M',
        name: 'Massa do Corpo Celeste',
        value: 'Terra: 5,97 × 10²⁴ kg',
        desc:
          'Quanto maior a massa do astro, mais intenso é o seu campo gravitacional e mais profunda é a curvatura que ele produz no tecido do espaço-tempo.'
      },
      R: {
        symbol: 'R',
        name: 'Raio do Planeta',
        value: 'Terra: 6.371 km',
        desc:
          'Na lei da gravitação, a distância é sempre medida a partir do centro de massa do planeta — e não da superfície! Ao nível do mar, você já está a 6.371 km do centro da Terra.'
      },
      h: {
        symbol: 'h',
        name: 'Altitude acima da Superfície',
        value: 'ISS: 400 km',
        desc:
          'Como 400 km é pequeno comparado aos 6.371 km do raio terrestre, a distância total (R + h) aumenta apenas ~6,3%. Por isso quase toda a gravidade da Terra continua atuando na órbita da ISS!'
      }
    };

    var activeTerm = '';

    function selectTerm(termKey) {
      var info = TERMS_DATA[termKey];
      if (!info) return;

      activeTerm = termKey;

      for (var i = 0; i < termButtons.length; i++) {
        var btn = termButtons[i];
        var key = btn.getAttribute('data-term');
        var isActive = key === termKey;
        btn.classList.toggle('is-active', isActive);
        btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
      }

      if (symbolEl) symbolEl.textContent = info.symbol;
      if (nameEl) nameEl.textContent = info.name;
      if (valueEl) valueEl.textContent = info.value;
      if (descEl) descEl.textContent = info.desc;
    }

    for (var i = 0; i < termButtons.length; i++) {
      (function (btn) {
        var termKey = btn.getAttribute('data-term');
        if (!termKey) return;

        btn.addEventListener('mouseenter', function () {
          if (activeTerm !== termKey) {
            selectTerm(termKey);
          }
        });

        btn.addEventListener('focus', function () {
          selectTerm(termKey);
        });

        btn.addEventListener('click', function () {
          selectTerm(termKey);
        });
      })(termButtons[i]);
    }

    // Inicializa com "g" ativo ao carregar
    selectTerm('g');
  }

  // =========================================================================
  // 3. PONTE INTERATIVA: NEWTON VS. EINSTEIN
  // =========================================================================
  function initParadigmBridge() {
    var cards = Array.prototype.slice.call(
      document.querySelectorAll('.paradigm-card[data-paradigm]')
    );
    var buttons = Array.prototype.slice.call(
      document.querySelectorAll('.paradigm-btn')
    );
    var detailEl = document.getElementById('paradigm-detail');

    if (!cards.length && !buttons.length) return;

    function getParadigmKey(el) {
      if (!el) return '';
      var direct = el.getAttribute('data-paradigm');
      if (direct) return direct;
      var parentCard = el.closest ? el.closest('.paradigm-card[data-paradigm]') : null;
      return parentCard ? parentCard.getAttribute('data-paradigm') || '' : '';
    }

    var PARADIGM_COPY = {
      newton: {
        title: 'Ponte com Newton — Gravidade como Força e Queda Livre Orbital',
        body:
          'As leis de Newton explicam com precisão por que satélites, a ISS e a Lua permanecem em órbita: a gravidade puxa continuamente o corpo em direção ao centro da Terra enquanto sua alta velocidade tangencial o faz "errar" o planeta sem parar. Teste essa ideia ao vivo no ',
        linkHref: '#lab-canhao',
        linkLabel: 'Laboratório 2: Canhão de Newton →',
        bridgeNote:
          ' E para visualizar o mesmo fenômeno como geometria do cosmos, explore também o Laboratório 1.'
      },
      einstein: {
        title: 'Ponte com Einstein — Gravidade como Curvatura do Espaço-Tempo',
        body:
          'Na Relatividade Geral, a massa e a energia encurvam o próprio tecido do espaço-tempo, e objetos em órbita apenas seguem as trajetórias livres (geodésicas) dessa geometria curva. Ambas as visões concordam nas órbitas planetárias, mas Einstein vai além — prevendo estrelas de nêutrons e buracos negros. Experimente no ',
        linkHref: '#lab-malha',
        linkLabel: 'Laboratório 1: Malha do Espaço-Tempo →',
        bridgeNote:
          ' Depois compare com a força centrípeta no Laboratório 2: Canhão de Newton!'
      }
    };

    function selectParadigm(key) {
      var data = PARADIGM_COPY[key];
      if (!data) return;

      for (var i = 0; i < cards.length; i++) {
        var isMatch = getParadigmKey(cards[i]) === key;
        cards[i].classList.toggle('is-active', isMatch);
      }

      for (var j = 0; j < buttons.length; j++) {
        var isBtnMatch = getParadigmKey(buttons[j]) === key;
        buttons[j].classList.toggle('is-active', isBtnMatch);
        buttons[j].setAttribute('aria-pressed', isBtnMatch ? 'true' : 'false');
      }

      if (detailEl) {
        var innerMarkup =
          '<strong>' +
          data.title +
          ':</strong> ' +
          data.body +
          '<a href="' +
          data.linkHref +
          '" class="paradigm-jump-link">' +
          data.linkLabel +
          '</a>' +
          data.bridgeNote;

        detailEl.innerHTML =
          detailEl.tagName === 'P' ? innerMarkup : '<p>' + innerMarkup + '</p>';

        var jumpLink = detailEl.querySelector('.paradigm-jump-link');
        if (jumpLink) {
          jumpLink.addEventListener('click', function (e) {
            e.preventDefault();
            smoothScrollToTarget(data.linkHref);
          });
        }
      }
    }

    for (var i = 0; i < buttons.length; i++) {
      (function (btn) {
        var key = getParadigmKey(btn);
        if (!key) return;
        btn.addEventListener('click', function (e) {
          e.stopPropagation();
          selectParadigm(key);
        });
      })(buttons[i]);
    }

    for (var j = 0; j < cards.length; j++) {
      (function (card) {
        var key = getParadigmKey(card);
        if (!key) return;
        card.addEventListener('click', function (e) {
          // Não interfere se o usuário clicar em um link dentro do card
          if (e.target && e.target.closest && e.target.closest('a')) return;
          selectParadigm(key);
        });
      })(cards[j]);
    }

    // Respeita o paradigma já marcado como ativo no HTML ou inicia em "newton"
    var initialKey = 'newton';
    for (var k = 0; k < cards.length; k++) {
      if (cards[k].classList.contains('is-active')) {
        initialKey = getParadigmKey(cards[k]) || 'newton';
        break;
      }
    }
    selectParadigm(initialKey);
  }

  // =========================================================================
  // 4. QUIZ FINAL "MITO OU VERDADE?" (#quiz-container)
  // =========================================================================
  function initQuiz() {
    var container = document.getElementById('quiz-container');
    if (!container) return;

    var progressText = document.getElementById('quiz-progress-text');
    var progressBar = document.getElementById('quiz-progress-bar');
    var quizCard = document.getElementById('quiz-card');
    var questionNumberEl = document.getElementById('quiz-question-number');
    var questionTextEl = document.getElementById('quiz-question-text');
    var optionsEl = document.getElementById('quiz-options');

    var explanationBox = document.getElementById('quiz-explanation');
    var explanationBadge = document.getElementById('quiz-explanation-badge');
    var explanationText = document.getElementById('quiz-explanation-text');
    var nextBtn = document.getElementById('quiz-next-btn');

    var resultBox = document.getElementById('quiz-result');
    var scoreValueEl = document.getElementById('quiz-score-value');
    var scoreTitleEl = document.getElementById('quiz-score-title');
    var scoreMessageEl = document.getElementById('quiz-score-message');
    var restartBtn = document.getElementById('quiz-restart-btn');

    var QUESTIONS = [
      {
        statement:
          'Astronautas flutuam na Estação Espacial Internacional porque estão longe demais da gravidade da Terra.',
        answer: 'mito',
        explanation:
          'MITO! A 400 km de altitude, a gravidade terrestre ainda atua com cerca de 89% da intensidade da superfície (~8,69 m/s²). Os astronautas flutuam porque a ISS e tudo dentro dela estão em queda livre contínua ao redor do planeta a ~27.600 km/h (imponderabilidade).'
      },
      {
        statement:
          'A Lua permanece em órbita ao redor da Terra graças à força gravitacional terrestre que atua a 384.400 km de distância.',
        answer: 'verdade',
        explanation:
          'VERDADE! A gravidade tem alcance infinito e diminui com o inverso do quadrado da distância. Mesmo a 384.400 km, a atração da Terra (~0,0026 m/s²) é exatamente o suficiente para curvar continuamente a trajetória da Lua em órbita.'
      },
      {
        statement:
          'Na visão da Relatividade Geral de Einstein, a gravidade é resultado da curvatura do tecido do espaço-tempo causada pela massa e energia.',
        answer: 'verdade',
        explanation:
          'VERDADE! Para Einstein, massa e energia deformam a própria geometria do espaço-tempo. Planetas, sondas em órbita e até feixes de luz seguem trajetórias livres — chamadas geodésicas — nesse espaço-tempo curvo.'
      },
      {
        statement:
          'Se construíssemos uma torre estática de 400 km de altura (na mesma altitude da ISS), uma pessoa no topo flutuaria sem peso.',
        answer: 'mito',
        explanation:
          'MITO! Sem velocidade orbital horizontal (~7,67 km/s), a pessoa na torre não estaria em queda livre. Ela sentiria quase 89% do seu peso normal: alguém de 70 kg pesaria cerca de 608 N (~62 kgf) no topo da torre!'
      }
    ];

    var currentIndex = 0;
    var score = 0;
    var answeredCurrent = false;

    function getRank(points, total) {
      if (points === total) {
        return {
          title: 'Astrofísico(a) em Órbita!',
          message:
            'Pontuação perfeita! Você domina a diferença entre gravidade real e imponderabilidade, e entende como Newton e Einstein explicam o universo em movimento.'
        };
      }
      if (points === total - 1) {
        return {
          title: 'Engenheiro(a) Espacial!',
          message:
            'Excelente resultado! Você desvendou quase todos os mitos sobre a gravidade no espaço — falta muito pouco para a órbita perfeita.'
        };
      }
      if (points >= 2) {
        return {
          title: 'Explorador(a) Cósmico(a)!',
          message:
            'Bom progresso! Vale revisitar o Canhão de Newton e o Elevador Espacial para consolidar por que a gravidade nunca chega a zero no espaço.'
        };
      }
      return {
        title: 'Cadete em Missão!',
        message:
          'Esses mitos enganam quase todo mundo — afinal, ver astronautas flutuando engana nossa intuição! Explore os 3 laboratórios interativos acima e tente novamente.'
      };
    }

    function updateProgress(stepIndex) {
      var total = QUESTIONS.length;
      var shownNumber = Math.min(stepIndex + 1, total);
      var pct = Math.round((shownNumber / total) * 100);

      if (progressText) {
        progressText.textContent = 'Pergunta ' + shownNumber + ' de ' + total;
      }
      if (progressBar) {
        if (progressBar.tagName === 'PROGRESS') {
          progressBar.max = 100;
          progressBar.value = pct;
        } else {
          progressBar.style.width = pct + '%';
        }
        progressBar.setAttribute('aria-valuenow', String(pct));
      }
    }

    function renderQuestion() {
      answeredCurrent = false;
      var q = QUESTIONS[currentIndex];
      updateProgress(currentIndex);

      if (quizCard) quizCard.classList.remove('is-hidden');
      if (resultBox) resultBox.classList.add('is-hidden');
      if (explanationBox) {
        explanationBox.classList.add('is-hidden');
        explanationBox.classList.remove('is-correct', 'is-wrong');
      }

      if (questionNumberEl) {
        questionNumberEl.textContent =
          'Afirmação 0' + (currentIndex + 1) + ' / 0' + QUESTIONS.length;
      }
      if (questionTextEl) {
        questionTextEl.textContent = q.statement;
      }

      if (optionsEl) {
        optionsEl.innerHTML = '';

        var choices = [
          { value: 'mito', label: 'Mito', hint: 'Falso' },
          { value: 'verdade', label: 'Verdade', hint: 'Verdadeiro' }
        ];

        for (var i = 0; i < choices.length; i++) {
          (function (choice) {
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.className =
              'quiz-option-btn quiz-option-' + choice.value;
            btn.setAttribute('data-choice', choice.value);
            btn.innerHTML =
              '<span class="quiz-option-label">' + choice.label + '</span>';

            btn.addEventListener('click', function () {
              handleAnswer(choice.value, btn);
            });

            optionsEl.appendChild(btn);
          })(choices[i]);
        }
      }
    }

    function handleAnswer(selectedValue, clickedBtn) {
      if (answeredCurrent) return;
      answeredCurrent = true;

      var q = QUESTIONS[currentIndex];
      var isCorrect = selectedValue === q.answer;
      if (isCorrect) {
        score += 1;
      }

      if (optionsEl) {
        var allBtns = optionsEl.querySelectorAll('button');
        for (var i = 0; i < allBtns.length; i++) {
          var b = allBtns[i];
          var val = b.getAttribute('data-choice');
          b.disabled = true;

          if (val === q.answer) {
            b.classList.add('is-correct');
          }
          if (b === clickedBtn) {
            b.classList.add('is-selected');
            if (!isCorrect) {
              b.classList.add('is-wrong');
            }
          }
        }
      }

      if (explanationBadge) {
        explanationBadge.textContent = isCorrect ? 'Correto!' : 'Atenção!';
        explanationBadge.classList.remove('is-correct', 'is-wrong');
        explanationBadge.classList.add(isCorrect ? 'is-correct' : 'is-wrong');
      }

      if (explanationText) {
        explanationText.textContent = q.explanation;
      }

      if (nextBtn) {
        var isLast = currentIndex >= QUESTIONS.length - 1;
        nextBtn.textContent = isLast
          ? 'Ver Resultado Final →'
          : 'Próxima Pergunta →';
      }

      if (explanationBox) {
        explanationBox.classList.remove('is-hidden', 'is-correct', 'is-wrong');
        explanationBox.classList.add(isCorrect ? 'is-correct' : 'is-wrong');
      }
    }

    function showResults() {
      if (quizCard) quizCard.classList.add('is-hidden');
      if (explanationBox) explanationBox.classList.add('is-hidden');
      if (resultBox) resultBox.classList.remove('is-hidden');

      if (progressText) {
        progressText.textContent = 'Quiz Concluído!';
      }
      if (progressBar) {
        if (progressBar.tagName === 'PROGRESS') {
          progressBar.max = 100;
          progressBar.value = 100;
        } else {
          progressBar.style.width = '100%';
        }
        progressBar.setAttribute('aria-valuenow', '100');
      }

      var rank = getRank(score, QUESTIONS.length);
      if (scoreValueEl) {
        scoreValueEl.textContent = score + ' / ' + QUESTIONS.length;
      }
      if (scoreTitleEl) {
        scoreTitleEl.textContent = rank.title;
      }
      if (scoreMessageEl) {
        scoreMessageEl.textContent = rank.message;
      }
    }

    if (nextBtn) {
      nextBtn.addEventListener('click', function () {
        if (!answeredCurrent) return;
        if (currentIndex < QUESTIONS.length - 1) {
          currentIndex += 1;
          renderQuestion();
        } else {
          showResults();
        }
      });
    }

    if (restartBtn) {
      restartBtn.addEventListener('click', function () {
        currentIndex = 0;
        score = 0;
        renderQuestion();
      });
    }

    renderQuestion();
  }

  // =========================================================================
  // 5. IDENTIFICAÇÃO DO ALUNO NO RODAPÉ (LOCALSTORAGE SEGURO)
  // =========================================================================
  function initStudentTagPersistence() {
    var nameInput = document.getElementById('student-name-input');
    var classInput = document.getElementById('student-class-input');

    var KEY_NAME = 'gravidade_student_name';
    var KEY_CLASS = 'gravidade_student_class';

    function safeGet(key) {
      try {
        return window.localStorage ? window.localStorage.getItem(key) || '' : '';
      } catch (_err) {
        return '';
      }
    }

    function safeSet(key, val) {
      try {
        if (window.localStorage) {
          window.localStorage.setItem(key, val);
        }
      } catch (_err) {
        // Ignora ambientes file:// ou navegação privada com restrição de storage
      }
    }

    if (nameInput) {
      var savedName = safeGet(KEY_NAME);
      if (savedName && !nameInput.value) {
        nameInput.value = savedName;
      }
      nameInput.addEventListener('input', function () {
        safeSet(KEY_NAME, nameInput.value);
      });
      nameInput.addEventListener('change', function () {
        safeSet(KEY_NAME, nameInput.value);
      });
    }

    if (classInput) {
      var savedClass = safeGet(KEY_CLASS);
      if (savedClass && !classInput.value) {
        classInput.value = savedClass;
      }
      classInput.addEventListener('input', function () {
        safeSet(KEY_CLASS, classInput.value);
      });
      classInput.addEventListener('change', function () {
        safeSet(KEY_CLASS, classInput.value);
      });
    }
  }

  // =========================================================================
  // INICIALIZAÇÃO
  // =========================================================================
  function boot() {
    initHeroChallenge();
    initFormulaExplorer();
    initParadigmBridge();
    initQuiz();
    initStudentTagPersistence();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
