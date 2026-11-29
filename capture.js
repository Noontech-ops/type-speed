class KeystrokeCapture {
  constructor() {
    this.events = [];
    this.keyDownTimes = new Map();
    this.lastKeyUpTime = null;
    this.lastChar = null;
    this.started = false;
    this.startTime = null;
    this._onKeyDown = this._onKeyDown.bind(this);
    this._onKeyUp = this._onKeyUp.bind(this);
  }

  start() {
    this.events = [];
    this.keyDownTimes.clear();
    this.lastKeyUpTime = null;
    this.lastChar = null;
    this.started = true;
    this.startTime = performance.now();
    document.addEventListener('keydown', this._onKeyDown);
    document.addEventListener('keyup', this._onKeyUp);
  }

  stop() {
    this.started = false;
    document.removeEventListener('keydown', this._onKeyDown);
    document.removeEventListener('keyup', this._onKeyUp);
  }

  _onKeyDown(e) {
    if (!this.started) return;
    if (e.repeat) return;

    const now = performance.now();
    const key = e.key;

    this.keyDownTimes.set(key, now);

    const flightTime = this.lastKeyUpTime !== null ? now - this.lastKeyUpTime : null;

    const char = key.length === 1 ? key : (key === 'Backspace' ? '⌫' : null);
    if (!char) return;

    const digraph = this.lastChar && char !== '⌫' && this.lastChar !== '⌫'
      ? this.lastChar.toLowerCase() + char.toLowerCase()
      : null;

    this.events.push({
      type: 'down',
      key: char,
      time: now,
      elapsed: now - this.startTime,
      flightTime,
      digraph,
    });
  }

  _onKeyUp(e) {
    if (!this.started) return;

    const now = performance.now();
    const key = e.key;
    const downTime = this.keyDownTimes.get(key);
    const dwellTime = downTime ? now - downTime : null;

    this.keyDownTimes.delete(key);
    this.lastKeyUpTime = now;

    const char = key.length === 1 ? key : (key === 'Backspace' ? '⌫' : null);
    if (!char) return;

    this.lastChar = char;

    this.events.push({
      type: 'up',
      key: char,
      time: now,
      elapsed: now - this.startTime,
      dwellTime,
    });
  }

  getEvents() {
    return [...this.events];
  }

  getDownEvents() {
    return this.events.filter(e => e.type === 'down');
  }

  getDuration() {
    if (this.events.length < 2) return 0;
    return this.events[this.events.length - 1].time - this.events[0].time;
  }
}

if (typeof module !== 'undefined') module.exports = { KeystrokeCapture };
