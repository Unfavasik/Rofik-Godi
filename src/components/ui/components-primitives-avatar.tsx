"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { motion } from "motion/react";

export type AvatarColor =
  | "blue"
  | "orange"
  | "red"
  | "green"
  | "purple"
  | "yellow"
  | "cyan"
  | "pink"
  | "indigo"
  | "lime"
  | "turquoise"
  | "violet";
export type AvatarSize = "sm" | "md" | "lg";
export type AvatarShape = "circle" | "square" | "squircle";

export interface AvatarProps {
  blinking?: boolean;
  color?: AvatarColor;
  size?: AvatarSize;
  shape?: AvatarShape;
  className?: string;
  /**
   * Optional user identifier (id, email, name) so each user gets a unique,
   * non-repeating procedural gaze & blink movement signature.
   */
  seed?: string;
}

const BLINK_KEYFRAMES = `
@keyframes av-blink {
  0%, 92%, 100% { transform: scaleY(1); }
  96%            { transform: scaleY(0.08); }
}
`;

const PRESETS: Record<
  AvatarColor,
  {
    gradient: string;
    boxShadow: string;
    iris: string;
    shine: string;
  }
> = {
  blue: {
    gradient:
      "radial-gradient(circle at 50% 45%, #0d4d9a 0%, #3d7dd8 40%, #6fb3ff 68%, #e0eeff 100%)",
    boxShadow:
      "0 0 4px 0px rgba(20,102,216,.35), 0 0 16px 6px rgba(20,102,216,.18), inset 0 0 0 1px rgba(255,255,255,.05)",
    iris: "linear-gradient(135deg, #ffffff 0%, #d4ecff 100%)",
    shine:
      "radial-gradient(ellipse at 30% 24%, rgba(255,255,255,.75) 0%, rgba(255,255,255,.1) 50%, transparent 70%)",
  },
  orange: {
    gradient:
      "radial-gradient(circle at 50% 45%, #a63e10 0%, #e27a2a 40%, #ffb46a 68%, #ffe8cc 100%)",
    boxShadow:
      "0 0 4px 0px rgba(232,100,0,.35), 0 0 16px 6px rgba(232,100,0,.18), inset 0 0 0 1px rgba(255,255,255,.05)",
    iris: "linear-gradient(135deg, #ffffff 0%, #ffd9b8 100%)",
    shine:
      "radial-gradient(ellipse at 30% 24%, rgba(255,255,255,.75) 0%, rgba(255,255,255,.1) 50%, transparent 70%)",
  },
  red: {
    gradient:
      "radial-gradient(circle at 50% 45%, #a60033 0%, #e74668 40%, #ff8aaa 68%, #ffd6e8 100%)",
    boxShadow:
      "0 0 4px 0px rgba(223,24,92,.35), 0 0 16px 6px rgba(223,24,92,.18), inset 0 0 0 1px rgba(255,255,255,.05)",
    iris: "linear-gradient(135deg, #ffffff 0%, #ffcde4 100%)",
    shine:
      "radial-gradient(ellipse at 30% 24%, rgba(255,255,255,.75) 0%, rgba(255,255,255,.1) 50%, transparent 70%)",
  },
  green: {
    gradient:
      "radial-gradient(circle at 50% 45%, #0d6632 0%, #2a9d5f 40%, #6dd187 68%, #d1fadd 100%)",
    boxShadow:
      "0 0 4px 0px rgba(12,168,82,.35), 0 0 16px 6px rgba(12,168,82,.18), inset 0 0 0 1px rgba(255,255,255,.05)",
    iris: "linear-gradient(135deg, #ffffff 0%, #c5f5d8 100%)",
    shine:
      "radial-gradient(ellipse at 30% 24%, rgba(255,255,255,.75) 0%, rgba(255,255,255,.1) 50%, transparent 70%)",
  },
  purple: {
    gradient:
      "radial-gradient(circle at 50% 45%, #5b1ea6 0%, #9b59d0 40%, #c994ff 68%, #f0e4ff 100%)",
    boxShadow:
      "0 0 4px 0px rgba(128,48,216,.35), 0 0 16px 6px rgba(128,48,216,.18), inset 0 0 0 1px rgba(255,255,255,.05)",
    iris: "linear-gradient(135deg, #ffffff 0%, #e5d1ff 100%)",
    shine:
      "radial-gradient(ellipse at 30% 24%, rgba(255,255,255,.75) 0%, rgba(255,255,255,.1) 50%, transparent 70%)",
  },
  yellow: {
    gradient:
      "radial-gradient(circle at 50% 45%, #8a5e00 0%, #d4961a 40%, #ffd25c 68%, #fff6d1 100%)",
    boxShadow:
      "0 0 4px 0px rgba(212,140,0,.35), 0 0 16px 6px rgba(212,140,0,.18), inset 0 0 0 1px rgba(255,255,255,.05)",
    iris: "linear-gradient(135deg, #ffffff 0%, #ffedb8 100%)",
    shine:
      "radial-gradient(ellipse at 30% 24%, rgba(255,255,255,.75) 0%, rgba(255,255,255,.1) 50%, transparent 70%)",
  },
  cyan: {
    gradient:
      "radial-gradient(circle at 50% 45%, #006680 0%, #1ea2be 40%, #6ce0f5 68%, #d6faff 100%)",
    boxShadow:
      "0 0 4px 0px rgba(0,168,200,.35), 0 0 16px 6px rgba(0,168,200,.18), inset 0 0 0 1px rgba(255,255,255,.05)",
    iris: "linear-gradient(135deg, #ffffff 0%, #c4f6ff 100%)",
    shine:
      "radial-gradient(ellipse at 30% 24%, rgba(255,255,255,.75) 0%, rgba(255,255,255,.1) 50%, transparent 70%)",
  },
  pink: {
    gradient:
      "radial-gradient(circle at 50% 45%, #9a1060 0%, #e04d9e 40%, #ff8ecc 68%, #ffe0f3 100%)",
    boxShadow:
      "0 0 4px 0px rgba(216,32,140,.35), 0 0 16px 6px rgba(216,32,140,.18), inset 0 0 0 1px rgba(255,255,255,.05)",
    iris: "linear-gradient(135deg, #ffffff 0%, #ffccea 100%)",
    shine:
      "radial-gradient(ellipse at 30% 24%, rgba(255,255,255,.75) 0%, rgba(255,255,255,.1) 50%, transparent 70%)",
  },
  indigo: {
    gradient:
      "radial-gradient(circle at 50% 45%, #1d218a 0%, #4854d6 40%, #8694ff 68%, #e0e3ff 100%)",
    boxShadow:
      "0 0 4px 0px rgba(64,76,216,.35), 0 0 16px 6px rgba(64,76,216,.18), inset 0 0 0 1px rgba(255,255,255,.05)",
    iris: "linear-gradient(135deg, #ffffff 0%, #d4d9ff 100%)",
    shine:
      "radial-gradient(ellipse at 30% 24%, rgba(255,255,255,.75) 0%, rgba(255,255,255,.1) 50%, transparent 70%)",
  },
  lime: {
    gradient:
      "radial-gradient(circle at 50% 45%, #3b6600 0%, #6ba814 40%, #a5e64d 68%, #ebffd1 100%)",
    boxShadow:
      "0 0 4px 0px rgba(100,168,0,.35), 0 0 16px 6px rgba(100,168,0,.18), inset 0 0 0 1px rgba(255,255,255,.05)",
    iris: "linear-gradient(135deg, #ffffff 0%, #dfffb8 100%)",
    shine:
      "radial-gradient(ellipse at 30% 24%, rgba(255,255,255,.75) 0%, rgba(255,255,255,.1) 50%, transparent 70%)",
  },
  turquoise: {
    gradient:
      "radial-gradient(circle at 50% 45%, #006658 0%, #16a692 40%, #5ce6d0 68%, #d1fff8 100%)",
    boxShadow:
      "0 0 4px 0px rgba(0,168,144,.35), 0 0 16px 6px rgba(0,168,144,.18), inset 0 0 0 1px rgba(255,255,255,.05)",
    iris: "linear-gradient(135deg, #ffffff 0%, #c2fff5 100%)",
    shine:
      "radial-gradient(ellipse at 30% 24%, rgba(255,255,255,.75) 0%, rgba(255,255,255,.1) 50%, transparent 70%)",
  },
  violet: {
    gradient:
      "radial-gradient(circle at 50% 45%, #3d0e8a 0%, #7339d6 40%, #ae80ff 68%, #eae0ff 100%)",
    boxShadow:
      "0 0 4px 0px rgba(104,36,216,.35), 0 0 16px 6px rgba(104,36,216,.18), inset 0 0 0 1px rgba(255,255,255,.05)",
    iris: "linear-gradient(135deg, #ffffff 0%, #dfd1ff 100%)",
    shine:
      "radial-gradient(ellipse at 30% 24%, rgba(255,255,255,.75) 0%, rgba(255,255,255,.1) 50%, transparent 70%)",
  },
};

const SIZE: Record<
  AvatarSize,
  {
    root: string;
    px: number;
    eyeW: string;
    eyeH: string;
    gap: string;
    maxX: number;
    maxY: number;
  }
> = {
  sm: {
    root: "size-8",
    px: 32,
    eyeW: "w-[4px]",
    eyeH: "h-[11px]",
    gap: "gap-[5px]",
    maxX: 5.5,
    maxY: 4,
  },
  md: {
    root: "size-12",
    px: 48,
    eyeW: "w-[6px]",
    eyeH: "h-[17px]",
    gap: "gap-[7px]",
    maxX: 8.5,
    maxY: 6.5,
  },
  lg: {
    root: "size-16",
    px: 64,
    eyeW: "w-[8px]",
    eyeH: "h-[23px]",
    gap: "gap-[9px]",
    maxX: 11.5,
    maxY: 8.5,
  },
};

const SHAPE_RADIUS: Record<AvatarShape, string> = {
  circle: "999px",
  square: "0px",
  squircle: "30%",
};

export interface AvatarUserPersonality {
  seedHash: number;
  baseAngleRad: number;
  minIntervalMs: number;
  maxIntervalMs: number;
  springStiffness: number;
  springDamping: number;
  curiosityBias: number;
}

export interface AvatarGazeStep {
  /** Normalized horizontal gaze in [-1, 1] */
  nx: number;
  /** Normalized vertical gaze in [-1, 1] */
  ny: number;
  /** Eye vertical openness scale (1 = normal, >1 = wide curious, <1 = gentle squint) */
  eyeScaleY: number;
  /** Subtle head-tilt rotation in degrees */
  tiltDeg: number;
  /** Milliseconds until the next gaze shift */
  dwellMs: number;
  /** Whether a quick natural blink occurs during/after this saccade */
  blinkOnShift: boolean;
  /** Whether the blink is a quick double-blink */
  doubleBlink: boolean;
}

/**
 * Deterministic 32-bit FNV-1a / Murberry avalanche hash for user seed strings.
 */
export function hashAvatarSeed(seed: string): number {
  const normalized = (seed || "rofik-rider-default").trim();
  let h = 2166136261 >>> 0;
  for (let i = 0; i < normalized.length; i++) {
    h ^= normalized.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

function mulberry32(state: number): number {
  let t = (state + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/**
 * Derives a unique per-user movement personality from their seed (user ID, email, or name).
 */
export function getUserAvatarPersonality(seed = "default-rider"): AvatarUserPersonality {
  const seedHash = hashAvatarSeed(seed);
  const r1 = mulberry32(seedHash);
  const r2 = mulberry32(seedHash ^ 0x9e3779b9);
  const r3 = mulberry32(seedHash ^ 0x7f4a7c15);

  return {
    seedHash,
    baseAngleRad: r1 * Math.PI * 2,
    minIntervalMs: Math.round(1150 + r2 * 450), // 1150ms – 1600ms
    maxIntervalMs: Math.round(2350 + r3 * 950), // 2350ms – 3300ms
    springStiffness: Math.round(180 + r2 * 90),
    springDamping: Math.round(17 + r3 * 7),
    curiosityBias: 0.55 + r1 * 0.35,
  };
}

const GOLDEN_ANGLE = 2.399963229728653; // ~137.50776° in radians (never repeats periodic angles)

/**
 * Generates a non-repeating 360° gaze target for a given user personality and step counter.
 * Uses golden-angle quasi-random progression blended with per-step Mulberry32 entropy so the
 * avatar looks left, right, up, down, diagonally, and center without ever repeating a loop.
 */
export function getAvatarGazeStep(
  personality: AvatarUserPersonality,
  step: number,
  entropy = 0,
): AvatarGazeStep {
  const combinedState =
    (personality.seedHash ^
      Math.imul(step + 1, 0x9e3779b1) ^
      Math.imul(Math.floor(entropy * 1000003), 0x85ebca6b)) >>>
    0;

  const u1 = mulberry32(combinedState);
  const u2 = mulberry32(combinedState ^ 0x27d4eb2d);
  const u3 = mulberry32(combinedState ^ 0x165667b1);
  const u4 = mulberry32(combinedState ^ 0xd3a2646c);

  // Every ~5-7 steps (randomized), glance back near center with a subtle micro-offset
  const returnToCenter = step > 0 && u1 < 0.2;

  // Golden-angle progression ensures full 360° coverage across all 4 quadrants
  const jitterAngle = (u2 - 0.5) * 1.15;
  const angle =
    personality.baseAngleRad + step * GOLDEN_ANGLE + jitterAngle;

  // Radius varies organically between medium glances and full curious corner glances
  const radius = returnToCenter
    ? 0.08 + u3 * 0.14
    : Math.min(1, 0.48 + u3 * 0.52 * personality.curiosityBias + (u2 > 0.7 ? 0.18 : 0));

  const nx = Number((Math.cos(angle) * radius).toFixed(3));
  const ny = Number((Math.sin(angle) * radius).toFixed(3));

  // Subtle expressive eye height variation (curious widen vs focused squint)
  const eyeScaleY = returnToCenter
    ? 1
    : u4 > 0.82
      ? 1.07
      : u4 < 0.16
        ? 0.91
        : 1;

  // Subtle tilt toward horizontal gaze direction
  const tiltDeg = Number((nx * 3.5).toFixed(2));

  const dwellMs = Math.round(
    personality.minIntervalMs +
      u3 * (personality.maxIntervalMs - personality.minIntervalMs),
  );

  const blinkOnShift = u4 > 0.52;
  const doubleBlink = blinkOnShift && u2 > 0.86;

  return {
    nx,
    ny,
    eyeScaleY,
    tiltDeg,
    dwellMs,
    blinkOnShift,
    doubleBlink,
  };
}

interface EyeProps {
  iris: string;
  eyeW: string;
  eyeH: string;
  isBlinkingNow: boolean;
  eyeScaleY: number;
  leadScale: number;
}

function Eye({ iris, eyeW, eyeH, isBlinkingNow, eyeScaleY, leadScale }: EyeProps) {
  return (
    <motion.div
      variants={{
        rest: { scaleY: 1 },
        hover: {
          scaleY: [1, 0.08, 1],
          transition: { duration: 0.24, times: [0, 0.42, 1], ease: "easeInOut" },
        },
      }}
      animate={{
        scaleY: isBlinkingNow ? 0.08 : eyeScaleY,
        scaleX: isBlinkingNow ? 1.08 : leadScale,
      }}
      transition={{
        scaleY: { duration: isBlinkingNow ? 0.075 : 0.18, ease: "easeInOut" },
        scaleX: { duration: 0.22, ease: "easeOut" },
      }}
      style={{ background: iris }}
      className={[
        eyeW,
        eyeH,
        "rounded-full shadow-[0_1px_4px_rgba(0,0,0,0.2)] [transform-origin:center]",
      ].join(" ")}
    />
  );
}

export function Avatar({
  blinking = false,
  color = "blue",
  size = "md",
  shape = "circle",
  className = "",
  seed,
}: AvatarProps) {
  const id = useId();
  const s = SIZE[size];
  const p = PRESETS[color];
  const radius = SHAPE_RADIUS[shape];

  // Combine explicit user seed with unique component instance ID if no seed is supplied
  const effectiveSeed = useMemo(
    () => (seed && seed.trim().length > 0 ? seed.trim() : `avatar-${id}`),
    [seed, id],
  );

  const personality = useMemo(
    () => getUserAvatarPersonality(effectiveSeed),
    [effectiveSeed],
  );

  // Initial gaze step is deterministic per user seed so SSR & hydration match cleanly
  const [gaze, setGaze] = useState<AvatarGazeStep>(() =>
    getAvatarGazeStep(personality, 0, 0),
  );
  const [isBlinkingNow, setIsBlinkingNow] = useState(false);

  useEffect(() => {
    setGaze(getAvatarGazeStep(personality, 0, 0));
  }, [personality]);

  useEffect(() => {
    let stepCount = 1;
    let gazeTimer: ReturnType<typeof setTimeout> | null = null;
    let blinkTimeout1: ReturnType<typeof setTimeout> | null = null;
    let blinkTimeout2: ReturnType<typeof setTimeout> | null = null;
    let blinkTimeout3: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    const triggerQuickBlink = (isDouble: boolean) => {
      if (!blinking || cancelled) return;
      setIsBlinkingNow(true);
      blinkTimeout1 = setTimeout(() => {
        if (cancelled) return;
        setIsBlinkingNow(false);
        if (isDouble) {
          blinkTimeout2 = setTimeout(() => {
            if (cancelled) return;
            setIsBlinkingNow(true);
            blinkTimeout3 = setTimeout(() => {
              if (!cancelled) setIsBlinkingNow(false);
            }, 80);
          }, 110);
        }
      }, 85);
    };

    const scheduleNextGaze = (delayMs: number) => {
      gazeTimer = setTimeout(() => {
        if (cancelled) return;
        const nextStep = getAvatarGazeStep(
          personality,
          stepCount,
          Math.random(),
        );
        stepCount += 1;
        setGaze(nextStep);
        if (nextStep.blinkOnShift) {
          triggerQuickBlink(nextStep.doubleBlink);
        }
        scheduleNextGaze(nextStep.dwellMs);
      }, delayMs);
    };

    const initialDwellMs = getAvatarGazeStep(personality, 0, 0).dwellMs;
    scheduleNextGaze(initialDwellMs);

    return () => {
      cancelled = true;
      if (gazeTimer) clearTimeout(gazeTimer);
      if (blinkTimeout1) clearTimeout(blinkTimeout1);
      if (blinkTimeout2) clearTimeout(blinkTimeout2);
      if (blinkTimeout3) clearTimeout(blinkTimeout3);
    };
  }, [personality, blinking]);

  const offsetX = Number((gaze.nx * s.maxX).toFixed(2));
  const offsetY = Number((gaze.ny * s.maxY).toFixed(2));

  // Subtle 3D perspective: the eye on the side of the gaze appears slightly fuller
  const leftEyeScale = Number((1 - gaze.nx * 0.06).toFixed(3));
  const rightEyeScale = Number((1 + gaze.nx * 0.06).toFixed(3));

  return (
    <>
      {blinking && <style>{BLINK_KEYFRAMES}</style>}
      <motion.div
        initial="rest"
        whileHover="hover"
        aria-label="Avatar"
        role="img"
        data-avatar-seed={effectiveSeed}
        style={{
          background: p.gradient,
          boxShadow: p.boxShadow,
          borderRadius: radius,
        }}
        className={[
          "relative inline-flex items-center justify-center overflow-hidden select-none",
          s.root,
          className,
        ].join(" ")}
      >
        {/* Top-left shine reflection with subtle counter-parallax */}
        <motion.div
          aria-hidden
          animate={{
            x: -offsetX * 0.22,
            y: -offsetY * 0.22,
          }}
          transition={{
            type: "spring",
            stiffness: personality.springStiffness,
            damping: personality.springDamping,
          }}
          style={{ background: p.shine, borderRadius: radius }}
          className="pointer-events-none absolute inset-0"
        />

        {/* Subtle grain overlay */}
        <svg
          aria-hidden
          className="pointer-events-none absolute inset-0 size-full opacity-[0.25] mix-blend-overlay"
        >
          <filter id={`noise-${id}`}>
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.9"
              numOctaves="3"
              stitchTiles="stitch"
            />
          </filter>
          <rect width="100%" height="100%" filter={`url(#noise-${id})`} />
        </svg>

        {/* Eyes with procedural 360° gaze movement */}
        <motion.div
          animate={{
            x: offsetX,
            y: offsetY,
            rotate: gaze.tiltDeg,
          }}
          transition={{
            type: "spring",
            stiffness: personality.springStiffness,
            damping: personality.springDamping,
            mass: 0.65,
          }}
          className={["relative flex items-center", s.gap].join(" ")}
        >
          <Eye
            iris={p.iris}
            eyeW={s.eyeW}
            eyeH={s.eyeH}
            isBlinkingNow={isBlinkingNow}
            eyeScaleY={gaze.eyeScaleY}
            leadScale={leftEyeScale}
          />
          <Eye
            iris={p.iris}
            eyeW={s.eyeW}
            eyeH={s.eyeH}
            isBlinkingNow={isBlinkingNow}
            eyeScaleY={gaze.eyeScaleY}
            leadScale={rightEyeScale}
          />
        </motion.div>
      </motion.div>
    </>
  );
}

export default Avatar;
