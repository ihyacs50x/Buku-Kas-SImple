import React, { useEffect, useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import {
  ALLOC_CATEGORIES,
  AllocationRatios,
  DEFAULT_ALLOCATION,
} from '../types/cashbook';

interface AllocationModalProps {
  open: boolean;
  current: AllocationRatios;
  onClose: () => void;
  onSave: (next: AllocationRatios) => Promise<void>;
}

export function AllocationModal({
  open,
  current,
  onClose,
  onSave,
}: AllocationModalProps) {
  const [draft, setDraft] = useState<Record<keyof AllocationRatios, string>>({
    donatesPct: String(current.donatesPct),
    investsPct: String(current.investsPct),
    wantsPct: String(current.wantsPct),
    needsPct: String(current.needsPct),
  });
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setDraft({
      donatesPct: String(current.donatesPct),
      investsPct: String(current.investsPct),
      wantsPct: String(current.wantsPct),
      needsPct: String(current.needsPct),
    });
    setError('');
  }, [open, current]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const parseVal = (raw: string): number => {
    const cleaned = raw.replace(/[^0-9]/g, '');
    if (!cleaned) return 0;
    const n = parseInt(cleaned, 10);
    return Number.isFinite(n) ? n : 0;
  };

  const parsed: AllocationRatios = {
    donatesPct: parseVal(draft.donatesPct),
    investsPct: parseVal(draft.investsPct),
    wantsPct: parseVal(draft.wantsPct),
    needsPct: parseVal(draft.needsPct),
  };

  const outOfRange = Object.values(parsed).some((v) => v < 0 || v > 100);
  const total =
    parsed.donatesPct + parsed.investsPct + parsed.wantsPct + parsed.needsPct;
  const isValid = !outOfRange && total === 100;

  const handleReset = () => {
    setDraft({
      donatesPct: String(DEFAULT_ALLOCATION.donatesPct),
      investsPct: String(DEFAULT_ALLOCATION.investsPct),
      wantsPct: String(DEFAULT_ALLOCATION.wantsPct),
      needsPct: String(DEFAULT_ALLOCATION.needsPct),
    });
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValid || isSaving) {
      setError('Total persentase harus tepat 100% dan tiap kategori 0–100%.');
      return;
    }
    setIsSaving(true);
    setError('');
    try {
      await onSave(parsed);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#2b0b12]/40 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="allocModalTitle"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md bg-white border border-[#e7dfd8] rounded-[10px] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#e7dfd8] flex items-center justify-between gap-4">
          <h2 id="allocModalTitle" className="text-[15px] font-semibold text-[#1f1718]">
            Atur Persentase Kas Keluarga
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog pengaturan"
            className="w-8 h-8 rounded-md text-[#7a6c6d] hover:bg-[#f4eee9] hover:text-[#1f1718] inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 flex flex-col gap-4">
          <p className="text-sm text-[#5c4f50] leading-relaxed">
            Sesuaikan pembagian target dari total Uang Keluarga Masuk. Total keempat kategori harus tepat 100%.
          </p>

          <div className="grid grid-cols-2 gap-3.5">
            {ALLOC_CATEGORIES.map((cat) => (
              <div key={cat.key} className="flex flex-col gap-1.5">
                <label
                  htmlFor={`pct-${cat.key}`}
                  className="text-[13px] font-medium text-[#4a3e3f] inline-flex items-center gap-2"
                >
                  <span
                    aria-hidden="true"
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: cat.color }}
                  />
                  {cat.label}
                </label>
                <div className="relative flex items-center">
                  <input
                    id={`pct-${cat.key}`}
                    type="text"
                    inputMode="numeric"
                    maxLength={3}
                    value={draft[cat.pctField]}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/[^0-9]/g, '');
                      setDraft((prev) => ({ ...prev, [cat.pctField]: digits }));
                      setError('');
                    }}
                    className="w-full h-10 pl-3 pr-8 rounded-lg border border-[#d6cbc4] bg-white text-right font-mono tabular-nums text-sm text-[#1f1718] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute right-3 font-mono text-xs text-[#7a6c6d] pointer-events-none"
                  >
                    %
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div className="px-3.5 py-2.5 rounded-lg bg-[#f4eee9] border border-[#e7dfd8] flex items-center justify-between text-sm">
            <span className="text-[#5c4f50]">Total persentase</span>
            <strong
              className={`font-mono tabular-nums font-semibold ${
                isValid ? 'text-[#15803d]' : 'text-[#c81e1e]'
              }`}
            >
              {total}% {isValid ? '(Pas)' : total < 100 ? `(Kurang ${100 - total}%)` : `(Lebih ${total - 100}%)`}
            </strong>
          </div>

          {error && (
            <p role="alert" className="text-sm font-medium text-[#c81e1e]">
              {error}
            </p>
          )}

          <div className="pt-1 flex items-center justify-between gap-3 flex-wrap">
            <button
              type="button"
              onClick={handleReset}
              className="h-10 px-3 rounded-lg border border-[#d6cbc4] bg-white text-[#4a3e3f] text-sm font-medium hover:bg-[#f4eee9] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset 10/20/30/40</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="h-10 px-4 rounded-lg border border-[#d6cbc4] bg-white text-[#4a3e3f] text-sm font-medium hover:bg-[#f4eee9] cursor-pointer whitespace-nowrap shrink-0"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={!isValid || isSaving}
                className="h-10 px-4 rounded-lg bg-[#6b1122] text-white text-sm font-semibold hover:bg-[#4f0c19] disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#c9a86a]/50"
              >
                {isSaving ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
