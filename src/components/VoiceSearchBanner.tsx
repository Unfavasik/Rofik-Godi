import React from 'react';
import { AlertCircle, Mic, X } from 'lucide-react';

interface VoiceSearchBannerProps {
  isListening: boolean;
  interimTranscript: string;
  error: string | null;
  onStop: () => void;
  onDismissError: () => void;
}

export const VoiceSearchBanner: React.FC<VoiceSearchBannerProps> = ({
  isListening,
  interimTranscript,
  error,
  onStop,
  onDismissError,
}) => {
  if (!isListening && !error) return null;

  if (isListening) {
    return (
      <div
        role="status"
        aria-live="polite"
        data-purpose="voice-listening-banner"
        className="mt-2 flex items-center justify-between gap-2.5 rounded-xl bg-white px-3 py-2 text-xs ring-1 ring-[#007AFF]/25 shadow-xs"
      >
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <span
            aria-hidden="true"
            className="voice-mic-pulse inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#007AFF] text-white shadow-xs"
          >
            <Mic className="h-[18px] w-[18px]" strokeWidth={2} />
          </span>
          <p className="min-w-0 flex-1 truncate font-semibold text-[#1C1C1E]">
            {interimTranscript ? (
              <span>&ldquo;{interimTranscript}&rdquo;</span>
            ) : (
              <span className="text-[#007AFF]">
                Listening… Speak a seat cover or bike model
              </span>
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={onStop}
          className="min-h-8 shrink-0 rounded-lg border border-[#007AFF]/25 bg-[#007AFF]/10 px-2.5 py-1 text-[11px] font-bold text-[#007AFF] hover:bg-[#007AFF]/15 transition-colors cursor-pointer"
        >
          Stop
        </button>
      </div>
    );
  }

  return (
    <div
      role="alert"
      data-purpose="voice-error-banner"
      className="mt-2 flex items-center justify-between gap-2.5 rounded-xl bg-white px-3 py-2 text-xs ring-1 ring-[#FF9500]/30 shadow-xs"
    >
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#FF9500] text-white shadow-xs" aria-hidden="true">
          <AlertCircle className="h-[18px] w-[18px]" strokeWidth={2} />
        </span>
        <p className="min-w-0 flex-1 font-medium text-[#1C1C1E]">{error}</p>
      </div>

      <button
        type="button"
        onClick={onDismissError}
        aria-label="Dismiss voice search notice"
        title="Dismiss"
        className="flex min-h-8 min-w-8 shrink-0 items-center justify-center rounded-lg text-[#636366] hover:bg-[#F2F2F7] transition-colors cursor-pointer"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
};
