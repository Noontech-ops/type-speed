class TypingVisualizer {
  constructor() {
    this.dpr = window.devicePixelRatio || 1;
  }

  drawRhythmWaveform(canvas, analysis) {
    const ctx = canvas.getContext('2d');
    const { intervals } = analysis.rhythm;
    const bursts = analysis.bursts.bursts;

    if (intervals.length < 2) return;

    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * this.dpr;
    canvas.height = rect.height * this.dpr;
    ctx.scale(this.dpr, this.dpr);

    const w = rect.width;
    const h = rect.height;
    const pad = { top: 20, bottom: 30, left: 10, right: 10 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;

    ctx.clearRect(0, 0, w, h);

    const maxInterval = Math.min(Math.max(...intervals), 800);
    const minInterval = Math.min(...intervals);

    const style = getComputedStyle(document.documentElement);
    const accent = style.getPropertyValue('--accent').trim();
    const accentDim = style.getPropertyValue('--accent-dim').trim();
    const textMuted = style.getPropertyValue('--text-muted').trim();
    const surface2 = style.getPropertyValue('--surface-2').trim();

    // Burst regions
    if (bursts.length > 0) {
      const totalElapsed = analysis.rhythm.intervals.length > 0
        ? intervals.reduce((a, b) => a + b, 0)
        : 1;

      ctx.fillStyle = accentDim;
      let cumulative = 0;
      for (let i = 0; i < intervals.length; i++) {
        cumulative += intervals[i];
        for (const burst of bursts) {
          const burstDur = burst.end - burst.start;
          if (burstDur > 0) {
            const burstX = pad.left + (burst.start / (analysis.duration * 1000)) * plotW;
            const burstW = (burstDur / (analysis.duration * 1000)) * plotW;
            ctx.globalAlpha = 0.15;
            ctx.fillRect(burstX, pad.top, Math.max(burstW, 2), plotH);
            ctx.globalAlpha = 1;
          }
        }
        break;
      }
    }

    // Draw baseline
    ctx.strokeStyle = surface2;
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    const meanY = pad.top + plotH - ((analysis.rhythm.mean - minInterval) / (maxInterval - minInterval)) * plotH;
    ctx.beginPath();
    ctx.moveTo(pad.left, meanY);
    ctx.lineTo(w - pad.right, meanY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Waveform
    const gradient = ctx.createLinearGradient(0, pad.top, 0, pad.top + plotH);
    gradient.addColorStop(0, accent);
    gradient.addColorStop(1, accentDim);

    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.beginPath();

    for (let i = 0; i < intervals.length; i++) {
      const x = pad.left + (i / (intervals.length - 1)) * plotW;
      const normalized = Math.min((intervals[i] - minInterval) / (maxInterval - minInterval), 1);
      const y = pad.top + normalized * plotH;

      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Fill under curve
    ctx.lineTo(pad.left + plotW, pad.top + plotH);
    ctx.lineTo(pad.left, pad.top + plotH);
    ctx.closePath();
    ctx.fillStyle = gradient;
    ctx.globalAlpha = 0.1;
    ctx.fill();
    ctx.globalAlpha = 1;

    // Labels
    ctx.fillStyle = textMuted;
    ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Fast', pad.left, pad.top - 4);
    ctx.fillText('Slow', pad.left, pad.top + plotH + 16);
    ctx.textAlign = 'right';
    ctx.fillText(`avg ${analysis.rhythm.mean}ms`, w - pad.right, meanY - 6);
  }

  drawKeyboardHeatmap(container, heatmap) {
    container.innerHTML = '';

    const rows = [
      ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
      ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
      ['z', 'x', 'c', 'v', 'b', 'n', 'm'],
    ];

    const allFlight = [];
    for (const [, data] of heatmap) {
      if (data.avgFlight) allFlight.push(data.avgFlight);
    }

    if (allFlight.length === 0) return;

    const minF = Math.min(...allFlight);
    const maxF = Math.max(...allFlight);
    const range = maxF - minF || 1;

    for (const row of rows) {
      const rowEl = document.createElement('div');
      rowEl.className = 'kb-row';

      for (const key of row) {
        const keyEl = document.createElement('div');
        keyEl.className = 'kb-key';

        const data = heatmap.get(key);
        if (data && data.avgFlight) {
          const t = (data.avgFlight - minF) / range;
          const hue = (1 - t) * 140; // 140=green, 0=red
          const sat = 70 + t * 20;
          const light = 40 + (1 - t) * 15;
          keyEl.style.backgroundColor = `hsl(${hue}, ${sat}%, ${light}%)`;
          keyEl.style.color = '#fff';
          keyEl.title = `${key}: ${data.avgFlight}ms avg flight time (${data.count} presses)`;
        }

        const label = document.createElement('span');
        label.className = 'kb-label';
        label.textContent = key;

        const time = document.createElement('span');
        time.className = 'kb-time';
        time.textContent = data && data.avgFlight ? `${data.avgFlight}` : '';

        keyEl.appendChild(label);
        keyEl.appendChild(time);
        rowEl.appendChild(keyEl);
      }

      container.appendChild(rowEl);
    }
  }

  drawSpeedChart(canvas, speedData) {
    const ctx = canvas.getContext('2d');
    if (speedData.length < 2) return;

    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * this.dpr;
    canvas.height = rect.height * this.dpr;
    ctx.scale(this.dpr, this.dpr);

    const w = rect.width;
    const h = rect.height;
    const pad = { top: 20, bottom: 30, left: 40, right: 10 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;

    ctx.clearRect(0, 0, w, h);

    const maxWpm = Math.max(...speedData.map(d => d.wpm)) * 1.1;
    const minWpm = Math.min(...speedData.map(d => d.wpm)) * 0.9;
    const maxElapsed = speedData[speedData.length - 1].elapsed;

    const style = getComputedStyle(document.documentElement);
    const accent = style.getPropertyValue('--accent').trim();
    const textMuted = style.getPropertyValue('--text-muted').trim();
    const surface2 = style.getPropertyValue('--surface-2').trim();

    // Grid lines
    ctx.strokeStyle = surface2;
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 4]);
    const gridLines = 4;
    for (let i = 0; i <= gridLines; i++) {
      const y = pad.top + (i / gridLines) * plotH;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(w - pad.right, y);
      ctx.stroke();

      const wpmLabel = Math.round(maxWpm - (i / gridLines) * (maxWpm - minWpm));
      ctx.fillStyle = textMuted;
      ctx.font = '11px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(wpmLabel, pad.left - 6, y + 4);
    }
    ctx.setLineDash([]);

    // Speed line
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.5;
    ctx.lineJoin = 'round';
    ctx.beginPath();

    for (let i = 0; i < speedData.length; i++) {
      const x = pad.left + (speedData[i].elapsed / maxElapsed) * plotW;
      const y = pad.top + ((maxWpm - speedData[i].wpm) / (maxWpm - minWpm)) * plotH;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Labels
    ctx.fillStyle = textMuted;
    ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Time →', pad.left + plotW / 2, h - 4);
    ctx.textAlign = 'left';
    ctx.fillText('WPM', pad.left, pad.top - 6);
  }

  drawDigraphTable(container, digraphs) {
    container.innerHTML = '';

    const makeSection = (title, items, colorClass) => {
      const section = document.createElement('div');
      section.className = 'digraph-section';

      const h3 = document.createElement('h3');
      h3.textContent = title;
      section.appendChild(h3);

      if (items.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'digraph-empty';
        empty.textContent = 'Not enough data';
        section.appendChild(empty);
        return section;
      }

      const maxTime = Math.max(...items.map(d => d.avg));

      for (const d of items) {
        const row = document.createElement('div');
        row.className = 'digraph-row';

        const pair = document.createElement('span');
        pair.className = 'digraph-pair';
        pair.textContent = d.pair;

        const bar = document.createElement('div');
        bar.className = 'digraph-bar-wrap';
        const fill = document.createElement('div');
        fill.className = `digraph-bar ${colorClass}`;
        fill.style.width = `${(d.avg / maxTime) * 100}%`;
        bar.appendChild(fill);

        const time = document.createElement('span');
        time.className = 'digraph-time';
        time.textContent = `${d.avg}ms`;

        row.appendChild(pair);
        row.appendChild(bar);
        row.appendChild(time);
        section.appendChild(row);
      }

      return section;
    };

    container.appendChild(makeSection('Fastest Pairs', digraphs.fastest.slice(0, 8), 'fast'));
    container.appendChild(makeSection('Slowest Pairs', digraphs.slowest.slice(0, 8), 'slow'));
  }
}

if (typeof module !== 'undefined') module.exports = { TypingVisualizer };
