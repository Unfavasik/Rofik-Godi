import test from 'node:test';
import assert from 'node:assert/strict';
import {
  countUnreadGroupedNotifications,
  groupCustomerNotifications,
  NOTIFICATION_GROUP_REPLY_PREVIEW_LIMIT,
  type GroupedNotificationBase,
} from './notificationGrouping';

const makeNotif = (
  id: string,
  overrides?: Partial<GroupedNotificationBase>,
): GroupedNotificationBase => ({
  id,
  kind: 'support',
  title: 'Workshop replied to your support request',
  body: 'Reply text',
  action_url: '/support/req-1',
  image_url: null,
  read_at: null,
  created_at: '2026-12-01T12:00:00Z',
  expires_at: null,
  ...overrides,
});

test('groups repeated workshop replies for the same support ticket into one card with last 4 replies', () => {
  const notifications = [
    makeNotif('n5', { body: 'Ki holo', created_at: '2026-12-01T12:19:00Z', read_at: null }),
    makeNotif('n4', { body: 'Bol', created_at: '2026-12-01T12:18:00Z', read_at: null }),
    makeNotif('n3', { body: 'Yesh', created_at: '2026-12-01T12:17:00Z', read_at: '2026-12-01T12:17:30Z' }),
    makeNotif('n2', { body: 'Bolo', created_at: '2026-12-01T12:16:00Z', read_at: '2026-12-01T12:16:30Z' }),
    makeNotif('n1', { body: 'Oldest message', created_at: '2026-12-01T12:10:00Z', read_at: '2026-12-01T12:11:00Z' }),
    makeNotif('sys-1', {
      kind: 'system',
      title: 'New app update available',
      body: 'Update to 1.2.0',
      action_url: '/settings/app',
      created_at: '2026-11-29T10:00:00Z',
      read_at: null,
    }),
  ];

  const grouped = groupCustomerNotifications(notifications);
  assert.equal(NOTIFICATION_GROUP_REPLY_PREVIEW_LIMIT, 4);
  assert.equal(grouped.length, 2);

  const supportGroup = grouped[0]!;
  assert.equal(supportGroup.isSupportGroup, true);
  assert.equal(supportGroup.supportRequestId, 'req-1');
  assert.equal(supportGroup.totalCount, 5);
  assert.equal(supportGroup.unreadCount, 2);
  assert.equal(supportGroup.read_at, null);
  assert.equal(supportGroup.displayTitle, 'Workshop sent 5 replies');
  assert.deepEqual(supportGroup.groupedIds, ['n5', 'n4', 'n3', 'n2', 'n1']);
  assert.deepEqual(supportGroup.unreadIds, ['n5', 'n4']);
  assert.deepEqual(
    supportGroup.recentReplies.map((r) => r.body),
    ['Bolo', 'Yesh', 'Bol', 'Ki holo'],
  );

  const systemNotif = grouped[1]!;
  assert.equal(systemNotif.isSupportGroup, false);
  assert.equal(systemNotif.id, 'sys-1');
  assert.equal(systemNotif.totalCount, 1);
});

test('keeps single support reply uncollapsed with its original title and separates distinct tickets', () => {
  const notifications = [
    makeNotif('a1', { action_url: '/support/req-a', body: 'First ticket reply', created_at: '2026-12-01T12:05:00Z' }),
    makeNotif('b1', { action_url: '/support/req-b', body: 'Second ticket reply', created_at: '2026-12-01T12:04:00Z' }),
    makeNotif('b2', { action_url: '/support/req-b', body: 'Second ticket follow-up', created_at: '2026-12-01T12:06:00Z' }),
  ];

  const grouped = groupCustomerNotifications(notifications);
  assert.equal(grouped.length, 2);

  assert.equal(grouped[0]?.supportRequestId, 'req-b');
  assert.equal(grouped[0]?.isSupportGroup, true);
  assert.equal(grouped[0]?.displayTitle, 'Workshop sent 2 replies');

  assert.equal(grouped[1]?.supportRequestId, 'req-a');
  assert.equal(grouped[1]?.isSupportGroup, false);
  assert.equal(grouped[1]?.displayTitle, 'Workshop replied to your support request');
});

test('counts grouped unread notifications accurately instead of inflating per duplicate reply', () => {
  const notifications = [
    makeNotif('n4', { body: 'Ki holo', created_at: '2026-12-01T12:19:00Z', read_at: null }),
    makeNotif('n3', { body: 'Bol', created_at: '2026-12-01T12:18:00Z', read_at: null }),
    makeNotif('n2', { body: 'Yesh', created_at: '2026-12-01T12:17:00Z', read_at: null }),
    makeNotif('n1', { body: 'Bolo', created_at: '2026-12-01T12:16:00Z', read_at: null }),
    makeNotif('ord-1', {
      kind: 'order',
      title: 'Order #RGC-100 ready',
      body: 'Ready for pickup',
      action_url: '/orders',
      created_at: '2026-12-01T11:00:00Z',
      read_at: null,
    }),
  ];

  assert.equal(countUnreadGroupedNotifications(notifications), 2);
});
