class TypingAnalyzer {
  constructor(events, typed, target) {
    this.events = events;
    this.typed = typed;
    this.target = target;
    this.downEvents = events.filter(e => e.type === 'down' && e.key !== '⌫');
    this.allDownEvents = events.filter(e => e.type === 'down');
    this.upEvents = events.filter(e => e.type === 'up');
  }

  analyze() {
    return {
      wpm: this.calcWPM(),
      netWpm: this.calcNetWPM(),
      accuracy: this.calcAccuracy(),
      duration: this.calcDuration(),
      totalKeystrokes: this.allDownEvents.length,
      errorCount: this.allDownEvents.filter(e => e.key === '⌫').length,
      rhythm: this.calcRhythm(),
      digraphs: this.calcDigraphs(),
      bursts: this.calcBursts(),
      fatigue: this.calcFatigue(),
      pauses: this.calcPauses(),
      keyHeatmap: this.calcKeyHeatmap(),
      speedOverTime: this.calcSpeedOverTime(),
      personality: this.classifyPersonality(),
    };
  }

  calcDuration() {
    if (this.allDownEvents.length < 2) return 0;
    return (this.allDownEvents[this.allDownEvents.length - 1].elapsed - this.allDownEvents[0].elapsed) / 1000;
  }

  calcWPM() {
    const duration = this.calcDuration();
    if (duration === 0) return 0;
    const words = this.typed.length / 5;
    return Math.round(words / (duration / 60));
  }

  calcNetWPM() {
    const duration = this.calcDuration();
    if (duration === 0) return 0;
    const errors = this.countErrors();
    const grossWords = this.typed.length / 5;
    const net = Math.max(0, grossWords - errors) / (duration / 60);
    return Math.round(net);
  }

  calcAccuracy() {
    if (!this.target || this.target.length === 0) return 100;
    const len = Math.min(this.typed.length, this.target.length);
    let correct = 0;
    for (let i = 0; i < len; i++) {
      if (this.typed[i] === this.target[i]) correct++;
    }
    return len > 0 ? Math.round((correct / len) * 100) : 100;
  }

  countErrors() {
    if (!this.target) return 0;
    const len = Math.min(this.typed.length, this.target.length);
    let errors = 0;
    for (let i = 0; i < len; i++) {
      if (this.typed[i] !== this.target[i]) errors++;
    }
    return errors;
  }

  calcRhythm() {
    const intervals = [];
    for (let i = 1; i < this.downEvents.length; i++) {
      const dt = this.downEvents[i].elapsed - this.downEvents[i - 1].elapsed;
      if (dt > 0 && dt < 2000) intervals.push(dt);
    }
    if (intervals.length < 2) return { mean: 0, stdDev: 0, consistency: 100, intervals };

    const mean = intervals.reduce((a, b) => a + b, 0) / intervals.length;
    const variance = intervals.reduce((sum, v) => sum + (v - mean) ** 2, 0) / intervals.length;
    const stdDev = Math.sqrt(variance);
    const cv = mean > 0 ? stdDev / mean : 0;
    const consistency = Math.round(Math.max(0, (1 - cv) * 100));

    return { mean: Math.round(mean), stdDev: Math.round(stdDev), consistency, intervals };
  }

  calcDigraphs() {
    const digraphTimes = new Map();

    for (const ev of this.downEvents) {
      if (ev.digraph) {
        if (!digraphTimes.has(ev.digraph)) digraphTimes.set(ev.digraph, []);
        digraphTimes.get(ev.digraph).push(ev.flightTime);
      }
    }

    const digraphs = [];
    for (const [pair, times] of digraphTimes) {
      if (times.length === 0) continue;
      const avg = times.reduce((a, b) => a + b, 0) / times.length;
      digraphs.push({ pair, avg: Math.round(avg), count: times.length });
    }

    digraphs.sort((a, b) => a.avg - b.avg);

    return {
      fastest: digraphs.filter(d => d.count >= 1).slice(0, 10),
      slowest: digraphs.filter(d => d.count >= 1).slice(-10).reverse(),
      all: digraphs,
    };
  }

  calcBursts() {
    const PAUSE_THRESHOLD = 200;
    const bursts = [];
    let currentBurst = [];

    for (let i = 0; i < this.downEvents.length; i++) {
      if (i === 0) {
        currentBurst.push(this.downEvents[i]);
        continue;
      }

      const gap = this.downEvents[i].elapsed - this.downEvents[i - 1].elapsed;
      if (gap < PAUSE_THRESHOLD) {
        currentBurst.push(this.downEvents[i]);
      } else {
        if (currentBurst.length >= 2) bursts.push([...currentBurst]);
        currentBurst = [this.downEvents[i]];
      }
    }
    if (currentBurst.length >= 2) bursts.push(currentBurst);

    const burstLengths = bursts.map(b => b.length);
    const burstSpeeds = bursts.map(b => {
      const dur = b[b.length - 1].elapsed - b[0].elapsed;
      return dur > 0 ? (b.length / (dur / 1000)) * 12 : 0; // chars/sec * 12 = WPM-ish
    });

    const avgLength = burstLengths.length > 0
      ? Math.round(burstLengths.reduce((a, b) => a + b, 0) / burstLengths.length)
      : 0;
    const avgBurstSpeed = burstSpeeds.length > 0
      ? Math.round(burstSpeeds.reduce((a, b) => a + b, 0) / burstSpeeds.length)
      : 0;

    return {
      count: bursts.length,
      avgLength,
      avgBurstSpeed,
      bursts: bursts.map(b => ({
        start: b[0].elapsed,
        end: b[b.length - 1].elapsed,
        length: b.length,
      })),
    };
  }

  calcFatigue() {
    if (this.downEvents.length < 20) return { detected: false, segments: [] };

    const segmentCount = 4;
    const perSegment = Math.floor(this.downEvents.length / segmentCount);
    const segments = [];

    for (let s = 0; s < segmentCount; s++) {
      const start = s * perSegment;
      const end = s === segmentCount - 1 ? this.downEvents.length : (s + 1) * perSegment;
      const slice = this.downEvents.slice(start, end);

      const intervals = [];
      for (let i = 1; i < slice.length; i++) {
        const dt = slice[i].elapsed - slice[i - 1].elapsed;
        if (dt > 0 && dt < 2000) intervals.push(dt);
      }

      const avg = intervals.length > 0
        ? intervals.reduce((a, b) => a + b, 0) / intervals.length
        : 0;

      const dur = slice.length > 1 ? (slice[slice.length - 1].elapsed - slice[0].elapsed) / 1000 : 0;
      const wpm = dur > 0 ? Math.round((slice.length / 5) / (dur / 60)) : 0;

      segments.push({ quarter: s + 1, avgInterval: Math.round(avg), wpm });
    }

    const firstWpm = segments[0].wpm;
    const lastWpm = segments[segments.length - 1].wpm;
    const dropPercent = firstWpm > 0 ? Math.round(((firstWpm - lastWpm) / firstWpm) * 100) : 0;

    return {
      detected: dropPercent > 10,
      dropPercent,
      segments,
    };
  }

  calcPauses() {
    const PAUSE_THRESHOLD = 300;
    const pauses = [];

    for (let i = 1; i < this.downEvents.length; i++) {
      const gap = this.downEvents[i].elapsed - this.downEvents[i - 1].elapsed;
      if (gap >= PAUSE_THRESHOLD) {
        const prevChar = this.downEvents[i - 1].key;
        let context = 'mid-word';
        if (prevChar === ' ') context = 'after-space';
        else if ('.!?'.includes(prevChar)) context = 'after-punctuation';
        else if (',;:'.includes(prevChar)) context = 'after-comma';

        pauses.push({
          at: this.downEvents[i].elapsed,
          duration: Math.round(gap),
          after: prevChar,
          context,
        });
      }
    }

    const contextCounts = {};
    for (const p of pauses) {
      contextCounts[p.context] = (contextCounts[p.context] || 0) + 1;
    }

    return {
      count: pauses.length,
      avgDuration: pauses.length > 0
        ? Math.round(pauses.reduce((a, b) => a + b.duration, 0) / pauses.length)
        : 0,
      longestPause: pauses.length > 0
        ? Math.max(...pauses.map(p => p.duration))
        : 0,
      byContext: contextCounts,
      pauses,
    };
  }

  calcKeyHeatmap() {
    const keyTimes = new Map();

    for (const ev of this.upEvents) {
      if (ev.dwellTime && ev.key.length === 1 && ev.dwellTime < 1000) {
        const k = ev.key.toLowerCase();
        if (!keyTimes.has(k)) keyTimes.set(k, []);
        keyTimes.get(k).push(ev.dwellTime);
      }
    }

    const flightByKey = new Map();
    for (const ev of this.downEvents) {
      if (ev.flightTime && ev.key.length === 1 && ev.flightTime < 2000) {
        const k = ev.key.toLowerCase();
        if (!flightByKey.has(k)) flightByKey.set(k, []);
        flightByKey.get(k).push(ev.flightTime);
      }
    }

    const heatmap = new Map();
    for (const [key, times] of flightByKey) {
      const avg = times.reduce((a, b) => a + b, 0) / times.length;
      heatmap.set(key, { avgFlight: Math.round(avg), count: times.length });
    }

    for (const [key, times] of keyTimes) {
      const avg = times.reduce((a, b) => a + b, 0) / times.length;
      const existing = heatmap.get(key) || { count: 0 };
      heatmap.set(key, { ...existing, avgDwell: Math.round(avg), key });
    }

    return heatmap;
  }

  calcSpeedOverTime() {
    if (this.downEvents.length < 10) return [];

    const windowSize = Math.max(5, Math.floor(this.downEvents.length / 20));
    const points = [];

    for (let i = windowSize; i < this.downEvents.length; i += Math.max(1, Math.floor(windowSize / 2))) {
      const window = this.downEvents.slice(i - windowSize, i);
      const dur = (window[window.length - 1].elapsed - window[0].elapsed) / 1000;
      const wpm = dur > 0 ? Math.round((window.length / 5) / (dur / 60)) : 0;
      points.push({ elapsed: Math.round(window[window.length - 1].elapsed), wpm });
    }

    return points;
  }

  classifyPersonality() {
    const rhythm = this.calcRhythm();
    const bursts = this.calcBursts();
    const pauses = this.calcPauses();
    const wpm = this.calcWPM();
    const backspaces = this.allDownEvents.filter(e => e.key === '⌫').length;
    const backspaceRate = this.allDownEvents.length > 0 ? backspaces / this.allDownEvents.length : 0;

    let type, description;

    if (bursts.avgLength >= 6 && bursts.count >= 3) {
      type = 'Burst Typist';
      description = `You type in quick ${bursts.avgLength}-keystroke bursts with brief pauses between. Your fingers know what they want — they just need a moment to load the next thought.`;
    } else if (rhythm.consistency >= 75 && backspaceRate < 0.05) {
      type = 'Steady Stream';
      description = 'Your rhythm is remarkably consistent — a metronomic flow with few corrections. You think ahead and let muscle memory handle the rest.';
    } else if (wpm >= 80 && rhythm.consistency < 60) {
      type = 'Sprinter';
      description = `You hit ${wpm} WPM in bursts but your rhythm is uneven — lightning fast then a stumble, then lightning again. Raw speed with rough edges.`;
    } else if (pauses.count >= 5 && pauses.avgDuration > 500) {
      type = 'Thinker';
      description = `You pause ${pauses.count} times to think, averaging ${Math.round(pauses.avgDuration / 1000 * 10) / 10}s each. Your typing is deliberate — you compose in your head before your fingers move.`;
    } else if (backspaceRate >= 0.1) {
      type = 'Perfectionist';
      description = `${Math.round(backspaceRate * 100)}% of your keystrokes are corrections. You'd rather fix it now than let a typo survive even briefly.`;
    } else if (rhythm.consistency >= 60) {
      type = 'Steady Stream';
      description = 'You maintain a solid, consistent rhythm throughout. Not flashy, but reliable — your muscle memory is well-trained.';
    } else {
      type = 'Explorer';
      description = 'Your rhythm is varied and unpredictable — each sentence is its own adventure. You adapt your pace to the content.';
    }

    return { type, description };
  }
}

if (typeof module !== 'undefined') module.exports = { TypingAnalyzer };
