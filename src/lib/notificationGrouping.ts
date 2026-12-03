import {
  getSupportRequestIdFromNotification,
  isSupportNotification,
  type NotificationLike,
} from './notificationCategory';
import {
  isNotificationEnabledByPreferences,
  type CustomerNotificationPreferences,
} from './customerPreferences';

export const NOTIFICATION_GROUP_REPLY_PREVIEW_LIMIT = 4;

export type GroupedNotificationBase = NotificationLike & {
  id: string;
  action_url?: string | null;
  image_url?: string | null;
  read_at: string | null;
  created_at: string;
  expires_at?: string | null;
};

export type SupportNotificationGroupReply = {
  id: string;
  body: string;
  created_at: string;
  isUnread: boolean;
};

export type GroupedNotificationItem<T extends GroupedNotificationBase = GroupedNotificationBase> = T & {
  groupedIds: string[];
  unreadIds: string[];
  totalCount: number;
  unreadCount: number;
  supportRequestId: string | null;
  isSupportGroup: boolean;
  displayTitle: string;
  recentReplies: SupportNotificationGroupReply[];
};

const toTimestamp = (value: string): number => {
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

export function groupCustomerNotifications<T extends GroupedNotificationBase>(
  items: readonly T[],
  replyPreviewLimit = NOTIFICATION_GROUP_REPLY_PREVIEW_LIMIT,
): GroupedNotificationItem<T>[] {
  const limit = Math.max(1, Math.min(10, Math.floor(replyPreviewLimit)));
  const sorted = [...items].sort(
    (left, right) => toTimestamp(right.created_at) - toTimestamp(left.created_at),
  );

  const supportGroups = new Map<string, T[]>();
  const resultEntries: Array<
    | { kind: 'single'; item: T }
    | { kind: 'support-group'; key: string }
  > = [];

  for (const item of sorted) {
    const supportRequestId = isSupportNotification(item)
      ? getSupportRequestIdFromNotification(item)
      : null;

    if (!supportRequestId) {
      resultEntries.push({ kind: 'single', item });
      continue;
    }

    const key = supportRequestId.toLowerCase();
    const existing = supportGroups.get(key);
    if (existing) {
      existing.push(item);
    } else {
      supportGroups.set(key, [item]);
      resultEntries.push({ kind: 'support-group', key });
    }
  }

  return resultEntries.map((entry) => {
    if (entry.kind === 'single') {
      const item = entry.item;
      return {
        ...item,
        groupedIds: [item.id],
        unreadIds: item.read_at ? [] : [item.id],
        totalCount: 1,
        unreadCount: item.read_at ? 0 : 1,
        supportRequestId: null,
        isSupportGroup: false,
        displayTitle: item.title,
        recentReplies: [],
      };
    }

    const group = supportGroups.get(entry.key) || [];
    const representative = group[0];
    const supportRequestId = getSupportRequestIdFromNotification(representative);
    const groupedIds = group.map((item) => item.id);
    const unreadIds = group.filter((item) => !item.read_at).map((item) => item.id);
    const totalCount = group.length;
    const unreadCount = unreadIds.length;
    const isUnread = unreadCount > 0;

    // `group` is sorted newest-first; take the newest `limit` replies and
    // reverse them into chronological reading order (oldest -> newest).
    const recentReplies = group
      .filter((item) => item.body.trim().length > 0)
      .slice(0, limit)
      .reverse()
      .map((item) => ({
        id: item.id,
        body: item.body.trim(),
        created_at: item.created_at,
        isUnread: !item.read_at,
      }));

    return {
      ...representative,
      read_at: isUnread ? null : representative.read_at,
      groupedIds,
      unreadIds,
      totalCount,
      unreadCount,
      supportRequestId,
      isSupportGroup: totalCount > 1,
      displayTitle:
        totalCount > 1
          ? `Workshop sent ${totalCount} replies`
          : representative.title,
      recentReplies,
    };
  });
}

export function countUnreadGroupedNotifications<T extends GroupedNotificationBase>(
  items: readonly T[],
  isEnabled?: (item: T) => boolean,
): number {
  const filtered = isEnabled ? items.filter(isEnabled) : items;
  return groupCustomerNotifications(filtered).filter((group) => group.unreadCount > 0).length;
}
