/**
 * Onboarding.tsx — 3-screen intro (swipe / Next / Skip / dots)
 * Stack: React 19 + TypeScript + Tailwind CSS (no extra packages)
 *
 * Files:
 *   src/components/Onboarding.tsx
 *   src/assets/onboarding/slide-1.webp | slide-2.webp | slide-3.webp
 *
 * Optional font (index.html <head>):
 *   <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap" rel="stylesheet" />
 *
 * Usage (App.tsx): render from the Supabase auth guard while unauthenticated.
 */
import { useEffect, useRef, useState } from "react";
import type { PointerEvent } from "react";
import slide1 from "../assets/onboarding/slide-1.webp";
import slide2 from "../assets/onboarding/slide-2.webp";
import slide3 from "../assets/onboarding/slide-3.webp";
import { loadOnboardingConfig, type OnboardingConfig } from "../lib/onboardingConfig";

type Slide = { image: string; alt: string; title: string; text: string; cta: string };

const SLIDES: Slide[] = [
  {
    image: slide1,
    alt: "Rider sitting on a white scooter checking seat covers on phone",
    title: "Find the Perfect Seat Cover",
    text: "Explore premium seat covers for bikes and totos with ease.",
    cta: "Get Started",
  },
  {
    image: slide2,
    alt: "Rider showcasing different quilted seat cover designs and color options",
    title: "View Different Designs",
    text: "Check various seat cover designs, colors and materials.",
    cta: "Next",
  },
  {
    image: slide3,
    alt: "Smiling rider giving thumbs up beside a fitted quilted scooter seat cover with verified checkmark",
    title: "Reliable Quality & Service",
    text: "Get durable seat covers with the best quality and support.",
    cta: "Start Now",
  },
];

const EASE =
  "transition-transform duration-[450ms] ease-[cubic-bezier(.22,.8,.24,1)] motion-reduce:transition-none";

function Arrow({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

type Props = { onFinish?: () => void };

export default function Onboarding({ onFinish }: Props) {
  const [i, setI] = useState(0);
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const drag = useRef({ on: false, x0: 0, dx: 0 });
  const [config, setConfig] = useState<OnboardingConfig | null>(null);

  // Admin-managed onboarding: slide images can be replaced and the whole flow
  // can be switched off from the admin panel. Fails open to bundled defaults.
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;
  useEffect(() => {
    let active = true;
    loadOnboardingConfig().then((value) => {
      if (!active) return;
      setConfig(value);
      if (!value.enabled) onFinishRef.current?.();
    });
    return () => {
      active = false;
    };
  }, []);

  const slides = SLIDES.map((base, k) => {
    const override = config?.slides[k];
    return {
      ...base,
      image: override?.image_url || base.image,
      title: override?.title || base.title,
      text: override?.text || base.text,
      cta: override?.cta || base.cta,
    };
  });
  const last = slides.length - 1;

  const go = (n: number) => setI(Math.min(last, Math.max(0, n)));
  const next = () => (i < last ? go(i + 1) : onFinish?.());

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") setI((v) => Math.min(last, v + 1));
      if (e.key === "ArrowLeft") setI((v) => Math.max(0, v - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [last]);

  const onDown = (e: PointerEvent<HTMLElement>) => {
    if ((e.target as HTMLElement).closest("button")) return;
    drag.current = { on: true, x0: e.clientX, dx: 0 };
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onMove = (e: PointerEvent<HTMLElement>) => {
    if (!drag.current.on) return;
    let d = e.clientX - drag.current.x0;
    if ((i === 0 && d > 0) || (i === last && d < 0)) d *= 0.3; // edge resistance
    drag.current.dx = d;
    setDx(d);
  };

  const onUp = (e: PointerEvent<HTMLElement>) => {
    if (!drag.current.on) return;
    const d = drag.current.dx;
    drag.current.on = false;
    setDragging(false);
    setDx(0);
    if (Math.abs(d) > e.currentTarget.clientWidth * 0.18) go(i + (d < 0 ? 1 : -1));
  };

  const trackStyle = { transform: `translate3d(calc(${-i * 100}% + ${dx}px),0,0)` };
  const ease = dragging ? "" : EASE;

  // Hold a blank screen until the admin config resolves, so a disabled
  // onboarding never flashes the first slide.
  if (!config) {
    return (
      <main
        aria-busy="true"
        aria-label="Loading welcome"
        className="mx-auto h-[100dvh] w-full max-w-[400px] bg-white sm:my-4 sm:h-[min(calc(100dvh_-_2rem),820px)] sm:rounded-3xl"
      />
    );
  }

  return (
    <main
      aria-roledescription="carousel"
      aria-label="Welcome"
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      className="relative mx-auto flex h-[100dvh] w-full max-w-[400px] touch-pan-y select-none flex-col overflow-hidden bg-white text-[#1C1C1E] sm:my-4 sm:h-[min(calc(100dvh_-_2rem),820px)] sm:rounded-3xl sm:ring-1 sm:ring-black/[0.06] sm:shadow-2xl"
    >
      {/* Illustration */}
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <div className={`absolute inset-0 flex ${ease}`} style={trackStyle}>
          {slides.map((s, k) => (
            <div key={k} className="relative w-full shrink-0" aria-hidden={k !== i}>
              <img
                src={s.image}
                alt={s.alt}
                referrerPolicy="no-referrer"
                draggable={false}
                loading={k === i ? "eager" : "lazy"}
                decoding="async"
                fetchPriority={k === i ? "high" : "low"}
                className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[50%_42%]"
              />
            </div>
          ))}
        </div>
        <svg
          className="pointer-events-none absolute inset-x-0 -bottom-px h-12 w-full fill-white"
          viewBox="0 0 400 56"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path d="M0 30C60 6 120 6 190 26S330 52 400 22V56H0Z" />
        </svg>
      </div>

      {/* Dots */}
      <div className="flex justify-center gap-2 pb-3 pt-0.5" role="tablist" aria-label="Onboarding steps">
        {slides.map((s, k) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={k === i}
            aria-label={`Step ${k + 1}`}
            onClick={() => go(k)}
            className={`relative h-2 rounded-full transition-all duration-300 before:absolute before:-inset-x-1 before:-inset-y-2.5 before:content-[''] ${
              k === i ? "w-5 bg-[#007AFF]" : "w-2 bg-[#C7C7CC]"
            }`}
          />
        ))}
      </div>

      {/* Title + text */}
      <div className="overflow-hidden" aria-live="polite">
        <div className={`flex ${ease}`} style={trackStyle}>
          {slides.map((s, k) => (
            <div key={k} className="w-full shrink-0 px-5 text-center" aria-hidden={k !== i}>
              <h1 className="mb-2 text-[clamp(22px,6.5vw,27px)] font-bold leading-[1.15] tracking-[-0.025em] text-[#1C1C1E] [text-wrap:balance]">
                {s.title}
              </h1>
              <p className="mx-auto max-w-[30ch] text-[14px] font-normal leading-relaxed text-[#6E6E73]">
                {s.text}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center justify-between px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3.5">
        <button
          type="button"
          onClick={() => onFinish?.()}
          tabIndex={i === 0 ? -1 : 0}
          aria-hidden={i === 0}
          className={`overflow-hidden text-[16px] font-medium text-[#007AFF] transition-all duration-300 hover:opacity-75 ${
            i === 0 ? "pointer-events-none max-w-0 px-0 opacity-0" : "max-w-[84px] px-2.5 py-2.5"
          }`}
        >
          Skip
        </button>
        <button
          type="button"
          onClick={next}
          className={`banner-cta-shine group/cta relative h-[52px] rounded-full bg-[#007AFF] text-[18px] font-bold text-white shadow-[0_8px_20px_-6px_rgba(0,122,255,0.55)] transition-all duration-[400ms] hover:bg-[#0066D6] active:scale-[0.97] ${
            i === 0 ? "w-full" : "w-3/5"
          }`}
        >
          {slides[i].cta}
          <Arrow className="absolute right-5 top-[17px] h-5 w-5 transition-transform duration-200 group-hover/cta:translate-x-0.5" />
        </button>
      </div>
    </main>
  );
}
