import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/lib/supabase', () => ({ supabase: null }));

import { SupportNotificationDetails } from '../src/components/SupportNotificationDetails';
import { clearSwrCache, writeSwrCache } from '../src/lib/swrCache';
import type { SupportMessageRecord, SupportRequestRecord } from '../src/lib/supabaseSupport';

const makeRequest = (id: string): SupportRequestRecord => ({
  id,
  user_id: 'user-1',
  category: 'Order issue',
  subject: 'Order / Pickup',
  message: 'Initial ticket message',
  status: 'in_progress',
  created_at: '2026-11-30T16:51:00Z',
  updated_at: '2026-12-01T09:13:00Z',
  last_message_at: '2026-12-01T09:13:00Z',
  related_order_id: null,
  order_number: 'RGC-2026',
  attachment_count: 0,
});

const makeMessage = (
  id: string,
  sender_role: 'admin' | 'customer',
  message: string,
  minute: number,
): SupportMessageRecord => ({
  id,
  request_id: 'req-4',
  sender_user_id: sender_role === 'admin' ? 'admin-1' : 'user-1',
  sender_role,
  message,
  attachments: [],
  is_initial: false,
  created_at: new Date(Date.now() - (10 - minute) * 60_000).toISOString(),
});

describe('SupportNotificationDetails recent replies preview', () => {
  beforeEach(() => {
    clearSwrCache();
  });

  it('renders a 4-message workshop and customer sequence with grouped sender labels', () => {
    const messages = [
      makeMessage('m1', 'admin', 'We started checking your order.', 1),
      makeMessage('m2', 'customer', 'Thanks for the quick update.', 2),
      makeMessage('m3', 'customer', 'Can I collect it today evening?', 3),
      makeMessage('m4', 'admin', 'Yes, pickup is ready after 5 PM.', 4),
    ];

    writeSwrCache('user:user-1:support-notif:req-4', {
      request: makeRequest('req-4'),
      messages,
      latestReply: messages[3],
      latestMessageIsWorkshopReply: true,
    });

    const html = renderToStaticMarkup(
      <SupportNotificationDetails
        requestId="req-4"
        userId="user-1"
        isAuthenticated
        notificationBody="Yes, pickup is ready after 5 PM."
        notificationCreatedAt={messages[3].created_at}
        isUnread
        onBack={() => undefined}
        onViewConversation={() => undefined}
        onContactSupport={() => undefined}
      />,
    );

    expect(html).toContain('Latest replies');
    expect(html).toContain('(last 4)');
    expect(html).toContain('data-reply-count="4"');
    expect(html).toContain('We started checking your order.');
    expect(html).toContain('Thanks for the quick update.');
    expect(html).toContain('Can I collect it today evening?');
    expect(html).toContain('Yes, pickup is ready after 5 PM.');
    expect(html).toContain('>Workshop<');
    expect(html).toContain('>You<');
  });

  it('caps threads longer than 4 messages to the latest 4 and indicates remaining history', () => {
    const messages = Array.from({ length: 7 }, (_, idx) =>
      makeMessage(`m${idx + 1}`, idx % 2 === 0 ? 'customer' : 'admin', `Reply line ${idx + 1}`, idx + 1),
    );

    writeSwrCache('user:user-1:support-notif:req-7', {
      request: makeRequest('req-7'),
      messages,
      latestReply: messages[6],
      latestMessageIsWorkshopReply: false,
    });

    const html = renderToStaticMarkup(
      <SupportNotificationDetails
        requestId="req-7"
        userId="user-1"
        isAuthenticated
        notificationBody="Reply line 7"
        notificationCreatedAt={messages[6].created_at}
        isUnread={false}
        onBack={() => undefined}
        onViewConversation={() => undefined}
        onContactSupport={() => undefined}
      />,
    );

    expect(html).toContain('(last 4)');
    expect(html).toContain('data-reply-count="4"');
    expect(html).toContain('Showing last 4 of 7 messages');
    expect(html).not.toContain('Reply line 1');
    expect(html).not.toContain('Reply line 2');
    expect(html).not.toContain('Reply line 3');
    expect(html).toContain('Reply line 4');
    expect(html).toContain('Reply line 7');
  });

  it('uses grouped fallbackReplies when live messages are unavailable', () => {
    const html = renderToStaticMarkup(
      <SupportNotificationDetails
        requestId="req-fallback"
        userId="user-1"
        isAuthenticated={false}
        notificationBody="Ki holo"
        notificationCreatedAt="2026-12-01T12:19:00Z"
        fallbackReplies={[
          { id: 'r1', body: 'Bolo', created_at: '2026-12-01T12:16:00Z' },
          { id: 'r2', body: 'Yesh', created_at: '2026-12-01T12:17:00Z' },
          { id: 'r3', body: 'Bol', created_at: '2026-12-01T12:18:00Z' },
          { id: 'r4', body: 'Ki holo', created_at: '2026-12-01T12:19:00Z' },
        ]}
        isUnread
        onBack={() => undefined}
        onViewConversation={() => undefined}
        onContactSupport={() => undefined}
      />,
    );

    expect(html).toContain('(last 4)');
    expect(html).toContain('data-reply-count="4"');
    expect(html).toContain('Bolo');
    expect(html).toContain('Yesh');
    expect(html).toContain('Bol');
    expect(html).toContain('Ki holo');
  });
});
