import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import { isChunkLoadError } from '../lib/lazyWithRetry';

interface AppErrorBoundaryProps {
  children: ReactNode;
}

interface AppErrorBoundaryState {
  failed: boolean;
}

const CHUNK_RELOAD_GUARD_KEY = 'rofik-godi:chunk-reload-at';

// A chunk load error almost always means the tab is running a stale app shell
// that references hashed chunks deleted by a newer deployment. Purge the
// service worker caches so the forced reload fetches the fresh shell; skipped
// while offline so the cached app remains the fallback.
const purgeStaleAppCaches = async () => {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  try {
    if (typeof caches !== 'undefined') {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((key) => key.startsWith('rofik-godi-')).map((key) => caches.delete(key)),
      );
    }
  } catch {
    // Best effort; the reload below must happen regardless.
  }
  try {
    if ('serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map((registration) => registration.unregister()));
    }
  } catch {
    // Best effort; the reload below must happen regardless.
  }
};

export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  state: AppErrorBoundaryState = { failed: false };

  static getDerivedStateFromError(): AppErrorBoundaryState {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application render failed:', error, info);

    if (isChunkLoadError(error) && typeof window !== 'undefined') {
      try {
        const lastReloadAt = Number(sessionStorage.getItem(CHUNK_RELOAD_GUARD_KEY) || '0');
        if (!Number.isFinite(lastReloadAt) || Date.now() - lastReloadAt > 15_000) {
          sessionStorage.setItem(CHUNK_RELOAD_GUARD_KEY, String(Date.now()));
          void Promise.race([
            purgeStaleAppCaches(),
            new Promise((resolve) => setTimeout(resolve, 1500)),
          ]).finally(() => window.location.reload());
          return;
        }
      } catch {
        // Fall through to manual reload UI if sessionStorage is unavailable.
      }
    }
  }

  render() {
    if (this.state.failed) {
      return (
        <div className="fixed inset-0 z-[100] flex min-h-screen flex-col items-center justify-center bg-[#F2F2F7] px-6 text-center text-[#1C1C1E]">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 ring-1 ring-black/[0.05] shadow-sm">
            <span className="mx-auto inline-flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#FF3B30] text-white shadow-xs">
              <AlertTriangle className="h-5 w-5" strokeWidth={2} />
            </span>
            <h1 className="mt-3.5 text-lg font-bold tracking-tight text-[#1C1C1E]">Something went wrong</h1>
            <p className="mt-1.5 text-sm text-[#636366]">Please reload the app.</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 w-full rounded-xl bg-[#007AFF] px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-[#0066D6]"
            >
              Reload
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
