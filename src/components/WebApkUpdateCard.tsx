import React, { useEffect, useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import { useI18n } from '../lib/i18n';
import { sanitizeUrl } from '../lib/security';
import { buildApkFileName } from '../lib/appUpdateState';
import { getApkIconUrl, type AppRelease } from '../lib/supabaseAppRelease';

export interface WebApkUpdateCardProps {
  release: AppRelease;
  onDismiss: () => void;
}

/**
 * Website banner promoting the latest Android APK release published from the
 * admin panel. Tapping the card (or the button) downloads the APK straight
 * from Supabase Storage — no installed-app check, the file just downloads.
 */
export const WebApkUpdateCard: React.FC<WebApkUpdateCardProps> = ({ release, onDismiss }) => {
  const { t } = useI18n();
  const [downloading, setDownloading] = useState(false);
  // Show the launcher icon extracted from the published APK; fall back to the
  // website icon when the release predates icon extraction or the file 404s.
  const apkIconUrl = getApkIconUrl(release.versionName);
  const [iconFailed, setIconFailed] = useState(false);
  useEffect(() => { setIconFailed(false); }, [apkIconUrl]);
  const iconSrc = !iconFailed && apkIconUrl ? apkIconUrl : '/icon-192.png';
  const hint = release.notes[0] || release.title;

  const downloadApk = () => {
    const safeUrl = sanitizeUrl(release.apkUrl, { allowRelative: false });
    if (!safeUrl || downloading) return;
    setDownloading(true);
    // Programmatic anchor click: browsers cannot render .apk files, so this
    // starts a direct download from Supabase Storage even cross-origin.
    const anchor = document.createElement('a');
    anchor.href = safeUrl;
    anchor.download = buildApkFileName(release.versionName);
    anchor.rel = 'noopener';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    // Reset shortly after; the browser owns the download from here.
    window.setTimeout(() => setDownloading(false), 2500);
  };

  return (
    <aside
      aria-label={release.title}
      className="flex items-start gap-3 rounded-2xl bg-white px-3.5 py-3 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
    >
      <button
        type="button"
        onClick={downloadApk}
        aria-hidden="true"
        tabIndex={-1}
        className="relative inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-[9px] shadow-xs ring-1 ring-black/[0.05]"
      >
        <img src={iconSrc} alt="" aria-hidden="true" onError={() => setIconFailed(true)} className="h-full w-full object-cover" />
        <span className="absolute -right-1 -top-1 inline-flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#FF3B30] ring-2 ring-white">
          <span className="h-1.5 w-1.5 rounded-full bg-white" />
        </span>
      </button>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <h2 className="text-[13px] font-bold leading-tight text-[#1C1C1E]">{release.title}</h2>
          <span className="shrink-0 rounded-full bg-[#007AFF]/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.04em] text-[#007AFF]">
            {t('webUpdate.badge')}
          </span>
        </div>
        <p className="mt-1 text-[11px] leading-relaxed text-[#636366]">
          {t('webUpdate.version', { version: release.versionName })} · {hint}
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={downloadApk}
            disabled={downloading}
            aria-busy={downloading}
            className="banner-cta-shine inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#007AFF] px-3.5 text-[11px] font-bold text-white shadow-xs hover:bg-[#0066D6] active:scale-95 disabled:opacity-60"
          >
            {downloading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {downloading ? t('webUpdate.downloading') : t('webUpdate.cta')}
          </button>
          <button
            type="button"
            onClick={onDismiss}
            aria-label={t('webUpdate.dismiss')}
            className="min-h-11 rounded-xl px-3 text-[11px] font-semibold text-[#636366] hover:bg-[#F2F2F7]"
          >
            {t('pwa.notNow')}
          </button>
        </div>
      </div>
    </aside>
  );
};
