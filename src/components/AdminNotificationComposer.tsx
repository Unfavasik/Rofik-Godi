import { useRef, useState } from 'react';
import { BellRing, ImagePlus, Link2, LoaderCircle, Send, X } from 'lucide-react';
import type { AdminCustomer } from '../lib/supabaseAdmin';
import { sendAdminNotification } from '../lib/supabaseAdmin';
import { uploadStorefrontBannerImage } from '../lib/supabaseBanners';
import { NotificationAudiencePicker, type NotificationAudience } from './NotificationAudiencePicker';
import { useUploadProgress } from '../lib/useUploadProgress';
import { UploadProgressBar } from './UploadProgressBar';
import { BannerLinkPicker, validateDestinationLinkUrl } from './BannerLinkPicker';

const kinds = [
  { value: 'announcement', label: 'Announcement' },
  { value: 'product', label: 'New product' },
  { value: 'offer', label: 'Offer' },
  { value: 'update', label: 'Store update' },
];

export function AdminNotificationComposer({
  customers,
  onSent,
  notify,
}: {
  customers: AdminCustomer[];
  onSent: (count: number) => void;
  notify: (message: string) => void;
}) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [kind, setKind] = useState('announcement');
  const [actionUrl, setActionUrl] = useState('/home');
  const [imageUrl, setImageUrl] = useState('');
  const [audience, setAudience] = useState<NotificationAudience>('SELECTED');
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const imageInput = useRef<HTMLInputElement>(null);
  const imageUploadProgress = useUploadProgress('notification image');

  const uploadImage = async (file?: File) => {
    if (!file) return;
    setError('');
    setUploading(true);
    imageUploadProgress.startUpload(file.name, { baseLabel: 'image' });
    try {
      const uploaded = await uploadStorefrontBannerImage(file);
      imageUploadProgress.finishUpload('Image uploaded');
      setImageUrl(uploaded.url);
      notify('Notification image uploaded');
    } catch (uploadError) {
      imageUploadProgress.resetUpload();
      setError(uploadError instanceof Error ? uploadError.message : 'Image upload failed.');
    } finally {
      setUploading(false);
      if (imageInput.current) imageInput.current.value = '';
    }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (!title.trim() || !body.trim()) {
      setError('Add both a notification title and message.');
      return;
    }
    if (audience === 'SELECTED' && !selectedUserIds.length) {
      setError('Select at least one customer, or choose All customers.');
      return;
    }
    const actionLinkError = validateDestinationLinkUrl(actionUrl);
    if (actionLinkError) {
      setError(actionLinkError);
      return;
    }
    if (imageUrl.trim() && !/^https?:\/\//i.test(imageUrl.trim())) {
      setError('Use a complete http(s) image URL.');
      return;
    }

    setSending(true);
    try {
      const result = await sendAdminNotification({
        title: title.trim(),
        body: body.trim(),
        kind,
        actionUrl: actionUrl.trim() || null,
        imageUrl: imageUrl.trim() || null,
        userIds: audience === 'ALL' ? null : selectedUserIds,
      });
      if (result.error) {
        setError(result.error.message);
        return;
      }
      onSent(result.count);
      setTitle('');
      setBody('');
      setKind('announcement');
      setActionUrl('/home');
      setImageUrl('');
      setAudience('SELECTED');
      setSelectedUserIds([]);
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : 'Could not send the notification.');
    } finally {
      setSending(false);
    }
  };

  const hasPreviewLink = Boolean(actionUrl.trim()) && validateDestinationLinkUrl(actionUrl) === null;

  return (
    <section className="mb-5 overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
      <div className="flex items-start gap-3 border-b border-[#E5E5EA] px-4 py-3.5 sm:px-5">
        <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#007AFF] text-white">
          <BellRing className="h-[18px] w-[18px] stroke-[2]" />
        </span>
        <div>
          <h3 className="text-[14px] font-bold text-[#1C1C1E] sm:text-[15px]">Send a customer notification</h3>
          <p className="mt-0.5 text-[11px] text-[#6E6E73]">Create a custom in-app update for all customers or selected accounts.</p>
        </div>
      </div>

      <form onSubmit={(event) => void submit(event)} className="grid grid-cols-1 gap-4 p-4 sm:p-5 xl:grid-cols-[minmax(0,1fr)_minmax(240px,.8fr)]">
        <div className="min-w-0 space-y-3">
          <label className="block min-w-0 text-[11px] font-semibold text-[#6E6E73]">
            Notification type
            <select value={kind} onChange={(event) => setKind(event.target.value)} className="mt-1 min-h-10 w-full rounded-[12px] bg-[#F2F2F7] px-3 py-1.5 text-base font-medium text-[#1C1C1E] ring-1 ring-black/[0.05] outline-none focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35 sm:text-xs">
              {kinds.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </label>
          <div>
            <p className="mb-1 text-[11px] font-semibold text-[#6E6E73]">
              Action link <span className="font-normal text-[#8E8E93]">(optional)</span>
            </p>
            <BannerLinkPicker
              value={actionUrl}
              onChange={setActionUrl}
              context="campaign"
              allowClear
            />
          </div>
          <label className="block text-[11px] font-semibold text-[#6E6E73]">
            Title
            <input required maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="A fresh arrival for your ride" className="mt-1 min-h-10 w-full rounded-[12px] bg-[#F2F2F7] px-3 py-1.5 text-base text-[#1C1C1E] ring-1 ring-black/[0.05] outline-none focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35 sm:text-xs" />
            <span className="mt-1 block text-right text-[10px] font-normal text-[#8E8E93]">{title.length}/120</span>
          </label>
          <label className="block text-[11px] font-semibold text-[#6E6E73]">
            Message
            <textarea required rows={3} maxLength={1000} value={body} onChange={(event) => setBody(event.target.value)} placeholder="Write the message customers will see in their notification inbox..." className="mt-1 w-full resize-y rounded-[12px] bg-[#F2F2F7] px-3 py-2 text-base leading-relaxed text-[#1C1C1E] ring-1 ring-black/[0.05] outline-none focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35 sm:text-xs" />
            <span className="mt-1 block text-right text-[10px] font-normal text-[#8E8E93]">{body.length}/1000</span>
          </label>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#6E6E73]">Notification image <span className="font-normal text-[#8E8E93]">(optional)</span></label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input type="url" value={imageUrl} onChange={(event) => setImageUrl(event.target.value)} placeholder="Paste an https:// image URL" className="min-h-10 min-w-0 flex-1 rounded-[12px] bg-[#F2F2F7] px-3 py-1.5 text-base text-[#1C1C1E] ring-1 ring-black/[0.05] outline-none focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35 sm:text-xs" />
              <input ref={imageInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(event) => void uploadImage(event.target.files?.[0])} />
              <button type="button" onClick={() => imageInput.current?.click()} disabled={uploading || sending} className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-[12px] bg-[#F2F2F7] px-3 py-1.5 text-xs font-semibold text-[#1C1C1E] transition hover:bg-[#E5E5EA] disabled:opacity-50 sm:text-[11px]">
                {uploading ? <LoaderCircle className="h-3.5 w-3.5 animate-spin text-[#007AFF]" /> : <ImagePlus className="h-3.5 w-3.5 text-[#007AFF]" />}
                {uploading ? 'Uploading…' : 'Upload image'}
              </button>
            </div>
            <p className="mt-1 text-[10px] text-[#8E8E93]">Upload JPG, PNG, WEBP or GIF (up to 10 MB); it is converted to WebP.</p>
            <UploadProgressBar state={imageUploadProgress.state} compact className="mt-2" />
          </div>
          <NotificationAudiencePicker
            customers={customers}
            audience={audience}
            selectedUserIds={selectedUserIds}
            onAudienceChange={setAudience}
            onSelectedUserIdsChange={setSelectedUserIds}
            disabled={sending}
          />
          {error && <p role="alert" className="rounded-xl border border-[#FF3B30]/25 bg-[#FF3B30]/10 px-3 py-2 text-[11px] font-semibold text-[#D70015]">{error}</p>}
          <div className="flex flex-col justify-between gap-2.5 border-t border-[#E5E5EA] pt-3 sm:flex-row sm:items-center">
            <p className="text-[10px] leading-relaxed text-[#8E8E93]">In-app only · Notifications expire after 7 days · No SMS or email is sent.</p>
            <button type="submit" disabled={sending || uploading || !title.trim() || !body.trim() || (audience === 'SELECTED' && !selectedUserIds.length)} className="group/cta inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-[12px] bg-[#007AFF] px-4 py-2 text-[12px] font-semibold text-white shadow-[0_4px_14px_-4px_rgba(0,122,255,0.45)] transition hover:bg-[#0066D6] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50">
              {sending ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5 transition-transform duration-200 group-hover/cta:translate-x-0.5" />}
              {sending ? 'Sending…' : 'Send notification'}
            </button>
          </div>
        </div>

        <aside className="min-w-0 rounded-2xl bg-[#F2F2F7] p-3.5 ring-1 ring-black/[0.05]">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[#6E6E73]">Live preview</p>
            <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-[#6E6E73] ring-1 ring-black/[0.05]">{audience === 'ALL' ? `All ${customers.length} accounts` : `${selectedUserIds.length} selected`}</span>
          </div>
          <article className="overflow-hidden rounded-xl bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            {imageUrl ? (
              <img src={imageUrl} alt="Notification preview" className="h-28 w-full object-cover" />
            ) : (
              <div className="grid h-20 place-items-center bg-[#F2F2F7]">
                <span className="ios-icon-tile inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-[#007AFF] text-white">
                  <BellRing className="h-[18px] w-[18px] stroke-[2]" />
                </span>
              </div>
            )}
            <div className="p-3">
              <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[#007AFF]">{kinds.find((item) => item.value === kind)?.label}</p>
              <h4 className="mt-1 break-words text-xs font-bold text-[#1C1C1E] sm:text-sm">{title || 'Your notification title'}</h4>
              <p className="mt-1 break-words whitespace-pre-wrap text-[11px] leading-relaxed text-[#6E6E73]">{body || 'Your custom message will appear here.'}</p>
              {hasPreviewLink && <div className="mt-2.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#007AFF]">View details <Link2 className="h-3 w-3" /></div>}
            </div>
          </article>
          {imageUrl && <button type="button" onClick={() => setImageUrl('')} className="mt-2.5 inline-flex min-h-8 items-center gap-1 px-2 text-[11px] font-semibold text-[#6E6E73] hover:text-[#FF3B30]"><X className="h-3.5 w-3.5" />Remove image</button>}
        </aside>
      </form>
    </section>
  );
}
