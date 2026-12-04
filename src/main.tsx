import { StrictMode } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import './index.css';
import { APP_ROUTE_PATHS } from './lib/appRoutes';
import { initServiceWorkerCatalogSync } from './lib/swCatalogSync';

if ('serviceWorker' in navigator) {
  if (import.meta.env.PROD) {
    initServiceWorkerCatalogSync();
    // The service worker diffs the served app shell against the fresh deploy
    // and signals here, so a tab stuck on a stale shell reloads onto the new
    // build instead of crashing on missing hashed chunks.
    navigator.serviceWorker.addEventListener('message', (event) => {
      if (event.data?.type !== 'APP_SHELL_UPDATED') return;
      try {
        const lastReloadAt = Number(sessionStorage.getItem('rofik-godi:shell-reload-at') || '0');
        if (Number.isFinite(lastReloadAt) && Date.now() - lastReloadAt <= 15_000) return;
        sessionStorage.setItem('rofik-godi:shell-reload-at', String(Date.now()));
      } catch {
        return;
      }
      window.location.reload();
    });
    window.addEventListener('load', () => {
      void navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then((registration) => registration.update());
    });
  } else {
    void navigator.serviceWorker.getRegistrations().then((registrations) => Promise.all(
      registrations.map((registration) => registration.unregister()),
    ));
  }
}

// Explicit URL table; App remains a single persistent layout so route changes
// do not reset authentication, cart, wishlist, or modal state.
const pagePaths = APP_ROUTE_PATHS
  .filter((path) => path !== '/')
  .map((path) => path.replace(/^\//, ''));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
    <BrowserRouter>
      <Routes>
        <Route element={<App />}>
          <Route index element={null} />
          {pagePaths.map((path) => <Route key={path} path={path} element={null} />)}
          <Route path="*" element={null} />
        </Route>
      </Routes>
    </BrowserRouter>
    </AppErrorBoundary>
  </StrictMode>,
);
