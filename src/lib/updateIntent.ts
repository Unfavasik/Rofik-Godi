// Remembers that the user tapped the "Download" push notification, even if the router rewrites the URL.
const KEY = 'rg_app_update_intent';
const MAX_AGE_MS = 10 * 60 * 1000;
export const UPDATE_INTENT_EVENT = 'rg-app-update-intent';

export function markUpdateIntent() {
  try { sessionStorage.setItem(KEY, String(Date.now())); } catch { /* storage unavailable */ }
  try { window.dispatchEvent(new Event(UPDATE_INTENT_EVENT)); } catch { /* ignore */ }
}

export function hasUpdateIntent(): boolean {
  try {
    const at = Number(sessionStorage.getItem(KEY));
    return Number.isFinite(at) && at > 0 && Date.now() - at < MAX_AGE_MS;
  } catch { return false; }
}

export function clearUpdateIntent() {
  try { sessionStorage.removeItem(KEY); } catch { /* ignore */ }
}

// Also covers a cold start where the native shell opens the URL before React mounts.
try {
  if (new URLSearchParams(window.location.search).get('app_update') === '1') {
    sessionStorage.setItem(KEY, String(Date.now()));
  }
} catch { /* ignore */ }
