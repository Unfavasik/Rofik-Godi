import React, { useEffect, useMemo, useState } from 'react';
import { Download, FileText, Image as ImageIcon, LoaderCircle, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { sanitizeUrl } from '../lib/security';

type AttachmentMeta = { path: string; name: string; size: number; mime_type: string };

type AdminSupportReplyPreviewProps = {
  details: Record<string, unknown>;
};

const attachmentList = (value: unknown): AttachmentMeta[] => {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is AttachmentMeta => {
    if (!item || typeof item !== 'object') return false;
    const entry = item as Record<string, unknown>;
    return typeof entry.path === 'string' && typeof entry.name === 'string' && typeof entry.mime_type === 'string';
  }).map((entry) => ({
    path: entry.path,
    name: entry.name,
    size: Number(entry.size || 0),
    mime_type: entry.mime_type,
  }));
};

export function AdminSupportReplyPreview({ details }: AdminSupportReplyPreviewProps) {
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<{ name: string; url: string } | null>(null);
  const attachments = useMemo(() => attachmentList(details.attachments), [details.attachments]);
  const images = attachments.filter((attachment) => attachment.mime_type.startsWith('image/'));
  const files = attachments.filter((attachment) => !attachment.mime_type.startsWith('image/'));
  const message = typeof details.message === 'string' ? details.message.trim() : '';

  useEffect(() => {
    let active = true;
    if (!supabase || !attachments.length) return () => { active = false; };
    void Promise.all(attachments.map(async (attachment) => {
      if (!attachment.path || attachment.path.includes('..') || attachment.path.includes('\\') || attachment.path.startsWith('/')) {
        return null;
      }
      const result = await supabase!.storage.from('support-attachments').createSignedUrl(attachment.path, 3600);
      const safeUrl = result.data?.signedUrl ? sanitizeUrl(result.data.signedUrl, { allowRelative: false }) : null;
      return safeUrl ? [attachment.path, safeUrl] as const : null;
    })).then((entries) => {
      if (!active) return;
      setSignedUrls(Object.fromEntries(entries.filter((entry): entry is readonly [string, string] => Boolean(entry))));
    });
    return () => { active = false; };
  }, [attachments]);

  if (!message && !attachments.length) return null;
  return <>
    <div className="mt-3 rounded-2xl bg-[#F2F2F7] p-3 ring-1 ring-black/[0.05]">
      {message && <p className="whitespace-pre-wrap break-words text-[13px] leading-5 text-[#1C1C1E]">{message}</p>}
      {images.length > 0 && <div className={`${message ? 'mt-2.5' : ''} grid grid-cols-2 gap-2 sm:grid-cols-3`}>
        {images.map((attachment) => {
          const url = signedUrls[attachment.path];
          return url ? <button key={attachment.path} type="button" onClick={() => setPreview({ name: attachment.name, url })} className="group overflow-hidden rounded-xl bg-white text-left ring-1 ring-black/[0.05]" aria-label={`Preview ${attachment.name}`}>
            <img src={url} alt={attachment.name} className="h-28 w-full object-cover transition group-hover:scale-105" loading="lazy" />
            <span className="flex items-center gap-2 px-2 py-1.5 text-[11px] font-semibold text-[#1C1C1E]">
              <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#007AFF] text-white">
                <ImageIcon className="h-[18px] w-[18px] stroke-[2]" />
              </span>
              <span className="truncate">{attachment.name}</span>
            </span>
          </button> : <div key={attachment.path} role="status" className="skeleton-shimmer flex h-28 flex-col items-center justify-center gap-1.5 rounded-xl bg-black/[0.08] text-[11px] font-semibold text-[#6E6E73]"><LoaderCircle className="h-4 w-4 animate-spin text-[#007AFF]" aria-hidden="true" /><span>Loading image…</span></div>;
        })}
      </div>}
      {files.length > 0 && <div className="mt-2 space-y-1.5">{files.map((attachment) => <div key={attachment.path} className="flex items-center gap-2.5 rounded-xl bg-white px-2.5 py-2 text-[12px] font-semibold text-[#1C1C1E] ring-1 ring-black/[0.05]"><span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#5856D6] text-white"><FileText className="h-[18px] w-[18px] stroke-[2]" /></span><span className="min-w-0 flex-1 truncate">{attachment.name}</span></div>)}</div>}
      {!message && attachments.length > 0 && <p className="mt-2 text-[11px] font-medium text-[#6E6E73]">Attachment sent with this reply</p>}
    </div>
    {preview && <div role="dialog" aria-modal="true" aria-label={`Preview ${preview.name}`} className="fixed inset-0 z-[110] flex flex-col bg-black/90 p-3 text-white backdrop-blur-md sm:p-6" onClick={() => setPreview(null)}>
      <div className="flex items-center justify-between gap-3 pb-3" onClick={(event) => event.stopPropagation()}>
        <p className="min-w-0 truncate text-sm font-semibold">{preview.name}</p>
        <div className="flex shrink-0 items-center gap-2"><a href={preview.url} download={preview.name} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-1.5 rounded-[12px] bg-[#007AFF] px-3.5 text-xs font-semibold text-white"><Download className="h-4 w-4" />Download</a><button type="button" onClick={() => setPreview(null)} aria-label="Close image preview" className="grid h-10 w-10 place-items-center rounded-full bg-white/15 text-white"><X className="h-5 w-5" /></button></div>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center" onClick={(event) => event.stopPropagation()}><img src={preview.url} alt={preview.name} className="max-h-full max-w-full rounded-2xl object-contain" /></div>
    </div>}
  </>;
}
