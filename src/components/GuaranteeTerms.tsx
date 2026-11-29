import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, CheckCircle2, ChevronDown, ShieldAlert, ShieldCheck, XCircle } from 'lucide-react';
import {
  fetchProductGuaranteeDateFromDb,
  getLocalProductGuaranteeDate,
  normalizeGuaranteeDate,
  PRODUCT_GUARANTEE_CHANGED_EVENT,
  resolveSpecificProductGuarantee,
} from '../lib/productGuarantee';

export interface GuaranteeTermsProps {
  productId?: string | null;
  productSlug?: string | null;
  guaranteeDate?: string | null;
  variant?: 'default' | 'compact';
  className?: string;
}

const COVERED_DEFECTS = [
  'Natural material cracking or splitting under regular riding use',
  'Seam or lockstitch tearing during normal everyday use',
  'Rexine or leatherette top-coat peeling and surface flaking',
];

const VOID_EXCLUSIONS = [
  'Cat or animal claw scratches, bites, and pet damage',
  'Blade (bilet), knife, key, or sharp-object cuts and slashes',
  'Fire, cigarette, exhaust heat, or burn damage',
  'Intentional, self-inflicted, or accidental external misuse',
];

export const GuaranteeTerms: React.FC<GuaranteeTermsProps> = ({
  productId,
  productSlug,
  guaranteeDate,
  variant = 'default',
  className = '',
}) => {
  const propDate = normalizeGuaranteeDate(guaranteeDate);
  const [fetchedDate, setFetchedDate] = useState<string | null | undefined>(() =>
    getLocalProductGuaranteeDate(productId, productSlug),
  );
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    setFetchedDate(getLocalProductGuaranteeDate(productId, productSlug));
    let active = true;
    void fetchProductGuaranteeDateFromDb({
      productId,
      productSlug,
      fallbackDate: propDate,
    }).then((dbDate) => {
      if (active) {
        setFetchedDate(dbDate);
      }
    });

    const handleGuaranteeUpdated = () => {
      setFetchedDate(getLocalProductGuaranteeDate(productId, productSlug));
    };

    if (typeof window !== 'undefined') {
      window.addEventListener(PRODUCT_GUARANTEE_CHANGED_EVENT, handleGuaranteeUpdated);
      window.addEventListener('storage', handleGuaranteeUpdated);
    }
    return () => {
      active = false;
      if (typeof window !== 'undefined') {
        window.removeEventListener(PRODUCT_GUARANTEE_CHANGED_EVENT, handleGuaranteeUpdated);
        window.removeEventListener('storage', handleGuaranteeUpdated);
      }
    };
  }, [productId, productSlug, propDate]);

  const effectiveDate = useMemo(() => {
    if (fetchedDate !== undefined) return fetchedDate;
    return propDate;
  }, [propDate, fetchedDate]);

  const guarantee = useMemo(
    () => resolveSpecificProductGuarantee(effectiveDate),
    [effectiveDate],
  );

  if (!guarantee) {
    return null;
  }

  if (variant === 'compact') {
    return (
      <section
        aria-label="Product replacement guarantee terms"
        data-testid="product-guarantee-terms"
        data-variant="compact"
        className={`overflow-hidden rounded-[22px] bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] px-4 py-3 ${className}`}
      >
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#34C759] text-white">
              <ShieldCheck className="h-[18px] w-[18px]" strokeWidth={2} />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                <h3 className="text-[13.5px] font-semibold tracking-tight text-[#1C1C1E]">
                  Official Product Guarantee
                </h3>
                <span aria-hidden="true" className="text-[#C7C7CC]">
                  ·
                </span>
                <span
                  className={`text-[11px] font-semibold ${
                    guarantee.isActive ? 'text-[#1B7A37]' : 'text-[#8E8E93]'
                  }`}
                >
                  {guarantee.isActive ? 'Active' : 'Expired'}
                </span>
              </div>
              <p className="mt-0.5 text-[12px] font-medium text-[#6E6E73] tabular-nums">
                Valid until{' '}
                <strong className="font-semibold text-[#1B7A37]">
                  {guarantee.validUntilLabel}
                </strong>
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="guarantee-terms-toggle"
            onClick={() => setExpanded((prev) => !prev)}
            aria-expanded={expanded}
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-xl bg-[#007AFF]/10 px-2.5 text-[11.5px] font-semibold text-[#007AFF] transition hover:bg-[#007AFF]/16 active:scale-95"
          >
            <span>{expanded ? 'Hide' : 'Terms'}</span>
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${expanded ? 'rotate-180' : ''}`}
            />
          </button>
        </div>

        <p className="mt-2 border-t border-[#E5E5EA] pt-2 text-[11.5px] leading-snug text-[#636366]">
          <strong className="font-semibold text-[#1B7A37]">Covered:</strong> Natural cracking, seam
          tearing &amp; rexine peeling under normal use ·{' '}
          <strong className="font-semibold text-[#FF3B30]">Void:</strong> Cat scratches, bilet/blade
          cuts, fire &amp; self-damage.
        </p>

        {expanded && (
          <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="rounded-2xl border border-[#34C759]/25 bg-white/85 p-3">
              <p className="flex items-center gap-1.5 text-[12px] font-semibold text-[#1B7A37]">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#34C759]" />
                <span>Covered (Normal Use)</span>
              </p>
              <ul className="mt-1.5 space-y-1 text-[11.5px] leading-snug text-[#636366]">
                {COVERED_DEFECTS.map((item) => (
                  <li key={item} className="flex items-start gap-1.5">
                    <span
                      aria-hidden="true"
                      className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#34C759]"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-[#FF3B30]/25 bg-white/85 p-3">
              <p className="flex items-center gap-1.5 text-[12px] font-semibold text-[#C92A2A]">
                <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-[#FF3B30]" />
                <span>Guarantee Void (Not Covered)</span>
              </p>
              <ul className="mt-1.5 space-y-1 text-[11.5px] leading-snug text-[#636366]">
                {VOID_EXCLUSIONS.map((item) => (
                  <li key={item} className="flex items-start gap-1.5">
                    <XCircle
                      aria-hidden="true"
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#FF3B30]"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </section>
    );
  }

  return (
    <section
      aria-label="Product replacement guarantee terms"
      data-testid="product-guarantee-terms"
      className={`overflow-hidden rounded-[24px] bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-4 sm:p-5 ${className}`}
    >
      {/* Header & Admin Guarantee Expiry Date */}
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="flex min-w-0 items-start gap-3">
          <span className="ios-icon-tile inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-[#34C759] text-white">
            <ShieldCheck className="h-[18px] w-[18px]" strokeWidth={2} />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-[0.04em] text-[#6E6E73]">
              Workshop Replacement Protection
            </p>
            <h3 className="mt-0.5 text-[16px] font-bold tracking-[-0.015em] text-[#1C1C1E]">
              Official Product Guarantee
            </h3>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#34C759]/12 px-2.5 py-1 text-[11.5px] font-semibold text-[#1B7A37] tabular-nums">
            <Calendar className="h-3 w-3 text-[#34C759]" />
            <span>Valid until {guarantee.validUntilLabel}</span>
          </span>
          <span
            className={`inline-flex items-center rounded-full px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-wide ${
              guarantee.isActive
                ? 'bg-[#34C759]/15 text-[#1B7A37]'
                : 'bg-[#F2F2F7] text-[#6E6E73]'
            }`}
          >
            {guarantee.isActive ? 'Active' : 'Expired'}
          </span>
        </div>
      </div>

      {/* Polished Guarantee Summary */}
      <p className="mt-2.5 text-[13px] leading-relaxed text-[#636366]">
        Protected by Rofik Godi Centre until{' '}
        <strong className="font-semibold text-[#1C1C1E]">{guarantee.validUntilLabel}</strong>. If
        this product develops natural material cracking, seam tearing, or rexine surface peeling
        during normal everyday use before the guarantee expiry date, we will replace it at our
        workshop.
      </p>

      {/* Covered vs. Excluded Breakdown */}
      <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div className="rounded-2xl border border-[#34C759]/25 bg-white/85 p-3">
          <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[#1B7A37]">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#34C759]" />
            <span>Covered for Replacement (Normal Use)</span>
          </div>
          <ul className="mt-1.5 space-y-1 text-[12px] leading-snug text-[#636366]">
            {COVERED_DEFECTS.map((item) => (
              <li key={item} className="flex items-start gap-1.5">
                <span
                  aria-hidden="true"
                  className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#34C759]"
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-2xl border border-[#FF3B30]/25 bg-white/85 p-3">
          <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[#C92A2A]">
            <ShieldAlert className="h-4 w-4 shrink-0 text-[#FF3B30]" />
            <span>Guarantee Void (Not Covered)</span>
          </div>
          <ul className="mt-1.5 space-y-1 text-[12px] leading-snug text-[#636366]">
            {VOID_EXCLUSIONS.map((item) => (
              <li key={item} className="flex items-start gap-1.5">
                <XCircle
                  aria-hidden="true"
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#FF3B30]"
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
};

export default GuaranteeTerms;

