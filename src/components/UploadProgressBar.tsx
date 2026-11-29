import { CheckCircle2, LoaderCircle } from 'lucide-react';
import type { UploadProgressState } from '../lib/useUploadProgress';

interface UploadProgressBarProps {
  state: UploadProgressState;
  tone?: 'light' | 'dark';
  compact?: boolean;
  className?: string;
}

export function UploadProgressBar({
  state,
  tone = 'light',
  compact = false,
  className = '',
}: UploadProgressBarProps) {
  if (!state.active) return null;

  const pct = Math.max(0, Math.min(100, Math.round(state.progress)));
  const isDone = pct >= 100;
  const isDark = tone === 'dark';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`rounded-xl border ${
        compact ? 'px-2.5 py-2' : 'px-3 py-2.5'
      } ${
        isDark
          ? 'border-white/10 bg-[#1C1C1E]/95 text-white'
          : 'border-[#E5E5EA] bg-[#F2F2F7]/90 text-[#1C1C1E]'
      } ${className}`}
    >
      <div className="flex items-center justify-between gap-2 text-[11px] font-medium">
        <div className="flex min-w-0 items-center gap-1.5">
          {isDone ? (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#34C759]" />
          ) : (
            <LoaderCircle className="h-3.5 w-3.5 shrink-0 animate-spin text-[#007AFF]" />
          )}
          <span className="truncate">{state.stageLabel || 'Processing file…'}</span>
          {state.totalCount > 1 ? (
            <span
              className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                isDark ? 'bg-white/10 text-white/80' : 'bg-black/[0.06] text-[#636366]'
              }`}
            >
              {Math.min(state.completedCount + (isDone ? 0 : 1), state.totalCount)}/{state.totalCount}
            </span>
          ) : null}
          {state.fileName ? (
            <span
              className={`hidden truncate text-[10px] sm:inline ${
                isDark ? 'text-white/55' : 'text-[#6E6E73]'
              }`}
            >
              · {state.fileName}
            </span>
          ) : null}
        </div>
        <span
          className={`shrink-0 font-bold tabular-nums ${
            isDone
              ? 'text-[#34C759]'
              : isDark
                ? 'text-white/90'
                : 'text-[#1C1C1E]'
          }`}
        >
          {pct}%
        </span>
      </div>

      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-label={state.stageLabel || 'File upload progress'}
        className={`mt-1.5 h-1.5 w-full overflow-hidden rounded-full ${
          isDark ? 'bg-white/10' : 'bg-black/[0.08]'
        }`}
      >
        <div
          className={`h-full rounded-full transition-[width] duration-200 ease-out ${
            isDone
              ? 'bg-[#34C759]'
              : 'bg-gradient-to-r from-[#007AFF] via-[#5AC8FA] to-[#34C759] skeleton-shimmer'
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
