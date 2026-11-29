/**
 * look-contract.test.js — run with: npm test  (node --test, zero deps)
 *
 * Guards the 2026-11 redesign. Poul's home screen read as a generic generated
 * app: icon-over-label tiles, twelve tracked kickers, a dead grey draw bar.
 * Each test here names one of those defaults and fails if it comes back.
 * It also guards the motion: every animated selector in the table block must
 * be switched off under prefers-reduced-motion.
 */
const { test, describe } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const html = fs.readFileSync(path.join(__dirname, '..', 'poul-v1.5.html'), 'utf8');
function section(startMarker, endMarker) {
  const s = html.indexOf(startMarker); assert.ok(s > -1, 'missing ' + startMarker);
  const e = html.indexOf(endMarker, s); assert.ok(e > s, 'missing ' + endMarker);
  return html.slice(s, e);
}
const home = section('<div id="screen-home"', '<!-- ── SCREEN 2');
const table = section('<style id="v20-table">', '</style>');

describe('look contract — banned defaults stay gone from the home screen', () => {
  test('the categories are balls, not icon-over-label tiles', () => {
    const grid = home.slice(home.indexOf('class="category-grid"'), home.indexOf('class="draw-section"'));
    assert.doesNotMatch(grid, /<svg/, 'an icon came back into the category rack');
    assert.strictEqual((grid.match(/class="pball"/g) || []).length, 6);
  });

  test('at most three uppercase kickers, and no section label over the rack', () => {
    const kickers = (home.match(/class="spark-label"/g) || []).length;
    assert.ok(kickers <= 3, kickers + ' kickers on the home screen (cap is 3)');
    assert.doesNotMatch(home, /class="category-label"/, '"Choose Your Draw" style label is back');
    assert.doesNotMatch(home, /class="spark-type-label"/, 'the "Your Type" kicker is back');
  });

  test('the draw trigger is the cue ball, and its label is written through setDrawLabel', () => {
    assert.match(home, /id="draw-btn"[^>]*>\s*<span class="cue-ball"/);
    assert.match(home, /id="draw-label"/);
    assert.doesNotMatch(html, /getElementById\('draw-btn'\)\.textContent\s*=/, 'textContent on the button erases the cue ball');
  });

  test('the score is a wire of beads, and the home screen has no lit card around it', () => {
    assert.match(home, /id="score-beads"/);
    assert.match(table, /#screen-home \.spark-display \{[^}]*background: none/);
  });

  test('the home screen sits on the table: rail, felt, rack, cue, in that order', () => {
    const order = ['class="table"', 'class="felt"', 'class="category-grid"', 'class="draw-section"'].map(m => home.indexOf(m));
    assert.ok(order.every(i => i > -1), 'a table part is missing');
    assert.deepStrictEqual(order, [...order].sort((a, b) => a - b));
  });
});

describe('look contract — motion', () => {
  const guard = table.match(/@media \(prefers-reduced-motion: reduce\)\s*\{([\s\S]*?)\{\s*animation: none;\s*\}\s*\}/);

  test('the table block has exactly one reduced-motion guard', () => {
    assert.ok(guard, 'reduced-motion guard not found in the v20 block');
    const code = table.replace(/\/\*[\s\S]*?\*\//g, '');
    assert.strictEqual((code.match(/prefers-reduced-motion/g) || []).length, 1,
      'more than one reduced-motion rule: keep ONE guard so nothing is missed');
  });

  test('every animated selector is switched off by the guard', () => {
    const guarded = new Set(guard[1].split(',').map(x => x.trim()).filter(Boolean));
    const css = table.replace(/\/\*[\s\S]*?\*\//g, '').replace(guard[0], '');
    const missing = [];
    for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const anim = m[2].match(/(?:^|[;\s])animation:\s*([^;]+)/);
      if (!anim || /^none\b/.test(anim[1].trim())) continue;
      for (const sel of m[1].split(',').map(x => x.trim()).filter(Boolean)) {
        if (!guarded.has(sel)) missing.push(sel);
      }
    }
    assert.deepStrictEqual(missing, [], 'animated but not in the reduced-motion guard: ' + missing.join(' | '));
  });

  test('the Break skips itself under reduced motion and cannot double-fire', () => {
    assert.match(html, /function motionOK\(\)[\s\S]{0,160}prefers-reduced-motion: reduce/);
    assert.match(html, /if \(!motionOK\(\) \|\| !cue \|\| !called\) \{ done\(\); return; \}/);
    assert.match(html, /if \(!state\.selectedCategory \|\| breakInFlight\) return;/);
  });

  test('the card is drawn and saved BEFORE the shot plays', () => {
    const fn = html.slice(html.indexOf('function startDraw()'), html.indexOf('function revealCard()'));
    assert.ok(fn.indexOf('saveState();') > -1 && fn.indexOf('saveState();') < fn.indexOf('playBreak('),
      'state must be saved before the animation starts');
  });

  test('entrances move, they never fade in: a stalled timeline cannot hide a control', () => {
    const code = table.replace(/\/\*[\s\S]*?\*\//g, '');
    for (const m of code.matchAll(/@keyframes ([\w-]+)\s*\{([\s\S]*?\})\s*\}/g)) {
      const from = m[2].match(/(?:from|0%)\s*\{([^}]*)\}/);
      if (from) assert.doesNotMatch(from[1], /opacity:\s*0(?![.\d])/, m[1] + ' starts invisible');
    }
  });

  test('no glow particles or libraries: motion is CSS keyframes in the page', () => {
    assert.doesNotMatch(html, /<script[^>]+src="https?:\/\/(?!us-assets\.i\.posthog\.com)[^"]*(gsap|anime|framer|lottie)/i);
  });
});
