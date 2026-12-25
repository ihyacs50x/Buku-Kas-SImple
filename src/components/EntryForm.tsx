import React, { useEffect, useRef, useState } from 'react';
import {
  AllocationCategoryKey,
  AllocationRatios,
  CATEGORY_ERROR_TEXT,
  DEFAULT_FORM_HINT,
  MAX_DESCRIPTION_LEN,
  SHEET_META,
  SheetKey,
  TransactionInput,
  TransactionRecord,
} from '../types/cashbook';
import {
  applyCategoryPrefix,
  formatMoneyDigits,
  getTodayLocalISO,
  parseCategoryFromText,
  parseMoneyDigits,
  stripCategoryPrefix,
} from '../lib/format';
import { AllocationSection } from './AllocationSection';

interface EntryFormProps {
  activeSheet: SheetKey;
  keluarRows: TransactionRecord[];
  allocation: AllocationRatios;
  onSaveTransaction: (input: TransactionInput) => Promise<void>;
  onOpenAllocationModal: () => void;
}

export function EntryForm({
  activeSheet,
  keluarRows,
  allocation,
  onSaveTransaction,
  onOpenAllocationModal,
}: EntryFormProps) {
  const meta = SHEET_META[activeSheet];
  const isKeluarga = activeSheet === 'kasKeluarga';

  const [tanggal, setTanggal] = useState(getTodayLocalISO);
  const [keterangan, setKeterangan] = useState('');
  const [masukText, setMasukText] = useState('');
  const [keluarText, setKeluarText] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<AllocationCategoryKey | null>(null);
  const [categoryError, setCategoryError] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; type: '' | 'error' | 'success' }>({
    text: DEFAULT_FORM_HINT,
    type: '',
  });

  const tanggalRef = useRef<HTMLInputElement>(null);
  const keteranganRef = useRef<HTMLInputElement>(null);
  const masukRef = useRef<HTMLInputElement>(null);
  const firstAllocBtnRef = useRef<HTMLButtonElement>(null);
  const keluarRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setCategoryError(false);
    setFeedback({ text: DEFAULT_FORM_HINT, type: '' });
    if (activeSheet === 'kasKeluarga') {
      setSelectedCategory(parseCategoryFromText(keterangan));
    } else {
      setSelectedCategory(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSheet]);

  const keluarVal = parseMoneyDigits(keluarText);
  const detectedCat = isKeluarga ? parseCategoryFromText(keterangan) || selectedCategory : null;
  const isRequiredPending = isKeluarga && keluarVal > 0 && !detectedCat;

  const handleSelectCategory = (key: AllocationCategoryKey) => {
    const remainder = stripCategoryPrefix(keterangan);
    if (selectedCategory === key) {
      setSelectedCategory(null);
      setKeterangan(remainder);
    } else {
      setSelectedCategory(key);
      const nextText = applyCategoryPrefix(remainder, key);
      setKeterangan(nextText);
      setCategoryError(false);
      if (feedback.text === CATEGORY_ERROR_TEXT) {
        setFeedback({ text: DEFAULT_FORM_HINT, type: '' });
      }
      if (!remainder.trim()) {
        keteranganRef.current?.focus();
      } else {
        keluarRef.current?.focus();
      }
    }
  };

  const handleKeteranganChange = (value: string) => {
    setKeterangan(value);
    if (isKeluarga) {
      const nextCat = parseCategoryFromText(value);
      if (nextCat) {
        setSelectedCategory(nextCat);
        setCategoryError(false);
        if (feedback.text === CATEGORY_ERROR_TEXT) {
          setFeedback({ text: DEFAULT_FORM_HINT, type: '' });
        }
      } else if (selectedCategory && !value.trimStart().startsWith('[')) {
        setSelectedCategory(null);
      }
    }
  };

  const handleKeluarChange = (raw: string) => {
    const formatted = formatMoneyDigits(raw);
    setKeluarText(formatted);
    if (parseMoneyDigits(formatted) === 0) {
      setCategoryError(false);
      if (feedback.text === CATEGORY_ERROR_TEXT) {
        setFeedback({ text: DEFAULT_FORM_HINT, type: '' });
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    const cleanDate = tanggal.trim();
    const cleanKet = keterangan.trim();
    const masuk = parseMoneyDigits(masukText);
    const keluar = parseMoneyDigits(keluarText);

    if (!cleanDate) {
      setFeedback({ text: 'Tanggal wajib diisi.', type: 'error' });
      tanggalRef.current?.focus();
      return;
    }

    if (!cleanKet) {
      setFeedback({ text: 'Keterangan wajib diisi.', type: 'error' });
      keteranganRef.current?.focus();
      return;
    }

    if (masuk === 0 && keluar === 0) {
      setFeedback({
        text: `Isi minimal salah satu nominal (${meta.masukLabel} atau ${meta.keluarLabel}).`,
        type: 'error',
      });
      masukRef.current?.focus();
      return;
    }

    let finalCategory: AllocationCategoryKey | null = null;
    if (isKeluarga) {
      finalCategory = parseCategoryFromText(cleanKet) || selectedCategory || null;
      if (keluar > 0 && !finalCategory) {
        setSelectedCategory(null);
        setCategoryError(true);
        setFeedback({ text: CATEGORY_ERROR_TEXT, type: 'error' });
        firstAllocBtnRef.current?.focus();
        return;
      }
    }

    setCategoryError(false);
    setIsSaving(true);
    setFeedback({ text: `Menyimpan catatan ke ${meta.label}...`, type: '' });

    try {
      await onSaveTransaction({
        sheet: activeSheet,
        tanggal: cleanDate,
        keterangan: cleanKet,
        category: finalCategory,
        masuk,
        keluar,
      });
      setTanggal(getTodayLocalISO());
      setKeterangan('');
      setMasukText('');
      setKeluarText('');
      setSelectedCategory(null);
      setCategoryError(false);
      setFeedback({ text: `Catatan berhasil disimpan ke ${meta.label}.`, type: 'success' });
      keteranganRef.current?.focus();
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Gagal menyimpan transaksi.',
        type: 'error',
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section
      className="bg-white border border-slate-200 rounded-[10px]"
      aria-labelledby="formHeading"
    >
      <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-200 flex items-center justify-between gap-3 flex-wrap">
        <h2 id="formHeading" className="text-[15px] font-semibold tracking-tight text-slate-900">
          Tambah Catatan {meta.label}
        </h2>
        <span className="text-[13px] text-slate-500 whitespace-nowrap">
          Saldo dihitung otomatis
        </span>
      </div>

      <form onSubmit={handleSubmit} noValidate className="p-4 sm:px-6 sm:py-5 flex flex-col gap-4">
        <div className="grid grid-cols-1 sm:grid-cols-[190px_minmax(0,1fr)] gap-3.5">
          <div className="flex flex-col gap-1.5 min-w-0">
            <label htmlFor="tanggalInput" className="text-[13px] font-medium text-slate-600">
              Tanggal
            </label>
            <input
              ref={tanggalRef}
              id="tanggalInput"
              type="date"
              value={tanggal}
              onChange={(e) => setTanggal(e.target.value)}
              required
              className="w-full h-11 sm:h-10 px-3 bg-white border border-slate-300 rounded-lg text-[13.5px] font-mono tabular-nums text-slate-900 outline-none hover:border-slate-400 focus:border-[#0f766e] focus:ring-3 focus:ring-[#0f766e]/16 transition-colors"
            />
          </div>

          <div className="flex flex-col gap-1.5 min-w-0">
            <label htmlFor="keteranganInput" className="text-[13px] font-medium text-slate-600">
              Keterangan
            </label>
            <input
              ref={keteranganRef}
              id="keteranganInput"
              type="text"
              value={keterangan}
              onChange={(e) => handleKeteranganChange(e.target.value)}
              placeholder={meta.placeholder}
              maxLength={MAX_DESCRIPTION_LEN}
              required
              className="w-full h-11 sm:h-10 px-3 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 placeholder:text-slate-400 outline-none hover:border-slate-400 focus:border-[#0f766e] focus:ring-3 focus:ring-[#0f766e]/16 transition-colors"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="flex flex-col gap-1.5 min-w-0">
            <label htmlFor="masukInput" className="text-[13px] font-medium text-slate-600">
              {meta.masukLabel}
            </label>
            <div className="relative flex items-center">
              <span
                aria-hidden="true"
                className="absolute left-3 font-mono text-[12.5px] font-medium text-slate-500 pointer-events-none select-none"
              >
                Rp
              </span>
              <input
                ref={masukRef}
                id="masukInput"
                type="text"
                inputMode="numeric"
                value={masukText}
                onChange={(e) => setMasukText(formatMoneyDigits(e.target.value))}
                placeholder="0"
                autoComplete="off"
                className="w-full h-11 sm:h-10 pl-9 pr-3 bg-white border border-slate-300 rounded-lg text-right font-mono tabular-nums text-sm text-slate-900 placeholder:text-slate-400 outline-none hover:border-slate-400 focus:border-[#0f766e] focus:ring-3 focus:ring-[#0f766e]/16 transition-colors"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5 min-w-0">
            <label htmlFor="keluarInput" className="text-[13px] font-medium text-slate-600">
              {meta.keluarLabel}
            </label>
            <div className="relative flex items-center">
              <span
                aria-hidden="true"
                className="absolute left-3 font-mono text-[12.5px] font-medium text-slate-500 pointer-events-none select-none"
              >
                Rp
              </span>
              <input
                ref={keluarRef}
                id="keluarInput"
                type="text"
                inputMode="numeric"
                value={keluarText}
                onChange={(e) => handleKeluarChange(e.target.value)}
                placeholder="0"
                autoComplete="off"
                className="w-full h-11 sm:h-10 pl-9 pr-3 bg-white border border-slate-300 rounded-lg text-right font-mono tabular-nums text-sm text-slate-900 placeholder:text-slate-400 outline-none hover:border-slate-400 focus:border-[#0f766e] focus:ring-3 focus:ring-[#0f766e]/16 transition-colors"
              />
            </div>
          </div>
        </div>

        {isKeluarga && (
          <AllocationSection
            rows={keluarRows}
            allocation={allocation}
            selectedCategory={selectedCategory}
            previewKeluarAmount={keluarVal}
            categoryError={categoryError}
            isRequiredPending={isRequiredPending}
            onSelectCategory={handleSelectCategory}
            onOpenSettings={onOpenAllocationModal}
            firstButtonRef={firstAllocBtnRef}
          />
        )}

        <div className="flex items-center justify-between gap-4 pt-1 flex-wrap">
          <div
            role="status"
            aria-live="polite"
            className={`text-[13.5px] flex-1 min-w-[220px] ${
              feedback.type === 'error'
                ? 'text-[#b91c1c] font-medium'
                : feedback.type === 'success'
                  ? 'text-[#15803d] font-medium'
                  : 'text-slate-500'
            }`}
          >
            {feedback.text}
          </div>

          <button
            type="submit"
            disabled={isSaving}
            className="h-11 sm:h-10 px-5 w-full sm:w-auto rounded-lg bg-[#0f766e] text-white text-sm font-semibold hover:bg-[#115e59] disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#0f766e]/20"
          >
            {isSaving ? 'Menyimpan...' : 'Simpan'}
          </button>
        </div>
      </form>
    </section>
  );
}
