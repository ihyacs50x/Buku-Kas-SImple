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
  WALLET_OPTIONS,
  WalletKey,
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
  onSaveTransactions: (inputs: TransactionInput[]) => Promise<void>;
  onOpenAllocationModal: () => void;
}

export function EntryForm({
  activeSheet,
  keluarRows,
  allocation,
  onSaveTransactions,
  onOpenAllocationModal,
}: EntryFormProps) {
  const meta = SHEET_META[activeSheet];
  const isKeluarga = activeSheet === 'kasKeluarga';

  const [tanggal, setTanggal] = useState(getTodayLocalISO);
  const [keterangan, setKeterangan] = useState('');
  const [masukText, setMasukText] = useState('');
  const [keluarText, setKeluarText] = useState('');
  const [masukWallet, setMasukWallet] = useState<WalletKey>('bank');
  const [keluarWallet, setKeluarWallet] = useState<WalletKey>('bank');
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
      let inputs: TransactionInput[];
      if (isKeluarga && masuk > 0 && keluar > 0 && masukWallet !== keluarWallet) {
        const masukKet = stripCategoryPrefix(cleanKet).trim() || cleanKet;
        inputs = [
          {
            sheet: activeSheet,
            tanggal: cleanDate,
            keterangan: masukKet,
            category: null,
            wallet: masukWallet,
            masuk,
            keluar: 0,
          },
          {
            sheet: activeSheet,
            tanggal: cleanDate,
            keterangan: cleanKet,
            category: finalCategory,
            wallet: keluarWallet,
            masuk: 0,
            keluar,
          },
        ];
      } else {
        const resolvedWallet: WalletKey | null = isKeluarga
          ? masuk > 0
            ? masukWallet
            : keluarWallet
          : null;
        inputs = [
          {
            sheet: activeSheet,
            tanggal: cleanDate,
            keterangan: cleanKet,
            category: finalCategory,
            wallet: resolvedWallet,
            masuk,
            keluar,
          },
        ];
      }

      await onSaveTransactions(inputs);
      setTanggal(getTodayLocalISO());
      setKeterangan('');
      setMasukText('');
      setKeluarText('');
      setMasukWallet('bank');
      setKeluarWallet('bank');
      setSelectedCategory(null);
      setCategoryError(false);
      setFeedback({
        text:
          inputs.length > 1
            ? `2 catatan berhasil disimpan ke ${meta.label} (tujuan masuk & sumber keluar terpisah).`
            : `Catatan berhasil disimpan ke ${meta.label}.`,
        type: 'success',
      });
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
      className="bg-white border border-[#e7dfd8] rounded-[10px]"
      aria-labelledby="formHeading"
    >
      <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#e7dfd8] flex items-center justify-between gap-3 flex-wrap">
        <h2 id="formHeading" className="text-[15px] font-semibold tracking-tight text-[#1f1718]">
          Tambah Catatan {meta.label}
        </h2>
        <span className="text-[13px] text-[#7a6c6d] whitespace-nowrap">
          Saldo dihitung otomatis
        </span>
      </div>

      <form onSubmit={handleSubmit} noValidate className="p-4 sm:px-6 sm:py-5 flex flex-col gap-4">
        <div className="grid grid-cols-1 sm:grid-cols-[190px_minmax(0,1fr)] gap-3.5">
          <div className="flex flex-col gap-1.5 min-w-0">
            <label htmlFor="tanggalInput" className="text-[13px] font-medium text-[#5c4f50]">
              Tanggal
            </label>
            <input
              ref={tanggalRef}
              id="tanggalInput"
              type="date"
              value={tanggal}
              onChange={(e) => setTanggal(e.target.value)}
              required
              className="w-full h-11 sm:h-10 px-3 bg-white border border-[#d6cbc4] rounded-lg text-[13.5px] font-mono tabular-nums text-[#1f1718] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15 transition-colors"
            />
          </div>

          <div className="flex flex-col gap-1.5 min-w-0">
            <label htmlFor="keteranganInput" className="text-[13px] font-medium text-[#5c4f50]">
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
              className="w-full h-11 sm:h-10 px-3 bg-white border border-[#d6cbc4] rounded-lg text-sm text-[#1f1718] placeholder:text-[#9c8e8f] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15 transition-colors"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="flex flex-col gap-1.5 min-w-0">
            <label htmlFor="masukInput" className="text-[13px] font-medium text-[#5c4f50]">
              {meta.masukLabel}
            </label>
            <div className="relative flex items-center">
              <span
                aria-hidden="true"
                className="absolute left-3 font-mono text-[12.5px] font-medium text-[#7a6c6d] pointer-events-none select-none"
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
                className="w-full h-11 sm:h-10 pl-9 pr-3 bg-white border border-[#d6cbc4] rounded-lg text-right font-mono tabular-nums text-sm text-[#1f1718] placeholder:text-[#9c8e8f] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15 transition-colors"
              />
            </div>
            {isKeluarga && (
              <div
                role="radiogroup"
                aria-label="Pilih tujuan saldo uang keluarga masuk"
                className="grid grid-cols-2 gap-1 p-1 bg-[#f2ebe5] border border-[#e7dfd8] rounded-lg mt-0.5"
              >
                {WALLET_OPTIONS.map((opt) => {
                  const selected = masukWallet === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setMasukWallet(opt.key)}
                      className={`min-h-[34px] px-2 py-1 rounded-[6px] border text-[12px] sm:text-[12.5px] leading-tight cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#6b1122]/25 ${
                        selected
                          ? 'bg-white text-[#58111e] border-[#dfd4cb] font-semibold shadow-xs'
                          : 'bg-transparent text-[#5c4f50] border-transparent font-medium hover:text-[#1f1718]'
                      }`}
                    >
                      Ke {opt.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex flex-col gap-1.5 min-w-0">
            <label htmlFor="keluarInput" className="text-[13px] font-medium text-[#5c4f50]">
              {meta.keluarLabel}
            </label>
            <div className="relative flex items-center">
              <span
                aria-hidden="true"
                className="absolute left-3 font-mono text-[12.5px] font-medium text-[#7a6c6d] pointer-events-none select-none"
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
                className="w-full h-11 sm:h-10 pl-9 pr-3 bg-white border border-[#d6cbc4] rounded-lg text-right font-mono tabular-nums text-sm text-[#1f1718] placeholder:text-[#9c8e8f] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15 transition-colors"
              />
            </div>
            {isKeluarga && (
              <div
                role="radiogroup"
                aria-label="Pilih sumber saldo uang keluarga keluar"
                className="grid grid-cols-2 gap-1 p-1 bg-[#f2ebe5] border border-[#e7dfd8] rounded-lg mt-0.5"
              >
                {WALLET_OPTIONS.map((opt) => {
                  const selected = keluarWallet === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setKeluarWallet(opt.key)}
                      className={`min-h-[34px] px-2 py-1 rounded-[6px] border text-[12px] sm:text-[12.5px] leading-tight cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#6b1122]/25 ${
                        selected
                          ? 'bg-white text-[#58111e] border-[#dfd4cb] font-semibold shadow-xs'
                          : 'bg-transparent text-[#5c4f50] border-transparent font-medium hover:text-[#1f1718]'
                      }`}
                    >
                      Dari {opt.label}
                    </button>
                  );
                })}
              </div>
            )}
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
                ? 'text-[#c81e1e] font-medium'
                : feedback.type === 'success'
                  ? 'text-[#15803d] font-medium'
                  : 'text-[#7a6c6d]'
            }`}
          >
            {feedback.text}
          </div>

          <button
            type="submit"
            disabled={isSaving}
            className="h-11 sm:h-10 px-5 w-full sm:w-auto rounded-lg bg-[#6b1122] text-white text-sm font-semibold hover:bg-[#4f0c19] disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#c9a86a]/50"
          >
            {isSaving ? 'Menyimpan...' : 'Simpan'}
          </button>
        </div>
      </form>
    </section>
  );
}
