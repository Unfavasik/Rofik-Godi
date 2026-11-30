import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import { Minus, Plus, RotateCcw, RotateCw } from 'lucide-react';
import { useI18n } from '../lib/i18n';

const VIEW = 288; // square viewport size in CSS px — keep in sync with the h-72 w-72 frame
const OUTPUT = 512; // exported square image size in px

interface AvatarCropModalProps {
  file: File;
  onCancel: () => void;
  onConfirm: (file: File) => void;
}

interface Offset {
  x: number;
  y: number;
}

export function AvatarCropModal({ file, onCancel, onConfirm }: AvatarCropModalProps) {
  const { t } = useI18n();
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [dims, setDims] = useState<{ w: number; h: number; cover: number } | null>(null);
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState<Offset>({ x: 0, y: 0 });
  const [failed, setFailed] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [interacting, setInteracting] = useState(false);
  const [rotatedOnce, setRotatedOnce] = useState(false);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const objectUrlRef = useRef<string | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const dragState = useRef<{ px: number; py: number; ox: number; oy: number } | null>(null);
  const pinchState = useRef<{
    dist: number;
    scale: number;
    cx: number;
    cy: number;
    ox: number;
    oy: number;
  } | null>(null);
  const wheelFadeRef = useRef<number | null>(null);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    objectUrlRef.current = url;
    setObjectUrl(url);
    setFailed(false);
    setRotatedOnce(false);
    const img = new Image();
    img.onload = () => {
      const cover = Math.max(VIEW / img.naturalWidth, VIEW / img.naturalHeight);
      setImage(img);
      setDims({ w: img.naturalWidth, h: img.naturalHeight, cover });
      setScale(cover);
      setOffset({ x: 0, y: 0 });
    };
    img.onerror = () => setFailed(true);
    img.src = url;
    return () => {
      img.onload = null;
      img.onerror = null;
      URL.revokeObjectURL(url);
    };
  }, [file]);

  useEffect(() => {
    return () => {
      if (wheelFadeRef.current) window.clearTimeout(wheelFadeRef.current);
    };
  }, []);

  const clampScale = useCallback(
    (value: number) => {
      if (!dims) return value;
      return Math.min(dims.cover * 5, Math.max(dims.cover, value));
    },
    [dims],
  );

  // Keep the image covering the circular frame: the offset may not push a gap into view.
  const clampOffset = useCallback(
    (s: number, o: Offset): Offset => {
      if (!dims) return o;
      const maxX = Math.max(0, (dims.w * s - VIEW) / 2);
      const maxY = Math.max(0, (dims.h * s - VIEW) / 2);
      return {
        x: Math.max(-maxX, Math.min(maxX, o.x)),
        y: Math.max(-maxY, Math.min(maxY, o.y)),
      };
    },
    [dims],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  const zoomAround = useCallback(
    (next: number, cx: number, cy: number) => {
      const k = next / scale;
      setScale(next);
      setOffset((o) =>
        clampOffset(next, { x: cx * (1 - k) + o.x * k, y: cy * (1 - k) + o.y * k }),
      );
    },
    [scale, clampOffset],
  );

  const zoomFromCenter = (factor: number) => {
    if (!dims) return;
    const next = clampScale(scale * factor);
    const k = next / scale;
    setScale(next);
    setOffset((o) => clampOffset(next, { x: o.x * k, y: o.y * k }));
  };

  const resetFraming = () => {
    if (!dims) return;
    setScale(dims.cover);
    setOffset({ x: 0, y: 0 });
  };

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic/inactive pointers (e.g. automation) cannot be captured; dragging still works while the pointer stays over the frame.
    }
    setInteracting(true);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.current.size === 1) {
      dragState.current = { px: event.clientX, py: event.clientY, ox: offset.x, oy: offset.y };
    } else if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinchState.current = {
        dist: Math.hypot(a.x - b.x, a.y - b.y),
        scale,
        cx: (a.x + b.x) / 2,
        cy: (a.y + b.y) / 2,
        ox: offset.x,
        oy: offset.y,
      };
      dragState.current = null;
    }
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.current.size === 1 && dragState.current) {
      const d = dragState.current;
      setOffset(
        clampOffset(scale, {
          x: d.ox + (event.clientX - d.px),
          y: d.oy + (event.clientY - d.py),
        }),
      );
    } else if (pointers.current.size === 2 && pinchState.current && viewportRef.current) {
      const [a, b] = [...pointers.current.values()];
      const p = pinchState.current;
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (p.dist === 0) return;
      const next = clampScale(p.scale * (dist / p.dist));
      const rect = viewportRef.current.getBoundingClientRect();
      zoomAround(next, p.cx - rect.left - VIEW / 2, p.cy - rect.top - VIEW / 2);
    }
  };

  const onPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(event.pointerId);
    if (pointers.current.size < 2) pinchState.current = null;
    if (pointers.current.size === 1) {
      const [p] = pointers.current.values();
      dragState.current = { px: p.x, py: p.y, ox: offset.x, oy: offset.y };
    } else if (pointers.current.size === 0) {
      dragState.current = null;
      setInteracting(false);
    }
  };

  const onWheel = (event: React.WheelEvent<HTMLDivElement>) => {
    if (!dims || !viewportRef.current) return;
    const next = clampScale(scale * Math.exp(-event.deltaY * 0.0015));
    if (next === scale) return;
    setInteracting(true);
    if (wheelFadeRef.current) window.clearTimeout(wheelFadeRef.current);
    wheelFadeRef.current = window.setTimeout(() => setInteracting(false), 320);
    const rect = viewportRef.current.getBoundingClientRect();
    zoomAround(next, event.clientX - rect.left - VIEW / 2, event.clientY - rect.top - VIEW / 2);
  };

  const onSliderChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!dims) return;
    const next = clampScale(Number(event.target.value));
    const k = next / scale;
    setScale(next);
    setOffset((o) => clampOffset(next, { x: o.x * k, y: o.y * k }));
  };

  const rotate = () => {
    if (!image || !dims) return;
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalHeight;
    canvas.height = image.naturalWidth;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate(Math.PI / 2);
    ctx.drawImage(image, -image.naturalWidth / 2, -image.naturalHeight / 2);
    canvas.toBlob((blob) => {
      if (!blob) {
        setFailed(true);
        return;
      }
      const url = URL.createObjectURL(blob);
      const rotated = new Image();
      rotated.onload = () => {
        const cover = Math.max(VIEW / rotated.naturalWidth, VIEW / rotated.naturalHeight);
        if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = url;
        setObjectUrl(url);
        setImage(rotated);
        setDims({ w: rotated.naturalWidth, h: rotated.naturalHeight, cover });
        setScale(cover);
        setOffset({ x: 0, y: 0 });
        setRotatedOnce(true);
      };
      rotated.onerror = () => {
        URL.revokeObjectURL(url);
        setFailed(true);
      };
      rotated.src = url;
    }, 'image/png');
  };

  const confirm = () => {
    if (!image || !dims || exporting) return;
    setExporting(true);
    const cropSize = VIEW / scale;
    const sx = dims.w / 2 - offset.x / scale - cropSize / 2;
    const sy = dims.h / 2 - offset.y / scale - cropSize / 2;
    const canvas = document.createElement('canvas');
    canvas.width = OUTPUT;
    canvas.height = OUTPUT;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setExporting(false);
      setFailed(true);
      return;
    }
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, sx, sy, cropSize, cropSize, 0, 0, OUTPUT, OUTPUT);
    canvas.toBlob(
      (blob) => {
        setExporting(false);
        if (!blob) {
          setFailed(true);
          return;
        }
        const extension = blob.type === 'image/webp' ? 'webp' : 'png';
        onConfirm(new File([blob], `avatar-${Date.now()}.${extension}`, { type: blob.type }));
      },
      'image/webp',
      0.92,
    );
  };

  const zoomFactor = dims ? scale / dims.cover : 1;
  const isModified = Boolean(
    dims &&
      (zoomFactor > 1.01 || Math.abs(offset.x) > 0.5 || Math.abs(offset.y) > 0.5 || rotatedOnce),
  );

  const modalContent = (
    <div
      className="fixed inset-0 z-[90] flex flex-col overflow-hidden bg-[#000000] text-white"
      role="dialog"
      aria-modal="true"
      aria-label={t('account.cropTitle')}
      data-testid="avatar-crop-modal"
    >
      {/* iOS Frosted Top Navigation Bar */}
      <header className="relative z-20 flex shrink-0 items-center justify-between gap-3 border-b border-white/[0.1] bg-[#1C1C1E]/88 px-3.5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 backdrop-blur-2xl sm:px-5">
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-full px-3 text-[15px] font-medium text-white/90 transition-colors hover:bg-white/10 active:scale-95 cursor-pointer"
        >
          {t('account.cropCancel')}
        </button>

        <h2 className="min-w-0 truncate text-center text-[16px] font-semibold tracking-[-0.015em] text-white">
          {t('account.cropTitle')}
        </h2>

        <button
          type="button"
          onClick={confirm}
          disabled={!dims || exporting}
          className="inline-flex min-h-9 shrink-0 items-center justify-center rounded-full bg-[#007AFF] px-4 text-[14px] font-semibold text-white shadow-[0_2px_10px_rgba(0,122,255,0.45)] transition-colors hover:bg-[#0A84FF] active:scale-95 disabled:opacity-40 cursor-pointer"
        >
          {t('account.cropSave')}
        </button>
      </header>

      {failed ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 px-8 text-center">
          <p className="text-[14px] font-medium text-white/80">{t('account.cropFailed')}</p>
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex min-h-10 items-center justify-center rounded-full bg-white/12 px-5 text-[14px] font-semibold text-white transition hover:bg-white/20"
          >
            {t('account.cropCancel')}
          </button>
        </div>
      ) : (
        <>
          {/* Interactive Framing Canvas (reveals dimmed surrounding photo outside the circle) */}
          <div
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onWheel={onWheel}
            className="relative flex flex-1 touch-none select-none flex-col items-center justify-center overflow-hidden bg-black px-4"
            style={{ cursor: interacting ? 'grabbing' : 'grab' }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              ref={viewportRef}
              className="relative h-72 w-72 shrink-0"
            >
              {objectUrl && (
                <img
                  src={objectUrl}
                  alt=""
                  draggable={false}
                  className="pointer-events-none absolute left-1/2 top-1/2 will-change-transform"
                  style={{
                    width: dims?.w,
                    height: dims?.h,
                    maxWidth: 'none',
                    transform: `translate(-50%, -50%) translate(${offset.x}px, ${offset.y}px) scale(${scale})`,
                  }}
                />
              )}

              {/* Circular Viewport Mask + Crisp Apple Photos Ring */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-full ring-1 ring-white/80"
                style={{ boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.66)' }}
              >
                {/* Rule-of-thirds guides visible while dragging or zooming */}
                <div
                  className={`absolute inset-0 overflow-hidden rounded-full transition-opacity duration-150 ${
                    interacting ? 'opacity-100' : 'opacity-0'
                  }`}
                >
                  <div className="absolute inset-x-0 top-1/3 h-px bg-white/25" />
                  <div className="absolute inset-x-0 top-2/3 h-px bg-white/25" />
                  <div className="absolute inset-y-0 left-1/3 w-px bg-white/25" />
                  <div className="absolute inset-y-0 left-2/3 w-px bg-white/25" />
                </div>
              </div>
            </motion.div>

            <p className="pointer-events-none relative z-10 mt-5 rounded-full bg-black/55 px-3.5 py-1 text-center text-[12px] font-medium text-white/80 backdrop-blur-md">
              {t('account.cropHint')}
            </p>
          </div>

          {/* Floating iOS Frosted Control Dock */}
          <div className="relative z-20 shrink-0 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-2">
            <div className="mx-auto w-[calc(100%-2rem)] max-w-[380px] rounded-[22px] bg-[#1C1C1E]/90 p-3.5 ring-1 ring-white/[0.12] backdrop-blur-2xl shadow-[0_18px_40px_rgba(0,0,0,0.55)]">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  aria-label="Zoom out"
                  disabled={!dims || zoomFactor <= 1.001}
                  onClick={() => zoomFromCenter(0.85)}
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/[0.08] text-white/90 transition hover:bg-white/[0.16] active:scale-95 disabled:opacity-35 cursor-pointer"
                >
                  <Minus className="h-4 w-4" aria-hidden="true" />
                </button>
                <input
                  type="range"
                  aria-label={t('account.cropZoom')}
                  min={dims?.cover ?? 1}
                  max={(dims?.cover ?? 1) * 5}
                  step="any"
                  value={scale}
                  disabled={!dims}
                  onChange={onSliderChange}
                  className="h-1.5 w-full cursor-pointer accent-[#007AFF]"
                />
                <button
                  type="button"
                  aria-label="Zoom in"
                  disabled={!dims || zoomFactor >= 4.99}
                  onClick={() => zoomFromCenter(1.18)}
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/[0.08] text-white/90 transition hover:bg-white/[0.16] active:scale-95 disabled:opacity-35 cursor-pointer"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </button>
                <span className="min-w-[38px] text-right text-[12px] font-semibold text-white/80 tabular-nums">
                  {zoomFactor.toFixed(1)}×
                </span>
              </div>

              <div className="mt-3 flex items-center gap-2 border-t border-white/[0.08] pt-2.5">
                <button
                  type="button"
                  aria-label={t('account.cropRotate')}
                  disabled={!dims || exporting}
                  onClick={rotate}
                  className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-white/[0.08] px-3 text-[13px] font-semibold text-white transition hover:bg-white/[0.15] active:scale-[0.98] disabled:opacity-40 cursor-pointer"
                >
                  <RotateCw className="h-4 w-4" aria-hidden="true" />
                  <span>Rotate</span>
                </button>
                <button
                  type="button"
                  disabled={!isModified || exporting}
                  onClick={resetFraming}
                  className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-white/[0.08] px-3 text-[13px] font-semibold text-white/90 transition hover:bg-white/[0.15] active:scale-[0.98] disabled:opacity-35 cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>Reset</span>
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
}
