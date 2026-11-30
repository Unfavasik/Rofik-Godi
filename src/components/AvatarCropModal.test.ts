import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const cropSource = readFileSync(join(process.cwd(), 'src/components/AvatarCropModal.tsx'), 'utf8');
const accountSource = readFileSync(join(process.cwd(), 'src/components/AccountView.tsx'), 'utf8');

test('AvatarCropModal renders through a portal at z-[90] so sticky headers cannot overlap it', () => {
  assert.match(cropSource, /createPortal\(modalContent,\s*document\.body\)/);
  assert.match(cropSource, /z-\[90\]/);
});

test('AvatarCropModal uses circular dimmed mask, iOS top bar, and zoom/rotate/reset dock', () => {
  assert.match(cropSource, /boxShadow:\s*'0 0 0 9999px rgba\(0, 0, 0, 0\.66\)'/);
  assert.match(cropSource, /aria-label="Zoom out"/);
  assert.match(cropSource, /aria-label="Zoom in"/);
  assert.match(cropSource, /Rotate/);
  assert.match(cropSource, /Reset/);
});

test('AccountView mounts AvatarCropModal outside the Edit Profile z-10 body', () => {
  const index = accountSource.indexOf('<AvatarCropModal');
  const confirmLogoutIndex = accountSource.indexOf('confirmLogout');
  assert.ok(index > confirmLogoutIndex, 'AvatarCropModal should mount at AccountView root level');
});
