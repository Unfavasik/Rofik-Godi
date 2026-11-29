import test from 'node:test';
import assert from 'node:assert/strict';
import { readCachedSessionUser } from './cachedSession';

const installMockLocalStorage = (entries: Record<string, string>) => {
  const map = new Map(Object.entries(entries));
  const keys = () => Array.from(map.keys());
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      get length() {
        return map.size;
      },
      key(index: number) {
        return keys()[index] ?? null;
      },
      getItem(key: string) {
        return map.get(key) ?? null;
      },
      setItem(key: string, value: string) {
        map.set(key, String(value));
      },
      removeItem(key: string) {
        map.delete(key);
      },
      clear() {
        map.clear();
      },
    },
  });
};

test('readCachedSessionUser returns null when localStorage is unavailable or has no Supabase token', () => {
  delete (globalThis as Record<string, unknown>).localStorage;
  assert.equal(readCachedSessionUser(), null);

  installMockLocalStorage({ 'other-key': '{}' });
  assert.equal(readCachedSessionUser(), null);
});

test('readCachedSessionUser reads top-level and currentSession Supabase auth records', () => {
  installMockLocalStorage({
    'sb-demo-auth-token': JSON.stringify({
      refresh_token: 'refresh-1',
      user: { id: 'user-1', email: 'rider@example.com', user_metadata: { full_name: 'Rofik' } },
    }),
  });
  assert.deepEqual(readCachedSessionUser(), {
    id: 'user-1',
    email: 'rider@example.com',
    user_metadata: { full_name: 'Rofik' },
  });

  installMockLocalStorage({
    'sb-project-auth-token': JSON.stringify({
      currentSession: {
        refresh_token: 'refresh-2',
        user: { id: 'user-2', email: 'nested@example.com', user_metadata: { phone: '9876543210' } },
      },
    }),
  });
  assert.deepEqual(readCachedSessionUser(), {
    id: 'user-2',
    email: 'nested@example.com',
    user_metadata: { phone: '9876543210' },
  });
});

test('readCachedSessionUser ignores corrupted JSON or entries without refresh_token', () => {
  installMockLocalStorage({
    'sb-broken-auth-token': '{bad json',
    'sb-norefresh-auth-token': JSON.stringify({ user: { id: 'user-3' } }),
  });
  assert.equal(readCachedSessionUser(), null);
});
