import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { IosToast } from '../src/components/IosToast';

describe('IosToast Apple iOS theme', () => {
  it('renders a rich iOS notification banner with frosted glass, timestamp, and grabber', () => {
    const html = renderToStaticMarkup(
      <IosToast
        open
        variant="banner"
        tone="order"
        title="Order confirmed"
        message="Your order #RGC-1024 is confirmed at Rofik Godi Centre."
        timestamp="now"
        showGrabber
        onClick={() => undefined}
        onDismiss={() => undefined}
        testId="live-notification-toast"
      />,
    );

    expect(html).toContain('data-testid="live-notification-toast"');
    expect(html).toContain('data-ios-toast-variant="banner"');
    expect(html).toContain('data-ios-toast-tone="order"');
    expect(html).toContain('ios-toast-glass');
    expect(html).toContain('bg-[#007AFF]');
    expect(html).toContain('Order confirmed');
    expect(html).toContain('now');
    expect(html).toContain('aria-label="Dismiss notification"');
  });

  it('renders an assertive error banner for checkout or stock alert errors', () => {
    const html = renderToStaticMarkup(
      <IosToast
        open
        variant="banner"
        tone="error"
        message="Please select a pickup time first."
        actionLabel="Dismiss"
        onAction={() => undefined}
        dismissLabel="Dismiss checkout alert"
        testId="checkout-toast"
      />,
    );

    expect(html).toContain('role="alert"');
    expect(html).toContain('aria-live="assertive"');
    expect(html).toContain('bg-[#FF3B30]');
    expect(html).toContain('ios-toast-glass');
    expect(html).toContain('Please select a pickup time first.');
    expect(html).toContain('Dismiss');
  });

  it('renders a compact iOS HUD capsule with inferred error vs success tone', () => {
    const errHtml = renderToStaticMarkup(
      <IosToast
        open
        variant="hud"
        placement="bottom"
        message="Order status could not be updated."
        testId="admin-toast"
      />,
    );
    expect(errHtml).toContain('data-ios-toast-variant="hud"');
    expect(errHtml).toContain('data-ios-toast-tone="error"');
    expect(errHtml).toContain('bg-[#FF3B30]');
    expect(errHtml).toContain('role="alert"');

    const okHtml = renderToStaticMarkup(
      <IosToast
        open
        variant="hud"
        placement="top"
        message="Signed in"
        testId="auth-toast"
      />,
    );
    expect(okHtml).toContain('data-ios-toast-tone="success"');
    expect(okHtml).toContain('bg-[#34C759]');
    expect(okHtml).toContain('role="status"');
  });

  it('renders nothing when closed', () => {
    const html = renderToStaticMarkup(<IosToast open={false} message="Hidden" />);
    expect(html).toBe('');
  });
});
