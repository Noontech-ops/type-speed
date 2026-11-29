// test.js — Run with: node test.js
const { TypingAnalyzer } = require('./analyzer.js');

function makeEvents(chars, intervalMs = 100) {
  const events = [];
  let time = 0;
  let lastChar = null;

  for (const ch of chars) {
    const flightTime = events.length > 0 ? intervalMs : null;
    const digraph = lastChar && ch !== '⌫' && lastChar !== '⌫'
      ? lastChar.toLowerCase() + ch.toLowerCase()
      : null;

    events.push({
      type: 'down',
      key: ch,
      time,
      elapsed: time,
      flightTime,
      digraph,
    });

    events.push({
      type: 'up',
      key: ch,
      time: time + 50,
      elapsed: time + 50,
      dwellTime: 50,
    });

    lastChar = ch;
    time += intervalMs;
  }

  return events;
}

let pass = 0;
let fail = 0;

function assert(condition, msg) {
  if (condition) {
    pass++;
    console.log(`  ✓ ${msg}`);
  } else {
    fail++;
    console.log(`  ✗ ${msg}`);
  }
}

console.log('TypingAnalyzer tests\n');

// WPM calculation
console.log('WPM:');
{
  const typed = 'hello world test one two';
  const events = makeEvents(typed.split(''), 100);
  const a = new TypingAnalyzer(events, typed, typed);
  const result = a.analyze();
  assert(result.wpm > 0, `WPM is positive: ${result.wpm}`);
  assert(result.accuracy === 100, 'Perfect accuracy with matching text');
}

// Accuracy with errors
console.log('\nAccuracy:');
{
  const typed = 'hellx world';
  const target = 'hello world';
  const events = makeEvents(typed.split(''), 100);
  const a = new TypingAnalyzer(events, typed, target);
  const result = a.analyze();
  assert(result.accuracy < 100, `Accuracy reflects errors: ${result.accuracy}%`);
  assert(result.accuracy > 80, 'Accuracy is reasonable with 1 error in 11 chars');
}

// Rhythm consistency
console.log('\nRhythm:');
{
  const typed = 'abcdefghijklmnop';
  const events = makeEvents(typed.split(''), 100);
  const a = new TypingAnalyzer(events, typed, typed);
  const result = a.analyze();
  assert(result.rhythm.consistency >= 90, `Consistent rhythm for uniform intervals: ${result.rhythm.consistency}%`);
}

// Burst detection
console.log('\nBursts:');
{
  const chars = 'abcde'.split('');
  const events = [];
  let time = 0;
  let lastChar = null;

  // Fast burst
  for (const ch of chars) {
    const flightTime = events.length > 0 ? 50 : null;
    const digraph = lastChar ? lastChar + ch : null;
    events.push({ type: 'down', key: ch, time, elapsed: time, flightTime, digraph });
    events.push({ type: 'up', key: ch, time: time + 30, elapsed: time + 30, dwellTime: 30 });
    lastChar = ch;
    time += 50;
  }

  // Long pause
  time += 500;

  // Another fast burst
  for (const ch of 'fghij'.split('')) {
    const flightTime = time > 0 ? 50 : null;
    const digraph = lastChar ? lastChar + ch : null;
    events.push({ type: 'down', key: ch, time, elapsed: time, flightTime, digraph });
    events.push({ type: 'up', key: ch, time: time + 30, elapsed: time + 30, dwellTime: 30 });
    lastChar = ch;
    time += 50;
  }

  const a = new TypingAnalyzer(events, 'abcdefghij', 'abcdefghij');
  const result = a.analyze();
  assert(result.bursts.count >= 2, `Detected ${result.bursts.count} bursts with pause gap`);
}

// Digraph calculation
console.log('\nDigraphs:');
{
  const typed = 'the the the';
  const events = makeEvents(typed.split(''), 100);
  const a = new TypingAnalyzer(events, typed, typed);
  const result = a.analyze();
  assert(result.digraphs.all.length > 0, `Found ${result.digraphs.all.length} digraphs`);
  const th = result.digraphs.all.find(d => d.pair === 'th');
  assert(th !== undefined, 'Found "th" digraph');
  if (th) assert(th.count >= 3, `"th" appeared ${th.count} times`);
}

// Personality classification
console.log('\nPersonality:');
{
  const typed = 'this is a test of consistent typing speed over time';
  const events = makeEvents(typed.split(''), 100);
  const a = new TypingAnalyzer(events, typed, typed);
  const result = a.analyze();
  assert(typeof result.personality.type === 'string', `Personality type: ${result.personality.type}`);
  assert(result.personality.description.length > 20, 'Has meaningful description');
}

// Fatigue detection
console.log('\nFatigue:');
{
  const typed = 'abcdefghijklmnopqrstuvwxyz abcdefghijklmnopqrstuvwxyz';
  const events = makeEvents(typed.split(''), 100);
  const a = new TypingAnalyzer(events, typed, typed);
  const result = a.analyze();
  assert(result.fatigue.segments.length === 4, `Has ${result.fatigue.segments.length} fatigue segments`);
}

// Backspace tracking
console.log('\nBackspaces:');
{
  const chars = ['h', 'e', 'l', 'l', '⌫', 'l', 'o'];
  const events = makeEvents(chars, 100);
  const typed = 'hello';
  const a = new TypingAnalyzer(events, typed, 'hello');
  const result = a.analyze();
  assert(result.errorCount === 1, `Backspace count: ${result.errorCount}`);
}

console.log(`\n${pass + fail} tests: ${pass} passed, ${fail} failed`);
process.exit(fail > 0 ? 1 : 0);
