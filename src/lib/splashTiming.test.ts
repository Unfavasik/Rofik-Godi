import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { computeSplashSchedule, SPLASH_DEFAULT_DURATION_MS, SPLASH_FADE_DURATION_MS } from './splashTiming';

test('computeSplashSchedule calculates fade and removal delays accurately', () => {
  assert.deepEqual(computeSplashSchedule(3500, 500), {
    fadeDelayMs: 3000,
    removeDelayMs: 3450,
  });

  // Already past duration: fade starts immediately
  assert.deepEqual(computeSplashSchedule(3500, 4200), {
    fadeDelayMs: 0,
    removeDelayMs: SPLASH_FADE_DURATION_MS,
  });

  // Negative or NaN elapsed times clamp safely
  assert.deepEqual(computeSplashSchedule(3500, -100), {
    fadeDelayMs: 3500,
    removeDelayMs: 3500 + SPLASH_FADE_DURATION_MS,
  });
  assert.deepEqual(computeSplashSchedule(Number.NaN, Number.NaN), {
    fadeDelayMs: SPLASH_DEFAULT_DURATION_MS,
    removeDelayMs: SPLASH_DEFAULT_DURATION_MS + SPLASH_FADE_DURATION_MS,
  });
});

test('splash CSS in index.html and SplashScreen.tsx uses GPU compositor-only keyframes without letter-spacing animations', () => {
  const indexHtml = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  const splashTsx = fs.readFileSync(path.resolve(process.cwd(), 'src/components/SplashScreen.tsx'), 'utf8');

  for (const [label, source] of [
    ['index.html', indexHtml],
    ['SplashScreen.tsx', splashTsx],
  ] as const) {
    assert.ok(source.includes('rg-stage'), `${label} should use HTML-layered .rg-stage for GPU compositing`);
    assert.ok(source.includes('contain: strict') || source.includes('contain:strict'), `${label} should isolate splash with CSS containment`);
    assert.ok(!/@keyframes\s+rgSub[^}]*letter-spacing/i.test(source), `${label} must not animate letter-spacing (causes main-thread jank on Android WebView)`);
    assert.ok(!source.includes('transform-box:fill-box') && !source.includes('transform-box: fill-box'), `${label} must not rely on SVG fill-box sub-element transforms`);
  }
});
