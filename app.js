document.addEventListener('DOMContentLoaded', () => {
  const capture = new KeystrokeCapture();
  const visualizer = new TypingVisualizer();

  let mode = 'standard';
  let passageIndex = 0;
  let freeTimer = 60;
  let testActive = false;
  let testComplete = false;
  let typed = '';
  let timerInterval = null;
  let timeRemaining = 0;
  let liveWpmInterval = null;

  const $ = id => document.getElementById(id);

  const els = {
    modeStandard: $('mode-standard'),
    modeFree: $('mode-free'),
    passageBtns: document.querySelectorAll('.passage-btn'),
    timerBtns: document.querySelectorAll('.timer-btn'),
    passageSelect: $('passage-select'),
    timerSelect: $('timer-select'),
    testArea: $('test-area'),
    promptText: $('prompt-text'),
    freeInput: $('free-input'),
    startPrompt: $('start-prompt'),
    liveStats: $('live-stats'),
    liveWpm: $('live-wpm'),
    liveAccuracy: $('live-accuracy'),
    timerDisplay: $('timer-display'),
    timerValue: $('timer-value'),
    results: $('results'),
    resetBtn: $('reset-btn'),
    personalityType: $('personality-type'),
    personalityDesc: $('personality-desc'),
    statGrid: $('stat-grid'),
    waveformCanvas: $('waveform-canvas'),
    speedCanvas: $('speed-canvas'),
    keyboardHeatmap: $('keyboard-heatmap'),
    digraphContainer: $('digraph-container'),
    fatigueBar: $('fatigue-bar'),
    pauseInsights: $('pause-insights'),
  };

  function init() {
    setMode('standard');
    setPassage(0);
    setFreeTimer(60);

    els.modeStandard.addEventListener('click', () => setMode('standard'));
    els.modeFree.addEventListener('click', () => setMode('free'));

    els.passageBtns.forEach((btn, i) => {
      btn.addEventListener('click', () => setPassage(i));
    });

    els.timerBtns.forEach(btn => {
      btn.addEventListener('click', () => setFreeTimer(parseInt(btn.dataset.time)));
    });

    els.resetBtn.addEventListener('click', reset);

    document.addEventListener('keydown', handleKeyDown);
  }

  function setMode(m) {
    mode = m;
    els.modeStandard.classList.toggle('active', m === 'standard');
    els.modeFree.classList.toggle('active', m === 'free');
    els.passageSelect.style.display = m === 'standard' ? 'flex' : 'none';
    els.timerSelect.style.display = m === 'free' ? 'flex' : 'none';
    reset();
  }

  function setPassage(i) {
    passageIndex = i;
    els.passageBtns.forEach((btn, j) => btn.classList.toggle('active', i === j));
    reset();
  }

  function setFreeTimer(t) {
    freeTimer = t;
    els.timerBtns.forEach(btn => {
      btn.classList.toggle('active', parseInt(btn.dataset.time) === t);
    });
    reset();
  }

  function reset() {
    testActive = false;
    testComplete = false;
    typed = '';
    capture.stop();
    clearInterval(timerInterval);
    clearInterval(liveWpmInterval);

    els.results.classList.remove('visible');
    els.liveStats.style.display = 'none';
    els.startPrompt.style.display = 'block';
    els.timerDisplay.style.display = 'none';

    if (mode === 'standard') {
      els.promptText.style.display = 'block';
      els.freeInput.style.display = 'none';
      renderPrompt();
    } else {
      els.promptText.style.display = 'none';
      els.freeInput.style.display = 'block';
      els.freeInput.value = '';
      els.freeInput.disabled = false;
      els.startPrompt.textContent = 'Start typing to begin...';
    }

    els.liveWpm.textContent = '0';
    els.liveAccuracy.textContent = '100';
  }

  function renderPrompt() {
    const text = PASSAGES[passageIndex].text;
    els.promptText.innerHTML = '';

    for (let i = 0; i < text.length; i++) {
      const span = document.createElement('span');
      span.className = 'char' + (i === 0 ? ' current' : ' pending');
      span.textContent = text[i];
      els.promptText.appendChild(span);
    }
  }

  function handleKeyDown(e) {
    if (testComplete) return;

    if (mode === 'free' && document.activeElement !== els.freeInput) {
      if (e.key.length === 1) els.freeInput.focus();
    }

    if (mode === 'free') {
      handleFreeMode(e);
      return;
    }

    if (e.key === 'Tab' || e.key === 'Escape' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key.length > 1 && e.key !== 'Backspace') return;

    e.preventDefault();

    if (!testActive) startTest();

    const target = PASSAGES[passageIndex].text;

    if (e.key === 'Backspace') {
      if (typed.length > 0) typed = typed.slice(0, -1);
    } else {
      typed += e.key;
    }

    updatePromptDisplay();
    updateLiveStats();

    if (typed.length >= target.length) {
      finishTest();
    }
  }

  function handleFreeMode(e) {
    if (!testActive && e.key.length === 1) {
      startTest();
    }
  }

  function startTest() {
    testActive = true;
    capture.start();
    els.startPrompt.style.display = 'none';
    els.liveStats.style.display = 'flex';

    if (mode === 'free') {
      timeRemaining = freeTimer;
      els.timerDisplay.style.display = 'block';
      els.timerValue.textContent = timeRemaining;

      els.freeInput.addEventListener('input', onFreeInput);

      timerInterval = setInterval(() => {
        timeRemaining--;
        els.timerValue.textContent = timeRemaining;
        if (timeRemaining <= 0) {
          typed = els.freeInput.value;
          finishTest();
        }
      }, 1000);
    }

    liveWpmInterval = setInterval(updateLiveStats, 500);
  }

  function onFreeInput() {
    typed = els.freeInput.value;
    updateLiveStats();
  }

  function updatePromptDisplay() {
    if (mode !== 'standard') return;
    const chars = els.promptText.querySelectorAll('.char');
    const target = PASSAGES[passageIndex].text;

    chars.forEach((span, i) => {
      span.classList.remove('correct', 'incorrect', 'current', 'pending');
      if (i < typed.length) {
        span.classList.add(typed[i] === target[i] ? 'correct' : 'incorrect');
      } else if (i === typed.length) {
        span.classList.add('current');
      } else {
        span.classList.add('pending');
      }
    });
  }

  function updateLiveStats() {
    const duration = capture.getDuration() / 1000;
    if (duration > 0) {
      const words = typed.length / 5;
      const wpm = Math.round(words / (duration / 60));
      els.liveWpm.textContent = wpm;
    }

    if (mode === 'standard') {
      const target = PASSAGES[passageIndex].text;
      const len = Math.min(typed.length, target.length);
      let correct = 0;
      for (let i = 0; i < len; i++) {
        if (typed[i] === target[i]) correct++;
      }
      els.liveAccuracy.textContent = len > 0 ? Math.round((correct / len) * 100) : 100;
    }
  }

  function finishTest() {
    testActive = false;
    testComplete = true;
    capture.stop();
    clearInterval(timerInterval);
    clearInterval(liveWpmInterval);

    if (mode === 'free') {
      els.freeInput.disabled = true;
      els.freeInput.removeEventListener('input', onFreeInput);
    }

    const target = mode === 'standard' ? PASSAGES[passageIndex].text : null;
    const analyzer = new TypingAnalyzer(capture.getEvents(), typed, target);
    const analysis = analyzer.analyze();

    renderResults(analysis);
  }

  function renderResults(a) {
    els.results.classList.add('visible');

    // Personality
    els.personalityType.textContent = a.personality.type;
    els.personalityDesc.textContent = a.personality.description;

    // Stats
    els.statGrid.innerHTML = '';
    const stats = [
      { value: a.netWpm || a.wpm, label: 'Net WPM', cls: 'accent' },
      { value: a.wpm, label: 'Gross WPM', cls: '' },
      { value: `${a.accuracy}%`, label: 'Accuracy', cls: a.accuracy >= 95 ? 'success' : a.accuracy >= 85 ? 'warning' : 'error' },
      { value: `${a.rhythm.consistency}%`, label: 'Rhythm', cls: a.rhythm.consistency >= 70 ? 'success' : 'warning' },
      { value: `${Math.round(a.duration)}s`, label: 'Duration', cls: '' },
      { value: a.totalKeystrokes, label: 'Keystrokes', cls: '' },
      { value: a.errorCount, label: 'Corrections', cls: a.errorCount > 10 ? 'error' : '' },
      { value: a.bursts.count, label: 'Bursts', cls: '' },
    ];

    for (const s of stats) {
      const card = document.createElement('div');
      card.className = 'stat-card';
      card.innerHTML = `<div class="value ${s.cls}">${s.value}</div><div class="label">${s.label}</div>`;
      els.statGrid.appendChild(card);
    }

    // Waveform
    setTimeout(() => {
      visualizer.drawRhythmWaveform(els.waveformCanvas, a);
      visualizer.drawSpeedChart(els.speedCanvas, a.speedOverTime);
      visualizer.drawKeyboardHeatmap(els.keyboardHeatmap, a.keyHeatmap);
      visualizer.drawDigraphTable(els.digraphContainer, a.digraphs);
    }, 50);

    // Fatigue
    els.fatigueBar.innerHTML = '';
    if (a.fatigue.segments.length > 0) {
      for (const seg of a.fatigue.segments) {
        const div = document.createElement('div');
        div.className = 'fatigue-segment';
        div.innerHTML = `<div class="q-label">Q${seg.quarter}</div><div class="q-wpm">${seg.wpm}</div>`;
        els.fatigueBar.appendChild(div);
      }
      if (a.fatigue.detected) {
        const note = document.createElement('p');
        note.style.cssText = 'text-align:center;color:var(--warning);font-size:13px;margin-top:8px;';
        note.textContent = `Speed dropped ${a.fatigue.dropPercent}% from start to finish — fatigue detected.`;
        els.fatigueBar.appendChild(note);
      }
    }

    // Pauses
    els.pauseInsights.innerHTML = '';
    if (a.pauses.count > 0) {
      const lines = [
        `<strong>${a.pauses.count}</strong> pauses detected (>${300}ms gaps)`,
        `Average pause: <strong>${a.pauses.avgDuration}ms</strong>, longest: <strong>${a.pauses.longestPause}ms</strong>`,
      ];

      const ctx = a.pauses.byContext;
      const contextParts = [];
      if (ctx['after-punctuation']) contextParts.push(`${ctx['after-punctuation']} after punctuation`);
      if (ctx['after-space']) contextParts.push(`${ctx['after-space']} after spaces`);
      if (ctx['after-comma']) contextParts.push(`${ctx['after-comma']} after commas`);
      if (ctx['mid-word']) contextParts.push(`${ctx['mid-word']} mid-word`);
      if (contextParts.length > 0) lines.push(`Where you pause: ${contextParts.join(', ')}`);

      for (const line of lines) {
        const p = document.createElement('p');
        p.innerHTML = line;
        els.pauseInsights.appendChild(p);
      }
    }

    // Scroll to results
    els.results.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  init();
});
