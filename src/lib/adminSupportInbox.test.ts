import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAdminSupportThreads,
  filterAdminSupportThreads,
  formatMessagePreview,
  formatWhatsAppListTime,
  getAdminSupportCounts,
  getCustomerInitials,
} from './adminSupportInbox';
import type { AdminCustomer } from './supabaseAdmin';
import type { AdminActivityEvent } from './supabaseAdminActivity';

test('getCustomerInitials extracts two-letter initials with email fallback', () => {
  assert.equal(getCustomerInitials('Rahul Das', 'rahul@gmail.com'), 'RD');
  assert.equal(getCustomerInitials('Amina', 'amina@gmail.com'), 'AM');
  assert.equal(getCustomerInitials('Customer', 'sayan.rider@gmail.com'), 'SA');
  assert.equal(getCustomerInitials('', ''), 'RG');
});

test('formatWhatsAppListTime formats today, yesterday, weekday, and older dates', () => {
  const now = new Date('2026-12-02T14:30:00Z');
  const todayStr = formatWhatsAppListTime('2026-12-02T10:15:00Z', now);
  assert.ok(todayStr.length > 0 && todayStr !== 'Yesterday');

  assert.equal(formatWhatsAppListTime('2026-12-01T10:15:00Z', now), 'Yesterday');

  const olderStr = formatWhatsAppListTime('2026-10-12T10:15:00Z', now);
  assert.match(olderStr, /\d{2}\/\d{2}\/\d{2}/);
  assert.equal(formatWhatsAppListTime('not-a-date', now), '');
});

test('formatMessagePreview handles text and image/document attachments', () => {
  assert.deepEqual(formatMessagePreview('  Hello   workshop  ', []), {
    text: 'Hello workshop',
    hasAttachment: false,
  });
  assert.deepEqual(formatMessagePreview('', [{ name: 'seat.jpg', mime_type: 'image/jpeg' }]), {
    text: 'Photo',
    hasAttachment: true,
  });
  assert.deepEqual(
    formatMessagePreview(null, [
      { name: 'a.jpg', mime_type: 'image/jpeg' },
      { name: 'b.jpg', mime_type: 'image/png' },
    ]),
    {
      text: '2 photos',
      hasAttachment: true,
    },
  );
  assert.deepEqual(
    formatMessagePreview('', [{ name: 'invoice.pdf', mime_type: 'application/pdf' }]),
    {
      text: 'invoice.pdf',
      hasAttachment: true,
    },
  );
});

test('buildAdminSupportThreads merges requests, avatars, emails, latest replies, and unread counts', () => {
  const customers: AdminCustomer[] = [
    {
      id: 'user-1',
      name: 'Rahul Das',
      email: 'rahul.das@gmail.com',
      phone: '9876543210',
      orderCount: 2,
      totalSpent: 2400,
      lastOrder: '2026-12-01T12:00:00Z',
      createdAt: '2026-10-01T12:00:00Z',
      status: 'Active',
      avatarUrl: null,
    },
  ];
  const activityEvents: AdminActivityEvent[] = [
    {
      id: 'evt-1',
      event_type: 'support_request_created',
      entity_type: 'support_request',
      entity_id: 'req-1',
      actor_user_id: 'user-1',
      subject_user_id: 'user-1',
      actor_is_admin: false,
      actor_name: 'Rahul Das',
      actor_email: 'rahul.das@gmail.com',
      customer_name: 'Rahul Das',
      customer_email: 'rahul.das@gmail.com',
      customer_phone: '9876543210',
      title: 'New request',
      body: 'Need custom seat cover fitment',
      details: { category: 'Product question', subject: 'Classic 350 seat', status: 'open' },
      created_at: '2026-12-02T08:00:00Z',
      read_at: null,
    },
    {
      id: 'evt-2',
      event_type: 'support_request_message_received',
      entity_type: 'support_request',
      entity_id: 'req-1',
      actor_user_id: 'user-1',
      subject_user_id: 'user-1',
      actor_is_admin: false,
      actor_name: 'Rahul Das',
      actor_email: 'rahul.das@gmail.com',
      customer_name: 'Rahul Das',
      customer_email: 'rahul.das@gmail.com',
      customer_phone: '9876543210',
      title: 'Customer replied',
      body: 'Can I come at 5 PM?',
      details: { category: 'Product question', subject: 'Classic 350 seat', status: 'open' },
      created_at: '2026-12-02T09:00:00Z',
      read_at: null,
    },
  ];

  const threads = buildAdminSupportThreads({
    requests: [
      {
        id: 'req-2',
        user_id: 'user-2',
        category: 'Order issue',
        subject: 'Pickup timing',
        message: 'Is my order ready?',
        status: 'resolved',
        created_at: '2026-12-01T10:00:00Z',
        updated_at: '2026-12-01T11:00:00Z',
        last_message_at: '2026-12-01T11:00:00Z',
        related_order_id: 'ord-2',
        attachment_count: 0,
      },
      {
        id: 'req-1',
        user_id: 'user-1',
        category: 'Product question',
        subject: 'Classic 350 seat',
        message: 'Need custom seat cover fitment',
        status: 'open',
        created_at: '2026-12-02T08:00:00Z',
        updated_at: '2026-12-02T09:00:00Z',
        last_message_at: '2026-12-02T09:00:00Z',
        related_order_id: null,
        attachment_count: 1,
      },
    ],
    profiles: [
      {
        id: 'user-1',
        full_name: 'Rahul Das',
        phone: '9876543210',
        avatar_url: 'https://cdn.example.test/avatars/rahul.jpg',
      },
      {
        id: 'user-2',
        full_name: 'Mina Begum',
        phone: '9000000002',
        avatar_url: null,
      },
    ],
    customers,
    messages: [
      {
        id: 'msg-1',
        request_id: 'req-1',
        sender_role: 'customer',
        message: 'Can I come at 5 PM?',
        attachments: [],
        created_at: '2026-12-02T09:05:00Z',
      },
      {
        id: 'msg-2',
        request_id: 'req-2',
        sender_role: 'admin',
        message: 'Yes, ready for pickup!',
        attachments: [],
        created_at: '2026-12-01T11:05:00Z',
      },
    ],
    activityEvents,
    orderNumbersById: { 'ord-2': 'RGC-2026-102' },
  });

  assert.equal(threads.length, 2);
  assert.equal(threads[0].id, 'req-1');
  assert.equal(threads[0].customerName, 'Rahul Das');
  assert.equal(threads[0].customerEmail, 'rahul.das@gmail.com');
  assert.equal(threads[0].avatarUrl, 'https://cdn.example.test/avatars/rahul.jpg');
  assert.equal(threads[0].unreadCount, 2);
  assert.deepEqual(threads[0].unreadEventIds, ['evt-1', 'evt-2']);
  assert.equal(threads[0].lastMessageText, 'Can I come at 5 PM?');
  assert.equal(threads[0].lastMessageSenderRole, 'customer');

  assert.equal(threads[1].id, 'req-2');
  assert.equal(threads[1].orderNumber, 'RGC-2026-102');
  assert.equal(threads[1].lastMessageSenderRole, 'admin');
  assert.equal(threads[1].lastMessageText, 'Yes, ready for pickup!');

  const counts = getAdminSupportCounts(threads);
  assert.deepEqual(counts, {
    all: 2,
    unread: 1,
    open: 1,
    in_progress: 0,
    resolved: 1,
  });

  assert.equal(
    filterAdminSupportThreads(threads, { filter: 'all', query: 'rahul.das@gmail.com' }).length,
    1,
  );
  assert.equal(
    filterAdminSupportThreads(threads, { filter: 'unread', query: '' }).length,
    1,
  );
  assert.equal(
    filterAdminSupportThreads(threads, { filter: 'resolved', query: 'RGC-2026-102' }).length,
    1,
  );
});
