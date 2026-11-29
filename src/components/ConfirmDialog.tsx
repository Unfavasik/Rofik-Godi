import React, { useEffect, useRef } from 'react';
import { AlertTriangle, LoaderCircle, X } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  children?: React.ReactNode;
  confirmDisabled?: boolean;
  confirmLoading?: boolean;
  cancelDisabled?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = true,
  children,
  confirmDisabled = false,
  confirmLoading = false,
  cancelDisabled = false,
  onConfirm,
  onCancel,
}) => {
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    cancelRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, onCancel]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center overflow-x-hidden bg-black/40 backdrop-blur-[2px] p-0 sm:items-center sm:p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onCancel(); }}>
      <div role="dialog" aria-modal="true" aria-labelledby="confirm-dialog-title" className="max-h-[92dvh] w-full max-w-full overflow-x-hidden overflow-y-auto rounded-t-[24px] bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] ring-1 ring-black/[0.06] shadow-2xl sm:max-w-md sm:rounded-2xl sm:p-6">
        <div className="flex items-start gap-3">
          <span className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] text-white shadow-xs ${danger ? 'bg-[#FF3B30]' : 'bg-[#007AFF]'}`}><AlertTriangle className="h-[18px] w-[18px]" strokeWidth={2} /></span>
          <div className="min-w-0 flex-1"><h2 id="confirm-dialog-title" className="text-base font-bold text-[#1C1C1E] break-words">{title}</h2><p className="mt-1 text-sm leading-relaxed text-[#636366] break-words">{message}</p></div>
          <button type="button" onClick={onCancel} disabled={cancelDisabled} aria-label="Close confirmation" className="grid min-h-11 min-w-11 shrink-0 place-items-center rounded-full p-1 text-[#8E8E93] hover:bg-[#F2F2F7] disabled:opacity-50"><X className="h-4 w-4" /></button>
        </div>
        {children}
        <div className="mt-6 flex flex-wrap justify-end gap-2"><button ref={cancelRef} type="button" onClick={onCancel} disabled={cancelDisabled} className="min-h-11 rounded-xl border border-[#E5E5EA] bg-[#F2F2F7] px-4 py-2.5 text-xs font-semibold text-[#1C1C1E] hover:bg-[#E5E5EA]/70 disabled:opacity-50">{cancelLabel}</button><button type="button" onClick={onConfirm} disabled={confirmDisabled || confirmLoading} className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-60 ${danger ? 'bg-[#FF3B30] hover:bg-[#E0352B]' : 'bg-[#007AFF] hover:bg-[#0066D6]'}`}>{confirmLoading && <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}{confirmLabel}</button></div>
      </div>
    </div>
  );
};
