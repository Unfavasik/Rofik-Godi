import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Moon, Navigation, Phone, Sun, Wrench } from 'lucide-react';
import { WORKSHOP_INFO } from '../data/products';

/**
 * Full-screen storefront closure shown to customers while the admin has
 * enabled maintenance mode. Frosted-glass iOS presentation with light and
 * dark appearance; admins reach the panel directly through /admin.
 */
export const MaintenanceView: React.FC = () => {
  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light',
  );
  const [toastVisible, setToastVisible] = useState(false);
  const [copied, setCopied] = useState(false);
  const toastTimer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  const copyNumber = async () => {
    const number = WORKSHOP_INFO.phone;
    try {
      await navigator.clipboard.writeText(number);
    } catch {
      const field = document.createElement('textarea');
      field.value = number;
      field.setAttribute('readonly', '');
      field.style.position = 'fixed';
      field.style.opacity = '0';
      document.body.appendChild(field);
      field.select();
      document.execCommand('copy');
      field.remove();
    }
    setCopied(true);
    setToastVisible(true);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => {
      setToastVisible(false);
      setCopied(false);
    }, 2200);
  };

  const directionsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${WORKSHOP_INFO.name}, ${WORKSHOP_INFO.address}`,
  )}`;

  return (
    <main
      role="status"
      aria-live="polite"
      data-testid="maintenance-view"
      data-theme={theme}
      className="maintenance-scene relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-5 py-10 pb-[max(2.5rem,env(safe-area-inset-bottom))] text-[#1C1C1E]"
    >
      <style>{`
        .maintenance-scene {
          font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Segoe UI", Roboto, sans-serif;
          background:
            radial-gradient(52rem 36rem at 8% -6%, rgba(255, 159, 10, 0.20), transparent 62%),
            radial-gradient(44rem 32rem at 108% 12%, rgba(0, 122, 255, 0.14), transparent 60%),
            radial-gradient(40rem 30rem at 50% 118%, rgba(255, 122, 0, 0.12), transparent 62%),
            #F5F5F7;
          color: #1C1C1E;
        }
        .maintenance-scene[data-theme='dark'] {
          background:
            radial-gradient(52rem 36rem at 8% -6%, rgba(255, 159, 10, 0.16), transparent 62%),
            radial-gradient(44rem 32rem at 108% 12%, rgba(10, 132, 255, 0.13), transparent 60%),
            radial-gradient(40rem 30rem at 50% 118%, rgba(255, 122, 0, 0.09), transparent 62%),
            #060608;
          color: #F5F5F7;
        }
        .maintenance-scene[data-theme='dark'] .m-glass {
          background: rgba(32, 32, 36, 0.55);
          --m-ring: rgba(255, 255, 255, 0.12);
          --m-secondary: rgba(245, 245, 247, 0.62);
          --m-fill: rgba(255, 255, 255, 0.08);
        }
        .m-glass {
          background: rgba(255, 255, 255, 0.62);
          -webkit-backdrop-filter: blur(28px) saturate(180%);
          backdrop-filter: blur(28px) saturate(180%);
          --m-ring: rgba(0, 0, 0, 0.08);
          --m-secondary: #6E6E73;
          --m-fill: rgba(255, 255, 255, 0.55);
        }
        .m-icon-tile {
          background: linear-gradient(180deg, #FFB340 0%, #FF9F0A 46%, #FF7A00 100%);
          box-shadow:
            inset 0 1.5px 1px rgba(255, 255, 255, 0.55),
            inset 0 -2px 6px rgba(146, 64, 0, 0.28),
            0 10px 24px -8px rgba(255, 122, 0, 0.55);
        }
        .m-dot-ping { animation: m-ping 1.8s cubic-bezier(0, 0, 0.2, 1) infinite; }
        @keyframes m-ping {
          0% { transform: scale(1); opacity: 0.7; }
          75%, 100% { transform: scale(2.6); opacity: 0; }
        }
        .m-toast {
          transition:
            transform 480ms cubic-bezier(0.34, 1.56, 0.64, 1),
            opacity 260ms ease;
        }

        /* Ambient drifting light blobs */
        .m-blob {
          position: absolute;
          border-radius: 9999px;
          filter: blur(70px);
          pointer-events: none;
          will-change: transform;
        }
        .m-blob-a {
          width: 22rem; height: 22rem; top: -7rem; left: -9rem;
          background: rgba(255, 159, 10, 0.32);
          animation: m-drift-a 22s ease-in-out infinite alternate;
        }
        .m-blob-b {
          width: 20rem; height: 20rem; top: 32%; right: -10rem;
          background: rgba(0, 122, 255, 0.24);
          animation: m-drift-b 27s ease-in-out infinite alternate;
        }
        .m-blob-c {
          width: 24rem; height: 24rem; bottom: -9rem; left: 18%;
          background: rgba(255, 122, 0, 0.2);
          animation: m-drift-c 31s ease-in-out infinite alternate;
        }
        .maintenance-scene[data-theme='dark'] .m-blob-a { background: rgba(255, 159, 10, 0.2); }
        .maintenance-scene[data-theme='dark'] .m-blob-b { background: rgba(10, 132, 255, 0.18); }
        .maintenance-scene[data-theme='dark'] .m-blob-c { background: rgba(255, 122, 0, 0.13); }
        @keyframes m-drift-a {
          from { transform: translate(0, 0) scale(1); }
          to { transform: translate(6rem, 4rem) scale(1.15); }
        }
        @keyframes m-drift-b {
          from { transform: translate(0, 0) scale(1); }
          to { transform: translate(-5rem, 6rem) scale(1.1); }
        }
        @keyframes m-drift-c {
          from { transform: translate(0, 0) scale(1); }
          to { transform: translate(4rem, -5rem) scale(1.12); }
        }

        /* Staggered entrance */
        .m-rise {
          opacity: 0;
          animation: m-rise 0.7s cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        @keyframes m-rise {
          from { opacity: 0; transform: translateY(18px) scale(0.97); }
          to { opacity: 1; transform: none; }
        }
        .m-d1 { animation-delay: 0.05s; }
        .m-d2 { animation-delay: 0.12s; }
        .m-d3 { animation-delay: 0.2s; }
        .m-d4 { animation-delay: 0.28s; }
        .m-d5 { animation-delay: 0.36s; }
        .m-d6 { animation-delay: 0.44s; }
        .m-d7 { animation-delay: 0.52s; }
        .m-d8 { animation-delay: 0.6s; }

        /* Icon pop, float and halo */
        .m-pop {
          opacity: 0;
          animation: m-pop 0.8s cubic-bezier(0.34, 1.56, 0.64, 1) 0.18s both;
        }
        @keyframes m-pop {
          0% { opacity: 0; transform: scale(0.4) translateY(10px); }
          60% { opacity: 1; transform: scale(1.08); }
          100% { opacity: 1; transform: scale(1); }
        }
        .m-float { animation: m-float 5.5s ease-in-out 1.1s infinite alternate; }
        @keyframes m-float {
          from { transform: translateY(0); }
          to { transform: translateY(-5px); }
        }
        .m-halo {
          position: absolute;
          inset: -12px;
          border-radius: 28px;
          background: radial-gradient(circle, rgba(255, 159, 10, 0.38), transparent 70%);
          animation: m-halo 3.4s ease-out 1.2s infinite;
          pointer-events: none;
        }
        @keyframes m-halo {
          0% { transform: scale(0.9); opacity: 0.55; }
          70%, 100% { transform: scale(1.4); opacity: 0; }
        }

        /* CTA sheen sweep */
        .m-shine { position: relative; overflow: hidden; }
        .m-shine::after {
          content: "";
          position: absolute;
          inset: 0;
          width: 55%;
          background: linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.5) 50%, rgba(255,255,255,0) 100%);
          transform: translateX(-130%) skewX(-22deg);
          animation: m-shine 4.6s cubic-bezier(0.4, 0, 0.2, 1) 1.4s infinite;
          pointer-events: none;
        }
        @keyframes m-shine {
          0% { transform: translateX(-130%) skewX(-22deg); }
          45%, 100% { transform: translateX(320%) skewX(-22deg); }
        }

        @media (prefers-reduced-motion: reduce) {
          .m-dot-ping { animation: none; }
          .m-toast { transition: opacity 200ms ease; }
          .m-blob, .m-float, .m-halo { animation: none !important; }
          .m-shine::after { animation: none !important; opacity: 0; }
          .m-rise, .m-pop {
            animation: none !important;
            opacity: 1 !important;
            transform: none !important;
          }
        }
      `}</style>

      {/* Ambient light blobs */}
      <div className="m-blob m-blob-a" aria-hidden="true" />
      <div className="m-blob m-blob-b" aria-hidden="true" />
      <div className="m-blob m-blob-c" aria-hidden="true" />

      {/* Dynamic Island toast */}
      <div className="pointer-events-none fixed inset-x-0 top-[max(1rem,env(safe-area-inset-top))] z-50 flex justify-center" aria-live="assertive">
        <div
          className={`m-toast flex items-center gap-2 rounded-full bg-black/85 px-4 py-2.5 text-[13px] font-semibold text-white shadow-[0_12px_32px_-8px_rgba(0,0,0,0.5)] ring-1 ring-white/15 backdrop-blur-xl ${
            toastVisible ? 'translate-y-0 scale-100 opacity-100' : '-translate-y-6 scale-90 opacity-0'
          }`}
        >
          <span className="grid h-5 w-5 place-items-center rounded-full bg-[#34C759]">
            <Check className="h-3 w-3 text-white" strokeWidth={3} aria-hidden="true" />
          </span>
          Number copied
        </div>
      </div>

      {/* Appearance toggle */}
      <button
        type="button"
        onClick={() => setTheme((current) => (current === 'light' ? 'dark' : 'light'))}
        aria-label={theme === 'light' ? 'Switch to dark appearance' : 'Switch to light appearance'}
        className="m-glass m-rise m-d1 absolute right-5 top-[max(1.25rem,env(safe-area-inset-top))] grid h-10 w-10 place-items-center rounded-full text-[#1C1C1E] shadow-[0_2px_10px_rgba(0,0,0,0.06)] ring-1 ring-[var(--m-ring)] transition-transform duration-200 active:scale-90"
      >
        {theme === 'light' ? (
          <Moon className="h-[18px] w-[18px]" aria-hidden="true" />
        ) : (
          <Sun className="h-[18px] w-[18px]" aria-hidden="true" />
        )}
      </button>

      <section className="m-glass m-rise w-full max-w-sm rounded-[28px] p-6 text-center shadow-[0_24px_60px_-24px_rgba(0,0,0,0.28)] ring-1 ring-[var(--m-ring)]">
        {/* Live status pill */}
        <span className="m-rise m-d1 inline-flex items-center gap-2 rounded-full bg-[var(--m-fill)] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--m-secondary)] ring-1 ring-[var(--m-ring)]">
          <span className="relative flex h-2 w-2">
            <span className="m-dot-ping absolute inline-flex h-full w-full rounded-full bg-[#FF9F0A]" aria-hidden="true" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-[#FF9F0A]" aria-hidden="true" />
          </span>
          System Maintenance
        </span>

        {/* App icon */}
        <div className="m-float relative mx-auto mt-5 w-fit">
          <span className="m-halo" aria-hidden="true" />
          <div className="m-icon-tile m-pop relative grid h-[72px] w-[72px] place-items-center rounded-[20px]">
            <Wrench className="h-8 w-8 text-white" strokeWidth={2.2} aria-hidden="true" />
          </div>
        </div>

        <h1 className="m-rise m-d3 mt-4 text-[24px] font-bold tracking-[-0.02em]">We&apos;ll be back soon</h1>
        <p className="m-rise m-d4 mx-auto mt-2 max-w-[32ch] text-[14px] leading-relaxed text-[var(--m-secondary)]">
          The store is temporarily closed for maintenance. Orders and browsing will be available
          again shortly — please check back in a little while.
        </p>

        {/* Primary CTA */}
        <a
          href={`tel:${WORKSHOP_INFO.phone.replace(/[^+\d]/g, '')}`}
          className="m-rise m-d5 m-shine mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-[14px] bg-[#007AFF] text-[16px] font-semibold text-white shadow-[0_10px_24px_-8px_rgba(0,122,255,0.6)] transition-transform duration-150 ease-out hover:bg-[#0066D6] active:scale-[0.97]"
        >
          <Phone className="h-[18px] w-[18px]" aria-hidden="true" />
          Call the workshop
        </a>

        {/* Secondary actions */}
        <div className="m-rise m-d6 mt-2.5 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => void copyNumber()}
            className="flex min-h-11 items-center justify-center gap-1.5 rounded-[14px] bg-[var(--m-fill)] text-[14px] font-semibold text-[#007AFF] ring-1 ring-[var(--m-ring)] transition-transform duration-150 ease-out active:scale-[0.97]"
          >
            {copied ? (
              <Check className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Copy className="h-4 w-4" aria-hidden="true" />
            )}
            {copied ? 'Copied' : 'Copy Number'}
          </button>
          <a
            href={directionsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-11 items-center justify-center gap-1.5 rounded-[14px] bg-[var(--m-fill)] text-[14px] font-semibold text-[#007AFF] ring-1 ring-[var(--m-ring)] transition-transform duration-150 ease-out active:scale-[0.97]"
          >
            <Navigation className="h-4 w-4" aria-hidden="true" />
            Directions
          </a>
        </div>

        {/* Grouped inset info */}
        <div className="m-rise m-d7 mt-4 overflow-hidden rounded-[14px] bg-[var(--m-fill)] text-left ring-1 ring-[var(--m-ring)]">
          <div className="flex items-center justify-between gap-3 px-4 py-3">
            <span className="shrink-0 text-[13px] text-[var(--m-secondary)]">Phone</span>
            <a
              href={`tel:${WORKSHOP_INFO.phone.replace(/[^+\d]/g, '')}`}
              className="text-right text-[13px] font-semibold tabular-nums"
            >
              {WORKSHOP_INFO.phone}
            </a>
          </div>
          <div className="border-t border-[var(--m-ring)] px-4 py-3">
            <span className="block text-[13px] text-[var(--m-secondary)]">Workshop Address</span>
            <span className="mt-0.5 block text-[13px] font-medium leading-snug">
              {WORKSHOP_INFO.address}
            </span>
          </div>
        </div>
      </section>

      <p className="m-rise m-d8 mt-5 text-center text-[11px] font-medium tracking-wide text-[var(--m-secondary)]">
        {WORKSHOP_INFO.name} · {WORKSHOP_INFO.workingHours}
      </p>
    </main>
  );
};
