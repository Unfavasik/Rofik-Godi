import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const { supabaseMock } = vi.hoisted(() => ({
  supabaseMock: {
    from: vi.fn(),
    rpc: vi.fn(),
    channel: vi.fn(),
    removeChannel: vi.fn(),
  },
}));
vi.mock('../src/lib/supabase', () => ({ supabase: supabaseMock }));

import { AdminSupportInbox } from '../src/components/AdminSupportInbox';
import { writeSwrCache } from '../src/lib/swrCache';
import type { AdminSupportThread } from '../src/lib/adminSupportInbox';

const sampleThreads: AdminSupportThread[] = [
  {
    id: 'req-wa-1',
    userId: 'cust-1',
    customerName: 'Rahul Das',
    customerEmail: 'rahul.das@gmail.com',
    customerPhone: '9876543210',
    avatarUrl: 'https://cdn.example.test/avatars/rahul.jpg',
    initials: 'RD',
    avatarToneClass: 'bg-[#00A884] text-white',
    category: 'Order issue',
    subject: 'Classic 350 gel seat fitting',
    initialMessage: 'Hello, can I visit today at 4 PM?',
    status: 'open',
    orderNumber: 'RGC-2026-881',
    relatedOrderId: 'ord-1',
    attachmentCount: 0,
    lastMessageText: 'Hello, can I visit today at 4 PM?',
    lastMessageSenderRole: 'customer',
    lastMessageHasAttachment: false,
    lastMessageAt: '2026-12-02T09:15:00Z',
    createdAt: '2026-12-02T09:15:00Z',
    unreadCount: 2,
    unreadEventIds: ['evt-1', 'evt-2'],
  },
  {
    id: 'req-wa-2',
    userId: 'cust-2',
    customerName: 'Amina Begum',
    customerEmail: 'amina.rider@gmail.com',
    customerPhone: '9123456789',
    avatarUrl: null,
    initials: 'AB',
    avatarToneClass: 'bg-[#007AFF] text-white',
    category: 'Product question',
    subject: 'Waterproof cover for Activa',
    initialMessage: 'Do you have matte black?',
    status: 'resolved',
    orderNumber: null,
    relatedOrderId: null,
    attachmentCount: 1,
    lastMessageText: 'Yes, matte black is ready in stock!',
    lastMessageSenderRole: 'admin',
    lastMessageHasAttachment: false,
    lastMessageAt: '2026-12-01T14:20:00Z',
    createdAt: '2026-12-01T12:00:00Z',
    unreadCount: 0,
    unreadEventIds: [],
  },
];

describe('AdminSupportInbox WhatsApp layout', () => {
  it('renders WhatsApp-style chat list with customer avatars, names, Gmail addresses, and previews', () => {
    writeSwrCache('admin:support:inbox:v1', { threads: sampleThreads });
    const html = renderToStaticMarkup(
      <AdminSupportInbox
        adminUserId="admin-1"
        customers={[]}
        orders={[]}
        notify={() => undefined}
      />,
    );

    expect(html).toContain('Support Chats');
    expect(html).toContain('Rahul Das');
    expect(html).toContain('rahul.das@gmail.com');
    expect(html).toContain('https://cdn.example.test/avatars/rahul.jpg');
    expect(html).toContain('Classic 350 gel seat fitting');
    expect(html).toContain('Amina Begum');
    expect(html).toContain('amina.rider@gmail.com');
    expect(html).toContain('You: ');
    expect(html).toContain('Rofik Godi Support Desk');
  });

  it('opens the selected chat header with customer name, Gmail, avatar, order link, and status selector', () => {
    writeSwrCache('admin:support:inbox:v1', { threads: sampleThreads });
    const html = renderToStaticMarkup(
      <AdminSupportInbox
        adminUserId="admin-1"
        customers={[]}
        orders={[]}
        initialSupportRequestId="req-wa-1"
        onOpenCustomer={() => undefined}
        onOpenOrder={() => undefined}
        notify={() => undefined}
      />,
    );

    expect(html).toContain('Rahul Das');
    expect(html).toContain('rahul.das@gmail.com');
    expect(html).toContain('Order #RGC-2026-881');
    expect(html).toContain('Conversation status');
    expect(html).toContain('Back to support chats');
  });
});
