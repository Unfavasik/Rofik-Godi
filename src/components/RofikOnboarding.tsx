/**
 * RofikOnboarding.tsx — 3-screen welcome flow (swipe / Next / Skip / dots)
 * Stack: React 19 + TypeScript + Tailwind CSS (no extra packages)
 *
 * Files:
 *   src/components/RofikOnboarding.tsx
 *   src/assets/onboarding/welcome-1.webp | welcome-2.webp | welcome-3.webp
 *
 * Optional font (index.html <head>):
 *   <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap" rel="stylesheet" />
 *
 * Usage (App.tsx): render from the auth flow; completion only advances to sign-in.
 */
import { useEffect, useRef, useState } from "react";
import type { PointerEvent } from "react";
import welcome1 from "../assets/onboarding/welcome-1-custom.svg";
import welcome2 from "../assets/onboarding/welcome-2-custom.svg";
import welcome3 from "../assets/onboarding/welcome-3-custom.svg";
import { loadOnboardingConfig, type OnboardingConfig } from "../lib/onboardingConfig";

type Theme = "dark" | "light";
type Slide = {
  image: string;
  alt: string;
  theme: Theme;
  title: string;
  accent: string;
  text: string;
  cta: string;
};

const SLIDES: Slide[] = [
  {
    image: welcome1,
    alt: "Rider relaxing in a red beanbag checking Rofik Godi app on phone",
    theme: "dark",
    title: "Welcome",
    accent: "Back!",
    text: "Sign in to continue to Rofik Godi Centre.",
    cta: "Get Started",
  },
  {
    image: welcome2,
    alt: "Rider setting up an account on laptop with bright ideas and checklist icons",
    theme: "light",
    title: "Create Your",
    accent: "Account",
    text: "Sign up to explore amazing features and offers.",
    cta: "Next",
  },
  {
    image: welcome3,
    alt: "Smiling rider giving thumbs up with phone and verified checkmark",
    theme: "light",
    title: "You’re",
    accent: "All Set!",
    text: "Let’s continue and enjoy your personalised experience.",
    cta: "Start Now",
  },
];

const THEME = {
  dark: { h: "text-[#1C1C1E]", accent: "text-[#007AFF]", p: "text-[#6E6E73]", on: "bg-[#007AFF]", off: "bg-[#C7C7CC]", bg: "bg-[#F2F2F7]" },
  light: { h: "text-[#1C1C1E]", accent: "text-[#007AFF]", p: "text-[#6E6E73]", on: "bg-[#007AFF]", off: "bg-[#C7C7CC]", bg: "bg-[#F2F2F7]" },
} as const;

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

export default function RofikOnboarding({ onFinish }: Props) {
  const [i, setI] = useState(0);
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const drag = useRef({ on: false, x0: 0, dx: 0 });
  const [config, setConfig] = useState<OnboardingConfig | null>(null);
  const [readyRemoteImages, setReadyRemoteImages] = useState<Record<string, true>>({});
  const last = SLIDES.length - 1;

  // Admin-managed welcome flow: slide images and texts can be replaced from the
  // admin panel. Fails open to the bundled defaults so sign-up never gets stuck.
  useEffect(() => {
    let active = true;
    loadOnboardingConfig().then((value) => {
      if (active) setConfig(value);
    });
    return () => {
      active = false;
    };
  }, []);

  // Admins can switch the welcome slides off entirely; the flow then goes
  // straight to sign-in / sign-up.
  const welcomeDisabled = config?.welcome?.enabled === false;
  useEffect(() => {
    if (welcomeDisabled) onFinish?.();
  }, [welcomeDisabled, onFinish]);

  useEffect(() => {
    [welcome1, welcome2, welcome3].forEach((src) => {
      const image = new Image();
      image.decoding = "sync";
      image.src = src;
    });
  }, []);

  useEffect(() => {
    let active = true;
    const remoteUrls = (config?.welcome?.slides ?? [])
      .map((slide) => slide?.image_url?.trim())
      .filter((url): url is string => Boolean(url));
    remoteUrls.forEach((url) => {
      const image = new Image();
      image.onload = () => {
        if (active) setReadyRemoteImages((current) => ({ ...current, [url]: true }));
      };
      image.src = url;
    });
    return () => {
      active = false;
    };
  }, [config?.welcome?.slides]);

  const slides = SLIDES.map((base, k) => {
    const override = config?.welcome?.slides[k];
    const remoteImage = override?.image_url?.trim();
    return {
      ...base,
      image: remoteImage && readyRemoteImages[remoteImage] ? remoteImage : base.image,
      title: override?.title || base.title,
      accent: override?.accent || base.accent,
      text: override?.text || base.text,
      cta: override?.cta || base.cta,
    };
  });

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

  if (welcomeDisabled) return null;

  return (
    <main
      aria-roledescription="carousel"
      aria-label="Welcome"
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      className="relative mx-auto h-[100dvh] w-full max-w-[440px] touch-pan-y select-none overflow-hidden bg-[#F2F2F7] sm:my-4 sm:h-[min(calc(100dvh_-_2rem),880px)] sm:rounded-[36px] sm:ring-1 sm:ring-black/[0.06] sm:shadow-2xl"
    >
      {/* Artwork fits the width at the top; its bottom fades cleanly into #F2F2F7 */}
      <div className={`absolute inset-0 flex ${ease}`} style={trackStyle}>
        {slides.map((s, k) => (
          <div key={k} className={`relative h-full w-full shrink-0 overflow-hidden ${THEME[s.theme].bg}`} aria-hidden={k !== i}>
            <img
              src={s.image}
              alt={s.alt}
              referrerPolicy="no-referrer"
              draggable={false}
              loading={k === i ? "eager" : "lazy"}
              decoding="async"
              fetchPriority={k === i ? "high" : "low"}
              className="pointer-events-none absolute left-0 top-0 h-auto w-full [-webkit-mask-image:linear-gradient(to_bottom,#000_72%,transparent)] [mask-image:linear-gradient(to_bottom,#000_72%,transparent)] [transform:translateY(clamp(-14%,calc((100dvh_-_760px)*.45),0px))]"
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[44%] bg-gradient-to-t from-[#F2F2F7] via-[#F2F2F7]/92 to-transparent" />
          </div>
        ))}
      </div>

      {/* Dots + title + text (slides with the art), then the buttons */}
      <div className="absolute inset-x-0 bottom-0 flex flex-col">
        <div className="overflow-hidden" aria-live="polite">
          <div className={`flex ${ease}`} style={trackStyle}>
            {slides.map((s, k) => {
              const t = THEME[s.theme];
              return (
                <div key={k} inert={k !== i} className="flex w-full shrink-0 flex-col justify-end px-7 text-center">
                  <div className="mb-3.5 flex justify-center gap-2" role="tablist" aria-label="Steps">
                    {slides.map((d, n) => (
                      <button
                        key={n}
                        type="button"
                        role="tab"
                        aria-selected={n === i}
                        aria-label={`Step ${n + 1}`}
                        onClick={() => go(n)}
                        className={`relative h-2 rounded-full transition-all duration-300 before:absolute before:-inset-x-1 before:-inset-y-2.5 before:content-[''] ${
                          n === i ? `w-6 ${t.on}` : `w-2 ${t.off}`
                        }`}
                      />
                    ))}
                  </div>
                  <h1 className={`mx-auto mb-2 min-h-[2.2em] max-w-[14ch] line-clamp-2 break-words text-[clamp(28px,8.5vw,38px)] font-extrabold leading-[1.1] tracking-tight [overflow-wrap:anywhere] [text-wrap:balance] ${t.h}`}>
                    {s.title}
                    {" "}
                    <span className={t.accent}>{s.accent}</span>
                  </h1>
                  <p className={`mx-auto min-h-[3em] max-w-[32ch] break-words text-[15px] font-medium leading-normal [overflow-wrap:anywhere] ${t.p}`}>{s.text}</p>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[22px]">
          <button
            type="button"
            onClick={() => onFinish?.()}
            tabIndex={i === 0 ? -1 : 0}
            aria-hidden={i === 0}
            className={`overflow-hidden text-base font-medium text-[#007AFF] transition-all duration-300 hover:opacity-75 ${
              i === 0 ? "pointer-events-none max-w-0 px-0 opacity-0" : "max-w-[90px] px-2.5 py-3.5"
            }`}
          >
            Skip
          </button>
          <button
            type="button"
            onClick={next}
            className={`banner-cta-shine group/cta relative h-[54px] rounded-full bg-[#007AFF] text-[17px] font-semibold text-white shadow-[0_10px_24px_-8px_rgba(0,122,255,0.6)] transition-all duration-[400ms] hover:bg-[#0066D6] active:scale-[0.97] ${
              i === 0 ? "w-full" : "w-3/5"
            }`}
          >
            {SLIDES[i].cta}
            <Arrow className="absolute right-[22px] top-[17px] h-5 w-5 transition-transform duration-200 group-hover/cta:translate-x-0.5" />
          </button>
        </div>
      </div>
    </main>
  );
}
