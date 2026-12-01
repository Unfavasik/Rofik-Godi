import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const accountSource = readFileSync(join(process.cwd(), 'src/components/AccountView.tsx'), 'utf8');

test('AccountView profile identity block uses clean single-line email truncation and iOS micro-tiles', () => {
  const start = accountSource.indexOf('data-testid="account-identity-block"');
  assert.ok(start > -1, 'account-identity-block testid should exist');
  const slice = accountSource.slice(start, start + 1800);
  assert.doesNotMatch(slice, /break-all/);
  assert.match(slice, /truncate text-\[13px\] font-medium text-\[#6E6E73\]/);
  assert.match(slice, /bg-\[#007AFF\]\/12 text-\[#007AFF\]/);
  assert.match(slice, /bg-\[#34C759\]\/14 text-\[#248A3D\]/);
});
