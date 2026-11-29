import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getIosToastMotionProps,
  getIosToastStyleTokens,
  inferIosToastTone,
} from './iosToast';

test('inferIosToastTone respects explicit tones over message inference', () => {
  assert.equal(inferIosToastTone('Saved', 'error'), 'error');
  assert.equal(inferIosToastTone('Could not save', 'info'), 'info');
  assert.equal(inferIosToastTone('Order #123', 'order'), 'order');
});

test('inferIosToastTone classifies error, warning, info, and success messages accurately', () => {
  assert.equal(inferIosToastTone('Order status could not be updated.'), 'error');
  assert.equal(inferIosToastTone('Product was not saved: network timeout'), 'error');
  assert.equal(inferIosToastTone('Enter a valid UPI transaction reference'), 'error');
  assert.equal(inferIosToastTone('Choose an image smaller than 5MB'), 'error');

  assert.equal(inferIosToastTone('No orders to export'), 'warning');
  assert.equal(inferIosToastTone('AI details added. Please check them before saving.'), 'warning');

  assert.equal(inferIosToastTone('Check your email to confirm your account'), 'info');
  assert.equal(inferIosToastTone('Password reset link sent to your email'), 'info');
  assert.equal(inferIosToastTone('Order number copied.'), 'info');

  assert.equal(inferIosToastTone('Payment verified.'), 'success');
  assert.equal(inferIosToastTone('Signed in'), 'success');
  assert.equal(inferIosToastTone('Settings saved to Supabase'), 'success');
});

test('getIosToastStyleTokens provides iOS system colors and proper ARIA roles', () => {
  const err = getIosToastStyleTokens('error');
  assert.equal(err.badgeBgClass, 'bg-[#FF3B30]');
  assert.equal(err.role, 'alert');
  assert.equal(err.ariaLive, 'assertive');

  const ok = getIosToastStyleTokens('success');
  assert.equal(ok.badgeBgClass, 'bg-[#34C759]');
  assert.equal(ok.role, 'status');
  assert.equal(ok.ariaLive, 'polite');

  const order = getIosToastStyleTokens('order');
  assert.equal(order.badgeBgClass, 'bg-[#007AFF]');
  assert.equal(order.role, 'status');

  const notif = getIosToastStyleTokens('notification');
  assert.equal(notif.badgeBgClass, 'bg-[#5856D6]');

  const warn = getIosToastStyleTokens('warning');
  assert.equal(warn.badgeBgClass, 'bg-[#FF9500]');
});

test('getIosToastMotionProps adapts direction and honors reduced motion', () => {
  const top = getIosToastMotionProps(false, 'top');
  assert.ok(top.initial.y < 0);
  assert.equal(top.animate.y, 0);
  assert.equal(top.animate.opacity, 1);
  assert.equal((top.transition as { type: string }).type, 'spring');

  const bottom = getIosToastMotionProps(false, 'bottom');
  assert.ok(bottom.initial.y > 0);
  assert.equal(bottom.animate.y, 0);

  const reduced = getIosToastMotionProps(true, 'top');
  assert.equal(reduced.initial.y, 0);
  assert.equal(reduced.initial.scale, 1);
  assert.equal(reduced.exit.y, 0);
  assert.deepEqual(reduced.transition, { duration: 0.14 });
});
