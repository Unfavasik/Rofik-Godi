import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const source = readFileSync(join(process.cwd(), 'src/components/CategorySection.tsx'), 'utf8');

test('CategorySection lays out 4 cards in a single row on mobile and desktop', () => {
  assert.match(source, /grid-cols-4/);
  assert.doesNotMatch(source, /grid-cols-2\s+sm:grid-cols-4/);
});

test('CategorySection renders category images full-bleed integrated with the card and legible scrim', () => {
  assert.match(source, /absolute inset-0 h-full w-full object-cover object-center/);
  assert.match(source, /bg-gradient-to-t/);
  assert.doesNotMatch(source, /h-11 w-11 shrink-0 overflow-hidden/);
});
