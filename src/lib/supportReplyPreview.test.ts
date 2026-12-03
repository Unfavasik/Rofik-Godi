import test from 'node:test';
import assert from 'node:assert/strict';
import type { SupportMessageRecord } from './supabaseSupport';
import {
  DEFAULT_RECENT_REPLY_PREVIEW_LIMIT,
  getRecentSupportRepliesPreview,
} from './supportReplyPreview';

const makeMsg = (
  id: string,
  sender_role: 'admin' | 'customer',
  message: string | null,
  minute: number,
  extra?: Partial<SupportMessageRecord>,
): SupportMessageRecord => ({
  id,
  request_id: 'req-1',
  sender_user_id: sender_role === 'admin' ? 'admin-1' : 'cust-1',
  sender_role,
  message,
  attachments: [],
  is_initial: minute === 0,
  created_at: `2026-12-01T10:${String(minute).padStart(2, '0')}:00Z`,
  ...extra,
});

test('keeps 4-message mixed sequence (admin -> customer -> customer -> admin) with sender grouping', () => {
  const thread = [
    makeMsg('m1', 'admin', 'Your cover stitching is started.', 1),
    makeMsg('m2', 'customer', 'Great, thanks!', 2),
    makeMsg('m3', 'customer', 'Can I pick it up around 5 PM?', 3),
    makeMsg('m4', 'admin', 'Yes, it will be ready at 5 PM.', 4),
  ];

  const preview = getRecentSupportRepliesPreview(thread);
  assert.equal(DEFAULT_RECENT_REPLY_PREVIEW_LIMIT, 4);
  assert.equal(preview.items.length, 4);
  assert.equal(preview.totalCount, 4);
  assert.equal(preview.hiddenCount, 0);
  assert.equal(preview.latestIsWorkshopReply, true);
  assert.equal(preview.latestTimestamp, '2026-12-01T10:04:00Z');

  assert.deepEqual(
    preview.items.map((item) => ({
      id: item.id,
      senderLabel: item.senderLabel,
      showSenderLabel: item.showSenderLabel,
      isConsecutive: item.isConsecutive,
    })),
    [
      { id: 'm1', senderLabel: 'Workshop', showSenderLabel: true, isConsecutive: false },
      { id: 'm2', senderLabel: 'You', showSenderLabel: true, isConsecutive: false },
      { id: 'm3', senderLabel: 'You', showSenderLabel: false, isConsecutive: true },
      { id: 'm4', senderLabel: 'Workshop', showSenderLabel: true, isConsecutive: false },
    ],
  );
});

test('limits long conversations to the last 4 messages in chronological order even if unsorted', () => {
  const unsorted = [
    makeMsg('m7', 'admin', 'Reply 7', 7),
    makeMsg('m2', 'admin', 'Reply 2', 2),
    makeMsg('m5', 'customer', 'Reply 5', 5),
    makeMsg('m1', 'customer', 'Initial 1', 1),
    makeMsg('m6', 'customer', 'Reply 6', 6),
    makeMsg('m3', 'customer', 'Reply 3', 3),
    makeMsg('m4', 'admin', 'Reply 4', 4),
  ];

  const preview = getRecentSupportRepliesPreview(unsorted);
  assert.equal(preview.totalCount, 7);
  assert.equal(preview.hiddenCount, 3);
  assert.deepEqual(
    preview.items.map((item) => item.id),
    ['m4', 'm5', 'm6', 'm7'],
  );
  assert.equal(preview.items[0]?.showSenderLabel, true);
});

test('preserves attachment-only messages and skips completely blank messages', () => {
  const thread = [
    makeMsg('m1', 'customer', '   ', 1),
    makeMsg('m2', 'customer', null, 2, {
      attachments: [
        {
          path: 'u/r/1.jpg',
          name: 'seat-photo.jpg',
          size: 12000,
          mime_type: 'image/jpeg',
        },
      ],
    }),
    makeMsg('m3', 'admin', 'Got the photo, checking stock.', 3, {
      attachments: [
        { path: 'a/r/1.jpg', name: 'swatch-1.jpg', size: 1000, mime_type: 'image/jpeg' },
        { path: 'a/r/2.jpg', name: 'swatch-2.jpg', size: 1000, mime_type: 'image/jpeg' },
      ],
    }),
  ];

  const preview = getRecentSupportRepliesPreview(thread);
  assert.equal(preview.items.length, 2);
  assert.equal(preview.items[0]?.attachmentLabel, 'seat-photo.jpg');
  assert.equal(preview.items[0]?.text, '');
  assert.equal(preview.items[1]?.attachmentLabel, '2 attachments');
  assert.equal(preview.items[1]?.text, 'Got the photo, checking stock.');
});

test('falls back to a single workshop preview item when messages are empty', () => {
  const preview = getRecentSupportRepliesPreview([], {
    fallbackBody: 'Your request "Order / Pickup" is now in progress.',
    fallbackCreatedAt: '2026-12-01T10:15:00Z',
  });

  assert.equal(preview.items.length, 1);
  assert.equal(preview.items[0]?.isFallback, true);
  assert.equal(preview.items[0]?.senderLabel, 'Workshop');
  assert.equal(preview.items[0]?.text, 'Your request "Order / Pickup" is now in progress.');
  assert.equal(preview.latestTimestamp, '2026-12-01T10:15:00Z');
});
