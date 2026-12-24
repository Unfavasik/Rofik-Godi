import React, { useEffect, useState } from 'react';

// Animated "rofik GODI CENTRE" splash: Dot Slingshot & Kinetic Roll.
// CSS is duplicated in index.html so the boot animation starts before React loads.
const css = `.rg-splash{--rg-s:1.4;position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;background:#0B5ED7;user-select:none;-webkit-user-select:none;transition:opacity .45s ease-out;will-change:opacity}
.rg-splash.rg-out,#rg-boot.rg-boot-out{opacity:0;pointer-events:none}
.rg-svg{width:min(78vw,420px);height:auto;overflow:visible}
.rg-svg *{transform-box:fill-box;transform-origin:center;backface-visibility:hidden}
.rg-svg .rg-dot,.rg-svg .rg-l,.rg-svg .rg-pulse,.rg-svg .rg-sub{will-change:transform,opacity}
@keyframes rgDot{
0%{opacity:0;transform:translate3d(-160px,8.5px,0) rotate(0deg);animation-timing-function:ease-out}
6%{opacity:1}
60%{opacity:1;transform:translate3d(0,8.5px,0) rotate(720deg) scale(1,1);animation-timing-function:cubic-bezier(.2,.8,.3,1)}
64%{transform:translate3d(0,8.5px,0) rotate(720deg) scale(1.16,.84);animation-timing-function:cubic-bezier(.2,.8,.3,1)}
80%{transform:translate3d(0,-32px,0) rotate(720deg) scale(.9,1.12);animation-timing-function:cubic-bezier(.5,0,.8,.6)}
92%{transform:translate3d(0,3px,0) scale(1.08,.92);animation-timing-function:ease-out}
100%{opacity:1;transform:translate3d(0,0,0) scale(1,1)}}
@keyframes rgLetter{
0%{opacity:0;transform:translate3d(0,24px,0) rotate(-6deg)}
40%{opacity:1}
100%{opacity:1;transform:translate3d(0,0,0) rotate(0deg)}}
@keyframes rgPulse{0%{opacity:.55;transform:scale(1)}100%{opacity:0;transform:scale(3.4)}}
@keyframes rgSub{from{opacity:0;letter-spacing:2px}to{opacity:1;letter-spacing:8px}}
.rg-dot{opacity:0;animation:rgDot calc(.9s * var(--rg-s)) linear calc(0s * var(--rg-s)) both}
.rg-l{opacity:0;animation:rgLetter calc(.4s * var(--rg-s)) cubic-bezier(.34,1.56,.64,1) both}
.rg-stem{animation-delay:calc(.65s * var(--rg-s))}.rg-f{animation-delay:calc(.7s * var(--rg-s))}.rg-k{animation-delay:calc(.75s * var(--rg-s))}.rg-o{animation-delay:calc(.8s * var(--rg-s))}.rg-r{animation-delay:calc(.85s * var(--rg-s))}
.rg-pulse{opacity:0;animation:rgPulse calc(.6s * var(--rg-s)) ease-out calc(1.15s * var(--rg-s)) forwards}
.rg-sub{opacity:0;animation:rgSub calc(.5s * var(--rg-s)) cubic-bezier(.22,1,.36,1) calc(1.15s * var(--rg-s)) both}
@media (prefers-reduced-motion:reduce){.rg-dot,.rg-l,.rg-pulse,.rg-sub{animation-duration:calc(.01s * var(--rg-s));animation-delay:calc(0s * var(--rg-s))}.rg-pulse{display:none}}`;

const LogoSvg = () => (
  <svg viewBox="55 110 395 235" className="rg-svg" aria-hidden="true">
      <g fill="#F8F6F0">
        <path className="rg-l rg-r" d="M 85 204 L 113 204 C 111 211 110 216 110 222 C 118 209 130 204 142 204 C 156 204 164 214 164 231 L 164 246 L 138 246 L 138 234 C 138 227 134 224 128 224 C 119 224 112 232 112 248 L 112 276 L 86 276 C 83 252 82 227 85 204 Z" />
        <path className="rg-l rg-o" fillRule="evenodd" d="M 200 208 C 224 208 240 223 240 243 C 240 264 223 278 199 278 C 175 278 160 263 160 243 C 160 223 176 208 200 208 Z M 198 228 C 189 228 183 234 183 242 C 183 250 189 256 198 256 C 207 256 213 250 213 242 C 213 234 207 228 198 228 Z" />
        <path className="rg-l rg-f" d="M 294 134 L 294 163 C 275 167 268 179 268 196 L 293 196 L 293 219 L 268 219 C 268 241 271 261 276 279 L 248 279 C 242 258 240 238 240 219 L 228 219 L 228 196 L 240 196 C 240 162 258 139 294 134 Z" />
        <path className="rg-l rg-stem" d="M 301 205 L 327 205 C 326 230 327 254 330 276 L 302 276 C 300 253 300 229 301 205 Z" />
        <path className="rg-l rg-k" d="M 343 133 L 372 133 C 367 166 364 195 363 221 C 373 210 385 204 398 204 C 412 204 420 212 420 223 C 420 234 411 243 396 250 C 403 263 413 274 426 282 L 406 301 C 390 288 378 271 371 251 C 383 246 392 240 392 233 C 392 229 389 227 385 227 C 375 227 365 239 362 257 L 362 276 L 335 276 C 335 227 338 179 343 133 Z" />
        <circle className="rg-dot" cx="315" cy="181" r="15.5" />
      </g>
      <circle className="rg-pulse" cx="315" cy="181" r="15.5" fill="none" stroke="#F8F6F0" strokeWidth="2" />
      <text className="rg-sub" x="256" y="324" fill="#F8F6F0" fontFamily="'Red Hat Display', -apple-system, BlinkMacSystemFont, sans-serif" fontSize="16" fontWeight="600" textAnchor="middle">GODI CENTRE</text>
  </svg>
);

/** Plain splash for loading fallbacks (Suspense / auth loading). */
export const SplashScreen: React.FC = () => (
  <div className="rg-splash" data-purpose="splash-screen" aria-label="Loading Rofik Godi Centre" role="status" aria-live="polite">
    <style>{css}</style>
    <LogoSvg />
  </div>
);

/** Removes the HTML-first boot splash after 3.5 s from navigation start, with a React fallback for development. */
export const SplashGate: React.FC<{ durationMs?: number }> = ({ durationMs = 3500 }) => {
  // index.html marks the document rg-skip-splash when this session already saw the splash.
  const [skipSplash] = useState(
    () =>
      typeof document !== 'undefined' &&
      (document.documentElement.classList.contains('rg-skip-splash') ||
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches),
  );
  const [phase, setPhase] = useState<'show' | 'out' | 'done'>(skipSplash ? 'done' : 'show');
  const [hasBootSplash] = useState(() => typeof document !== 'undefined' && document.getElementById('rg-boot') !== null);

  useEffect(() => {
    const bootSplash = document.getElementById('rg-boot');
    if (skipSplash) {
      if (bootSplash) bootSplash.remove();
      document.documentElement.classList.add('rg-page-ready');
      return;
    }
    const remainingMs = Math.max(0, durationMs - performance.now());
    const fade = window.setTimeout(() => {
      if (bootSplash) bootSplash.classList.add('rg-boot-out');
      else setPhase('out');
    }, remainingMs);
    const remove = window.setTimeout(() => {
      if (bootSplash) bootSplash.remove();
      document.documentElement.classList.add('rg-page-ready');
      if (!bootSplash) setPhase('done');
    }, remainingMs + 450);
    return () => {
      window.clearTimeout(fade);
      window.clearTimeout(remove);
    };
  }, [durationMs, skipSplash]);

  if (hasBootSplash || phase === 'done') return null;
  return (
    <div className={`rg-splash${phase === 'out' ? ' rg-out' : ''}`} data-purpose="splash-gate" aria-hidden="true">
      <style>{css}</style>
      <LogoSvg />
    </div>
  );
};
