import React, { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { LoaderCircle, QrCode } from 'lucide-react';
import type { CustomerOrderRecord } from '../types';
import { canShowPickupQr } from '../lib/orderPresentation';
import { issueMyStorePickupToken } from '../lib/supabaseOrders';
import { readSwrCache, writeSwrCache } from '../lib/swrCache';

interface PickupQrCardProps {
  order: CustomerOrderRecord;
  onRefresh?: () => Promise<void> | void;
}

export function PickupQrCard({ order, onRefresh }: PickupQrCardProps) {
  const qrCacheKey = `user:pickup-qr:${order.order_number}`;
  const [token, setToken] = useState<string | null>(() =>
    canShowPickupQr(order.status) ? readSwrCache<string>(qrCacheKey) ?? null : null,
  );
  const [loading, setLoading] = useState(() =>
    Boolean(canShowPickupQr(order.status) && readSwrCache(qrCacheKey) === undefined),
  );
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!canShowPickupQr(order.status)) {
      setToken(null);
      setLoading(false);
      setError('');
      return;
    }

    let active = true;
    const cached = retry === 0 ? readSwrCache<string>(qrCacheKey) : undefined;
    if (cached) {
      setToken(cached);
      setLoading(false);
    } else {
      setToken(null);
      setLoading(true);
    }
    setError('');
    void issueMyStorePickupToken(order.order_number)
      .then(({ data, error: tokenError }) => {
        if (!active) return;
        if (tokenError) {
          if (!cached) setError(tokenError.message || 'Pickup QR could not be loaded.');
        } else if (!data) {
          setError('This order is no longer waiting for pickup. Refresh your orders.');
          void onRefresh?.();
        } else {
          setToken(data);
          writeSwrCache(qrCacheKey, data);
        }
      })
      .catch((reason: unknown) => {
        if (active && !cached) setError(reason instanceof Error ? reason.message : 'Pickup QR could not be loaded.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [order.order_number, order.status, onRefresh, qrCacheKey, retry]);

  if (!canShowPickupQr(order.status)) return null;

  return (
    <section className="rounded-2xl border border-[#34C759]/30 bg-white p-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-3.5" aria-label="Pickup QR code">
      <div className="mb-2.5 flex items-center gap-2.5">
        <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#34C759] text-white">
          <QrCode className="h-[18px] w-[18px]" strokeWidth={2} />
        </span>
        <div>
          <p className="text-[12.5px] font-bold text-[#1C1C1E]">Pickup QR code</p>
          <p className="mt-0.5 text-[10.5px] text-[#6E6E73]">Show this code to the admin when your order is ready.</p>
        </div>
      </div>
      {loading ? (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-col items-center gap-2 rounded-xl bg-[#F2F2F7] p-3"
        >
          <div className="skeleton-shimmer grid h-[104px] w-[104px] place-items-center rounded-xl border border-[#E5E5EA] bg-white">
            <LoaderCircle className="h-5 w-5 animate-spin text-[#007AFF]" aria-hidden="true" />
          </div>
          <span className="text-[11px] font-semibold text-[#6E6E73]">Loading your secure QR…</span>
        </div>
      ) : token ? (
        <div className="flex flex-col items-center gap-2 rounded-xl bg-[#34C759]/[0.08] p-3">
          <div className="rounded-xl border border-[#E5E5EA] bg-white p-2.5 shadow-xs">
            <QRCodeSVG value={token} size={104} level="M" title={`Pickup QR for order ${order.order_number}`} />
          </div>
          <p className="text-center text-[10.5px] leading-snug text-[#6E6E73]">This one-time QR disappears after pickup or order completion.</p>
        </div>
      ) : (
        <div className="rounded-xl bg-[#FF9500]/12 p-2.5 text-center">
          <p className="text-[11px] leading-snug text-[#B25E00]">{error || 'Pickup QR is temporarily unavailable.'}</p>
          <button type="button" onClick={() => setRetry((value) => value + 1)} className="mt-1.5 rounded-lg bg-white px-3 py-1 text-[10.5px] font-semibold text-[#007AFF] ring-1 ring-black/[0.06] hover:bg-[#F2F2F7]">Try again</button>
        </div>
      )}
    </section>
  );
}
