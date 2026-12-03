import type { SupportAttachment, SupportMessageRecord } from './supabaseSupport';

export const DEFAULT_RECENT_REPLY_PREVIEW_LIMIT = 4;

export type SupportReplyPreviewItem = {
  id: string;
  senderRole: 'admin' | 'customer';
  senderLabel: 'Workshop' | 'You';
  text: string;
  attachmentLabel: string | null;
  attachmentCount: number;
  createdAt: string;
  showSenderLabel: boolean;
  isConsecutive: boolean;
  isFallback?: boolean;
};

export type SupportReplyPreviewResult = {
  items: SupportReplyPreviewItem[];
  totalCount: number;
  hiddenCount: number;
  latestTimestamp: string;
  latestIsWorkshopReply: boolean;
};

function formatAttachmentLabel(attachments: SupportAttachment[] | undefined): {
  label: string | null;
  count: number;
} {
  if (!Array.isArray(attachments) || attachments.length === 0) {
    return { label: null, count: 0 };
  }
  if (attachments.length === 1) {
    const name = typeof attachments[0]?.name === 'string' ? attachments[0].name.trim() : '';
    return { label: name || '1 attachment', count: 1 };
  }
  return { label: `${attachments.length} attachments`, count: attachments.length };
}

export function getRecentSupportRepliesPreview(
  messages: SupportMessageRecord[] | null | undefined,
  options?: {
    limit?: number;
    fallbackBody?: string;
    fallbackCreatedAt?: string;
  },
): SupportReplyPreviewResult {
  const limit = Math.max(1, Math.min(10, Math.floor(options?.limit ?? DEFAULT_RECENT_REPLY_PREVIEW_LIMIT)));
  const fallbackBody = (options?.fallbackBody ?? '').trim() || 'The workshop team has sent a new update.';
  const fallbackCreatedAt = options?.fallbackCreatedAt ?? '';

  const validMessages = (Array.isArray(messages) ? messages : [])
    .filter((entry): entry is SupportMessageRecord => {
      if (!entry || typeof entry !== 'object') return false;
      const trimmed = typeof entry.message === 'string' ? entry.message.trim() : '';
      const hasAttachments = Array.isArray(entry.attachments) && entry.attachments.length > 0;
      return Boolean(trimmed || hasAttachments);
    })
    .slice()
    .sort((left, right) => {
      const timeCmp = String(left.created_at || '').localeCompare(String(right.created_at || ''));
      if (timeCmp !== 0) return timeCmp;
      return String(left.id || '').localeCompare(String(right.id || ''));
    });

  if (validMessages.length === 0) {
    return {
      items: [
        {
          id: 'fallback-latest-reply',
          senderRole: 'admin',
          senderLabel: 'Workshop',
          text: fallbackBody,
          attachmentLabel: null,
          attachmentCount: 0,
          createdAt: fallbackCreatedAt,
          showSenderLabel: true,
          isConsecutive: false,
          isFallback: true,
        },
      ],
      totalCount: 1,
      hiddenCount: 0,
      latestTimestamp: fallbackCreatedAt,
      latestIsWorkshopReply: true,
    };
  }

  const totalCount = validMessages.length;
  const sliced = validMessages.slice(-limit);
  const hiddenCount = Math.max(0, totalCount - sliced.length);
  const newest = sliced.at(-1)!;

  const items: SupportReplyPreviewItem[] = sliced.map((entry, index) => {
    const prev = index > 0 ? sliced[index - 1] : null;
    const isConsecutive = Boolean(prev && prev.sender_role === entry.sender_role);
    const { label: attachmentLabel, count: attachmentCount } = formatAttachmentLabel(entry.attachments);
    return {
      id: entry.id,
      senderRole: entry.sender_role,
      senderLabel: entry.sender_role === 'admin' ? 'Workshop' : 'You',
      text: typeof entry.message === 'string' ? entry.message.trim() : '',
      attachmentLabel,
      attachmentCount,
      createdAt: entry.created_at,
      showSenderLabel: !isConsecutive,
      isConsecutive,
    };
  });

  return {
    items,
    totalCount,
    hiddenCount,
    latestTimestamp: newest.created_at || fallbackCreatedAt,
    latestIsWorkshopReply: newest.sender_role === 'admin',
  };
}
