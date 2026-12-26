import React, { useMemo } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import {
  ALLOC_CATEGORIES,
  AllocationCategoryKey,
  AllocationRatios,
  CATEGORY_ERROR_TEXT,
  TransactionRecord,
} from '../types/cashbook';
import { formatPct, formatRupiah, getCategoryMeta, getRowCategory } from '../lib/format';

interface AllocationSectionProps {
  rows: TransactionRecord[];
  allocation: AllocationRatios;
  selectedCategory: AllocationCategoryKey | null;
  previewKeluarAmount: number;
  categoryError: boolean;
  isRequiredPending: boolean;
  onSelectCategory: (key: AllocationCategoryKey) => void;
  onOpenSettings?: () => void;
  firstButtonRef?: React.RefObject<HTMLButtonElement | null>;
  excludeTxId?: string;
  compact?: boolean;
}

export function AllocationSection({
  rows,
  allocation,
  selectedCategory,
  previewKeluarAmount,
  categoryError,
  isRequiredPending,
  onSelectCategory,
  onOpenSettings,
  firstButtonRef,
  excludeTxId,
  compact = false,
}: AllocationSectionProps) {
  const computed = useMemo(() => {
    let totalMasuk = 0;
    let uncategorizedKeluar = 0;
    const spentMap: Record<AllocationCategoryKey, number> = {
      donates: 0,
      invests: 0,
      wants: 0,
      needs: 0,
    };

    for (const row of rows) {
      if (excludeTxId && row.id === excludeTxId) continue;
      if (row.masuk > 0) totalMasuk += row.masuk;
      if (row.keluar > 0) {
        const catKey = getRowCategory(row);
        if (catKey) {
          spentMap[catKey] += row.keluar;
        } else {
          uncategorizedKeluar += row.keluar;
        }
      }
    }

    const previewAmount = selectedCategory ? Math.max(0, previewKeluarAmount) : 0;
    let totalCategorized = 0;

    const items = ALLOC_CATEGORIES.map((cat) => {
      const pct = allocation[cat.pctField];
      const spent = spentMap[cat.key];
      const quota = (totalMasuk * pct) / 100;
      const isSelected = selectedCategory === cat.key;
      const preview = isSelected ? previewAmount : 0;
      const projected = spent + preview;
      const remaining = quota - projected;
      const actualPctOfMasuk = totalMasuk > 0 ? (spent / totalMasuk) * 100 : 0;
      const projectedPctOfMasuk = totalMasuk > 0 ? (projected / totalMasuk) * 100 : 0;
      const actualPctOfQuota = quota > 0 ? (spent / quota) * 100 : 0;
      const previewPctOfQuota = quota > 0 ? (preview / quota) * 100 : 0;

      totalCategorized += spent;

      return {
        ...cat,
        pct,
        spent,
        preview,
        projected,
        quota,
        remaining,
        isSelected,
        isOver: (quota > 0 && projected > quota) || (quota === 0 && projected > 0 && pct === 0),
        actualPctOfMasuk,
        projectedPctOfMasuk,
        actualPctOfQuota,
        previewPctOfQuota,
      };
    });

    return {
      totalMasuk,
      totalCategorized,
      uncategorizedKeluar,
      previewAmount,
      items,
    };
  }, [rows, allocation, selectedCategory, previewKeluarAmount, excludeTxId]);

  const totalWithPreview = computed.totalCategorized + computed.previewAmount;
  const totalPct = computed.totalMasuk > 0 ? (totalWithPreview / computed.totalMasuk) * 100 : 0;

  // Build stacked segments safely clamped to 100%
  const stackSegments = useMemo(() => {
    const segs: Array<{ key: string; width: number; color: string; preview: boolean }> = [];
    if (computed.totalMasuk <= 0) return segs;
    let used = 0;

    for (const item of computed.items) {
      if (item.spent > 0 && used < 100) {
        const w = Math.min(item.actualPctOfMasuk, 100 - used);
        if (w > 0) {
          segs.push({
            key: `${item.key}-actual`,
            width: w,
            color: item.isOver ? '#c81e1e' : item.color,
            preview: false,
          });
          used += w;
        }
      }
      if (item.preview > 0 && used < 100) {
        const rawPrev = (item.preview / computed.totalMasuk) * 100;
        const w = Math.min(rawPrev, 100 - used);
        if (w > 0) {
          segs.push({
            key: `${item.key}-preview`,
            width: w,
            color: item.isOver ? '#c81e1e' : item.color,
            preview: true,
          });
          used += w;
        }
      }
    }
    return segs;
  }, [computed]);

  const noteParts: string[] = [];
  if (computed.previewAmount > 0 && selectedCategory) {
    const meta = getCategoryMeta(selectedCategory);
    if (meta) {
      noteParts.push(`Simulasi ${meta.label}: +${formatRupiah(computed.previewAmount)}`);
    }
  }
  if (computed.uncategorizedKeluar > 0) {
    noteParts.push(`Pengeluaran tanpa kategori: ${formatRupiah(computed.uncategorizedKeluar)}`);
  }

  return (
    <div className="pt-4 border-t border-[#e7dfd8] flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="text-[13px] font-semibold text-[#5c4f50]">
          Jenis Pengeluaran
          {isRequiredPending && (
            <span
              className={`font-medium ml-1 ${
                categoryError ? 'text-[#c81e1e] font-semibold' : 'text-[#7a6c6d]'
              }`}
            >
              · wajib dipilih
            </span>
          )}
        </span>

        <div className="flex items-center gap-x-3 gap-y-1 flex-wrap">
          {!compact && (
            <span className="text-xs text-[#7a6c6d] font-mono tabular-nums">
              Acuan 100%: {formatRupiah(computed.totalMasuk)}
            </span>
          )}
          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="text-xs font-semibold text-[#6b1122] hover:text-[#4f0c19] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6b1122]/30 rounded"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Atur Persentase</span>
            </button>
          )}
        </div>
      </div>

      <div
        role="group"
        aria-label="Pilih jenis pengeluaran"
        aria-invalid={categoryError ? 'true' : 'false'}
        className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5"
      >
        {ALLOC_CATEGORIES.map((cat, idx) => {
          const active = selectedCategory === cat.key;
          const pct = allocation[cat.pctField];
          return (
            <button
              key={cat.key}
              ref={idx === 0 ? firstButtonRef : undefined}
              type="button"
              aria-pressed={active}
              onClick={() => onSelectCategory(cat.key)}
              style={
                active
                  ? {
                      borderColor: cat.color,
                      backgroundColor: cat.soft,
                      boxShadow: `0 0 0 2px ${cat.ring}`,
                    }
                  : undefined
              }
              className={`h-11 sm:h-[42px] px-2 sm:px-3 rounded-lg border text-[12.5px] sm:text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#6b1122]/20 ${
                active
                  ? 'text-[#1f1718]'
                  : categoryError
                    ? 'border-red-400 bg-[#fef2f2] text-[#991b1b] hover:bg-[#fee2e2] hover:border-[#c81e1e]'
                    : 'border-[#d6cbc4] bg-white text-[#5c4f50] hover:bg-[#f4eee9] hover:border-[#b9aba2] hover:text-[#1f1718]'
              }`}
            >
              <span
                aria-hidden="true"
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: cat.color }}
              />
              <span>
                <span className="font-mono tabular-nums font-semibold">{pct}%</span>{' '}
                {cat.label}
              </span>
            </button>
          );
        })}
      </div>

      {categoryError && (
        <p role="alert" className="text-[13px] font-medium text-[#c81e1e] leading-snug">
          {CATEGORY_ERROR_TEXT}
        </p>
      )}

      {!compact && (
        <div
          aria-live="polite"
          className="border border-[#e7dfd8] rounded-lg bg-[#f4eee9] p-3.5 sm:p-4 flex flex-col gap-3.5"
        >
          {computed.totalMasuk <= 0 ? (
            <p className="text-[13px] text-[#7a6c6d] leading-relaxed">
              Catat Uang Keluarga Masuk terlebih dahulu untuk menghitung jatah persentase{' '}
              <span className="font-mono tabular-nums">
                {allocation.donatesPct}/{allocation.investsPct}/{allocation.wantsPct}/
                {allocation.needsPct}
              </span>
              .
            </p>
          ) : (
            <>
              <div className="flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-2 flex-wrap text-xs text-[#5c4f50]">
                  <span>Pengeluaran berkategori dari total masuk</span>
                  <strong className="font-mono tabular-nums font-semibold text-[#1f1718]">
                    {formatRupiah(totalWithPreview)} / {formatRupiah(computed.totalMasuk)} (
                    {formatPct(totalPct)})
                  </strong>
                </div>
                <div
                  aria-hidden="true"
                  className="w-full h-2.5 rounded bg-[#e7dfd8] overflow-hidden flex"
                >
                  {stackSegments.map((seg) => (
                    <div
                      key={seg.key}
                      style={{
                        width: `${seg.width.toFixed(2)}%`,
                        backgroundColor: seg.color,
                        opacity: seg.preview ? 0.48 : 1,
                      }}
                      className="h-full transition-opacity duration-150"
                    />
                  ))}
                </div>
                {noteParts.length > 0 && (
                  <div className="text-xs text-[#7a6c6d] tabular-nums">
                    {noteParts.join(' · ')}
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-2.5 pt-3 border-t border-[#e7dfd8]">
                {computed.items.map((item) => {
                  const fillWidth =
                    item.quota > 0
                      ? Math.min(100, Math.max(0, item.actualPctOfQuota))
                      : item.spent > 0
                        ? 100
                        : 0;
                  const previewWidth =
                    item.quota > 0
                      ? Math.min(100 - fillWidth, Math.max(0, item.previewPctOfQuota))
                      : item.preview > 0 && fillWidth < 100
                        ? 100 - fillWidth
                        : 0;

                  return (
                    <div
                      key={item.key}
                      style={
                        item.isSelected
                          ? { borderColor: item.color, backgroundColor: item.soft }
                          : undefined
                      }
                      className={`flex flex-col gap-1.5 px-2.5 py-2 rounded-lg border transition-colors ${
                        item.isSelected
                          ? ''
                          : item.isOver
                            ? 'bg-white border-[#fecaca]'
                            : 'bg-white border-[#e7dfd8]'
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-2 flex-wrap">
                        <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#1f1718]">
                          <span
                            aria-hidden="true"
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: item.color }}
                          />
                          {item.label}{' '}
                          <span className="font-mono tabular-nums text-xs font-medium text-[#7a6c6d]">
                            ({item.pct}%)
                          </span>
                        </span>
                        <span className="font-mono tabular-nums text-xs text-[#5c4f50]">
                          <strong className="font-semibold text-[#1f1718]">
                            {formatRupiah(item.projected)}
                          </strong>{' '}
                          / {formatRupiah(item.quota)}
                        </span>
                      </div>

                      <div
                        role="progressbar"
                        aria-label={`Pemakaian kategori ${item.label}`}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={Math.min(
                          100,
                          Math.round(fillWidth + previewWidth),
                        )}
                        className="w-full h-2 rounded bg-[#e7dfd8] overflow-hidden flex"
                      >
                        <div
                          style={{
                            width: `${fillWidth.toFixed(2)}%`,
                            backgroundColor: item.isOver ? '#c81e1e' : item.color,
                          }}
                          className="h-full"
                        />
                        {previewWidth > 0 && (
                          <div
                            style={{
                              width: `${previewWidth.toFixed(2)}%`,
                              backgroundColor: item.isOver ? '#c81e1e' : item.color,
                              opacity: item.isOver ? 0.55 : 0.42,
                            }}
                            className="h-full"
                          />
                        )}
                      </div>

                      <div className="flex items-baseline justify-between gap-2 flex-wrap text-xs text-[#7a6c6d] tabular-nums">
                        <span>
                          {formatPct(item.projectedPctOfMasuk)} dari target {item.pct}%
                        </span>
                        <span
                          className={
                            item.isOver
                              ? 'text-[#c81e1e] font-semibold'
                              : 'text-[#5c4f50] font-medium'
                          }
                        >
                          {item.isOver
                            ? `Melebihi jatah ${formatRupiah(Math.abs(item.remaining))}`
                            : `${item.preview > 0 ? 'Sisa setelah simpan ' : 'Sisa jatah '}${formatRupiah(item.remaining)}`}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
