import React from 'react';
import { Download } from 'lucide-react';
import { useI18n } from '../lib/i18n';
import { openApkUpdateDownload } from '../lib/appUpdateState';
import type { AppRelease } from '../lib/supabaseAppRelease';

export interface WebApkUpdateCardProps {
  release: AppRelease;
  onDismiss: () => void;
}

/** Website banner promoting the latest Android APK release published from the admin panel. */
export const WebApkUpdateCard: React.FC<WebApkUpdateCardProps> = ({ release, onDismiss }) => {
  const { t } = useI18n();
  const hint = release.notes[0] || release.title;

  return (
    <aside
      aria-label={release.title}
      className="flex items-start gap-3 rounded-2xl bg-white px-3.5 py-3 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
    >
      <div
        aria-hidden="true"
        className="relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-[#007AFF] text-[13px] font-bold text-white shadow-xs"
      >
        RG
        <span className="absolute -right-1 -top-1 inline-flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#FF3B30] ring-2 ring-white">
          <span className="h-1.5 w-1.5 rounded-full bg-white" />
        </span>
      </div>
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
            onClick={() => openApkUpdateDownload(release.apkUrl)}
            className="banner-cta-shine inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#007AFF] px-3.5 text-[11px] font-bold text-white shadow-xs hover:bg-[#0066D6] active:scale-95"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            {t('webUpdate.cta')}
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
