import React from 'react';
import { useI18n } from '../lib/i18n';

export interface PwaInstallCardProps {
  visible: boolean;
  canInstall: boolean;
  isIOSSafari: boolean;
  isInstalling: boolean;
  installError: string | null;
  onInstall: () => void | Promise<void>;
  onDismiss: () => void;
}

export const PwaInstallCard: React.FC<PwaInstallCardProps> = ({
  visible,
  canInstall,
  isIOSSafari,
  isInstalling,
  installError,
  onInstall,
  onDismiss,
}) => {
  const { t } = useI18n();
  if (!visible) return null;
  return (
    <aside aria-label={t('pwa.installTitle')} className="flex items-start gap-3 rounded-2xl bg-white px-3.5 py-3 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
      <img
        src="/icon-192.png"
        alt=""
        aria-hidden="true"
        className="h-9 w-9 shrink-0 rounded-[9px] object-cover shadow-xs ring-1 ring-black/[0.05]"
      />
      <div className="min-w-0 flex-1">
        <h2 className="text-[13px] font-bold leading-tight text-[#1C1C1E]">{t('pwa.installTitle')}</h2>
        <p className="mt-1 text-[11px] leading-relaxed text-[#636366]">
          {canInstall
            ? t('pwa.installHint')
            : isIOSSafari
              ? t('pwa.iosHint')
              : t('pwa.genericHint')}
        </p>
        {installError && <p role="alert" className="mt-1 text-[11px] font-semibold text-[#FF3B30]">{installError}</p>}
        <div className="mt-2 flex flex-wrap gap-2">
          {canInstall && <button type="button" disabled={isInstalling} aria-busy={isInstalling} onClick={() => void onInstall()} className="banner-cta-shine min-h-11 rounded-xl bg-[#007AFF] px-3.5 text-[11px] font-bold text-white shadow-xs hover:bg-[#0066D6] active:scale-95 disabled:opacity-60">
            {isInstalling ? t('pwa.opening') : t('pwa.install')}
          </button>}
          <button type="button" onClick={onDismiss} aria-label={t('pwa.dismiss')} className="min-h-11 rounded-xl px-3 text-[11px] font-semibold text-[#636366] hover:bg-[#F2F2F7]">{t('pwa.notNow')}</button>
        </div>
      </div>
    </aside>
  );
};
