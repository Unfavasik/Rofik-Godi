export const SW_CATALOG_READY_EVENT = 'rofik-godi:sw-catalog-ready';

const warmedMediaUrls = new Set<string>();
const queuedMediaUrls = new Set<string>();
let syncInitialized = false;
let controllerWarmed = false;

async function getActiveServiceWorker(): Promise<ServiceWorker | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
  if (navigator.serviceWorker.controller) return navigator.serviceWorker.controller;
  try {
    const registration = await navigator.serviceWorker.ready;
    return registration.active ?? navigator.serviceWorker.controller ?? null;
  } catch {
    return null;
  }
}

function postToWorker(worker: ServiceWorker | null, message: Record<string, unknown>): boolean {
  if (!worker) return false;
  try {
    worker.postMessage(message);
    return true;
  } catch {
    return false;
  }
}

function scheduleIdle(task: () => void): void {
  if (typeof window === 'undefined') return;
  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(task, { timeout: 2500 });
  } else {
    window.setTimeout(task, 250);
  }
}

function collectRuntimeAssetUrls(): string[] {
  if (typeof document === 'undefined' || typeof window === 'undefined') return [];
  const urls = new Set<string>();

  document.querySelectorAll<HTMLScriptElement>('script[src]').forEach((el) => {
    if (el.src) urls.add(el.src);
  });
  document
    .querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"][href], link[rel="modulepreload"][href], link[rel="manifest"][href]')
    .forEach((el) => {
      if (el.href) urls.add(el.href);
    });

  if (typeof performance !== 'undefined' && typeof performance.getEntriesByType === 'function') {
    for (const entry of performance.getEntriesByType('resource')) {
      if (entry.name) urls.add(entry.name);
    }
  }

  return Array.from(urls);
}

function flushQueuedMedia(worker: ServiceWorker): void {
  if (queuedMediaUrls.size === 0) return;
  const batch = Array.from(queuedMediaUrls);
  queuedMediaUrls.clear();
  postToWorker(worker, {
    type: 'WARM_CATALOG_MEDIA',
    urls: batch,
  });
}

export function warmServiceWorkerCatalogMedia(urls: ReadonlyArray<string>): void {
  if (typeof window === 'undefined') return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

  const pending: string[] = [];
  for (const raw of urls) {
    const normalized = raw.trim();
    if (!normalized || warmedMediaUrls.has(normalized)) continue;
    warmedMediaUrls.add(normalized);
    pending.push(normalized);
  }

  if (pending.length === 0) return;

  const controller = typeof navigator !== 'undefined' && 'serviceWorker' in navigator
    ? navigator.serviceWorker.controller
    : null;

  if (!controller) {
    for (const url of pending) queuedMediaUrls.add(url);
    void getActiveServiceWorker().then((worker) => {
      if (worker) flushQueuedMedia(worker);
    });
    return;
  }

  scheduleIdle(() => {
    postToWorker(controller, {
      type: 'WARM_CATALOG_MEDIA',
      urls: pending,
    });
  });
}

export function clearServiceWorkerCatalogCache(): void {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  postToWorker(navigator.serviceWorker.controller ?? null, {
    type: 'CLEAR_CATALOG_CACHE',
  });
}

export function warmServiceWorkerRuntimeAssets(): void {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  if (navigator.onLine === false) return;
  const runtimeUrls = collectRuntimeAssetUrls();
  if (runtimeUrls.length === 0) return;
  const worker = navigator.serviceWorker.controller;
  if (worker) {
    postToWorker(worker, {
      type: 'WARM_RUNTIME_ASSETS',
      urls: runtimeUrls,
    });
    return;
  }
  void getActiveServiceWorker().then((active) => {
    if (active) {
      postToWorker(active, {
        type: 'WARM_RUNTIME_ASSETS',
        urls: runtimeUrls,
      });
    }
  });
}

export function initServiceWorkerCatalogSync(): void {
  if (syncInitialized || typeof window === 'undefined') return;
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  syncInitialized = true;

  const warmWithWorker = (worker: ServiceWorker | null, triggerCatalogRefresh: boolean) => {
    if (!worker) return;
    flushQueuedMedia(worker);
    const runtimeUrls = collectRuntimeAssetUrls();
    if (runtimeUrls.length > 0) {
      postToWorker(worker, {
        type: 'WARM_RUNTIME_ASSETS',
        urls: runtimeUrls,
      });
    }
    if (triggerCatalogRefresh && !controllerWarmed) {
      controllerWarmed = true;
      window.dispatchEvent(new Event(SW_CATALOG_READY_EVENT));
    }
  };

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    warmWithWorker(navigator.serviceWorker.controller, true);
  });

  void navigator.serviceWorker.ready.then((registration) => {
    const activeWorker = navigator.serviceWorker.controller ?? registration.active ?? null;
    warmWithWorker(activeWorker, Boolean(navigator.serviceWorker.controller));
  }).catch(() => {});
}
