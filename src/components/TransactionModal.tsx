import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import {
  AllocationCategoryKey,
  AllocationRatios,
  CATEGORY_ERROR_TEXT,
  MAX_DESCRIPTION_LEN,
  SHEET_META,
  TransactionInput,
  TransactionRecord,
  TransactionWithBalance,
  WALLET_OPTIONS,
  WalletKey,
} from '../types/cashbook';
import {
  applyCategoryPrefix,
  formatMoneyDigits,
  getRowCategory,
  getRowWallet,
  getWalletLabel,
  parseCategoryFromText,
  parseMoneyDigits,
  stripCategoryPrefix,
} from '../lib/format';
import { AllocationSection } from './AllocationSection';

interface TransactionModalProps {
  transaction: TransactionWithBalance | null;
  keluarRows: TransactionRecord[];
  allocation: AllocationRatios;
  onClose: () => void;
  onSave: (txId: string, input: TransactionInput) => Promise<void>;
}

export function TransactionModal({
  transaction,
  keluarRows,
  allocation,
  onClose,
  onSave,
}: TransactionModalProps) {
  const [tanggal, setTanggal] = useState('');
  const [keterangan, setKeterangan] = useState('');
  const [masukText, setMasukText] = useState('');
  const [keluarText, setKeluarText] = useState('');
  const [wallet, setWallet] = useState<WalletKey>('bank');
  const [selectedCategory, setSelectedCategory] = useState<AllocationCategoryKey | null>(null);
  const [categoryError, setCategoryError] = useState(false);
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const firstAllocBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!transaction) return;
    setTanggal(transaction.tanggal);
    setKeterangan(transaction.keterangan);
    setMasukText(transaction.masuk > 0 ? formatMoneyDigits(String(transaction.masuk)) : '');
    setKeluarText(transaction.keluar > 0 ? formatMoneyDigits(String(transaction.keluar)) : '');
    setWallet(getRowWallet(transaction) ?? 'bank');
    setSelectedCategory(getRowCategory(transaction));
    setCategoryError(false);
    setError('');
  }, [transaction]);

  useEffect(() => {
    if (!transaction) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [transaction, onClose]);

  if (!transaction) return null;

  const meta = SHEET_META[transaction.sheet];
  const isKeluarga = transaction.sheet === 'kasKeluarga';
  const masukVal = parseMoneyDigits(masukText);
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
      setKeterangan(applyCategoryPrefix(remainder, key));
      setCategoryError(false);
      if (error === CATEGORY_ERROR_TEXT) setError('');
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
      setError('Tanggal wajib diisi.');
      return;
    }
    if (!cleanKet) {
      setError('Keterangan wajib diisi.');
      return;
    }
    if (masuk === 0 && keluar === 0) {
      setError(`Isi minimal salah satu nominal (${meta.masukLabel} atau ${meta.keluarLabel}).`);
      return;
    }

    let finalCategory: AllocationCategoryKey | null = null;
    if (isKeluarga) {
      finalCategory = parseCategoryFromText(cleanKet) || selectedCategory || null;
      if (keluar > 0 && !finalCategory) {
        setSelectedCategory(null);
        setCategoryError(true);
        setError(CATEGORY_ERROR_TEXT);
        firstAllocBtnRef.current?.focus();
        return;
      }
    }

    setCategoryError(false);
    setError('');
    setIsSaving(true);
    try {
      await onSave(transaction.id, {
        sheet: transaction.sheet,
        tanggal: cleanDate,
        keterangan: cleanKet,
        category: finalCategory,
        wallet: isKeluarga ? wallet : null,
        masuk,
        keluar,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui transaksi.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#2b0b12]/40 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="editModalTitle"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl bg-white border border-[#e7dfd8] rounded-[10px] overflow-hidden max-h-[90vh] flex flex-col">
        <div className="px-5 py-4 border-b border-[#e7dfd8] flex items-center justify-between gap-4 shrink-0">
          <h2 id="editModalTitle" className="text-[15px] font-semibold text-[#1f1718]">
            Edit Catatan {meta.label}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog edit"
            className="w-8 h-8 rounded-md text-[#7a6c6d] hover:bg-[#f4eee9] hover:text-[#1f1718] inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          noValidate
          className="p-5 flex flex-col gap-4 overflow-y-auto"
        >
          <div className="grid grid-cols-1 sm:grid-cols-[170px_minmax(0,1fr)] gap-3.5">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="editTanggal" className="text-[13px] font-medium text-[#5c4f50]">
                Tanggal
              </label>
              <input
                id="editTanggal"
                type="date"
                value={tanggal}
                onChange={(e) => setTanggal(e.target.value)}
                required
                className="w-full h-10 px-3 bg-white border border-[#d6cbc4] rounded-lg text-[13.5px] font-mono tabular-nums text-[#1f1718] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="editKeterangan" className="text-[13px] font-medium text-[#5c4f50]">
                Keterangan
              </label>
              <input
                id="editKeterangan"
                type="text"
                value={keterangan}
                maxLength={MAX_DESCRIPTION_LEN}
                onChange={(e) => {
                  const val = e.target.value;
                  setKeterangan(val);
                  if (isKeluarga) {
                    const nextCat = parseCategoryFromText(val);
                    if (nextCat) {
                      setSelectedCategory(nextCat);
                      setCategoryError(false);
                      if (error === CATEGORY_ERROR_TEXT) setError('');
                    } else if (selectedCategory && !val.trimStart().startsWith('[')) {
                      setSelectedCategory(null);
                    }
                  }
                }}
                required
                className="w-full h-10 px-3 bg-white border border-[#d6cbc4] rounded-lg text-sm text-[#1f1718] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="editMasuk" className="text-[13px] font-medium text-[#5c4f50]">
                {meta.masukLabel}
              </label>
              <div className="relative flex items-center">
                <span
                  aria-hidden="true"
                  className="absolute left-3 font-mono text-[12.5px] font-medium text-[#7a6c6d] pointer-events-none"
                >
                  Rp
                </span>
                <input
                  id="editMasuk"
                  type="text"
                  inputMode="numeric"
                  value={masukText}
                  onChange={(e) => setMasukText(formatMoneyDigits(e.target.value))}
                  placeholder="0"
                  className="w-full h-10 pl-9 pr-3 bg-white border border-[#d6cbc4] rounded-lg text-right font-mono tabular-nums text-sm text-[#1f1718] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15"
                />
              </div>
              {isKeluarga && (
                <div
                  role="radiogroup"
                  aria-label="Pilih tujuan saldo uang keluarga masuk"
                  className="grid grid-cols-2 gap-1 p-1 bg-[#f2ebe5] border border-[#e7dfd8] rounded-lg mt-0.5"
                >
                  {WALLET_OPTIONS.map((opt) => {
                    const selected = wallet === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => setWallet(opt.key)}
                        className={`min-h-[34px] px-2 py-1 rounded-[6px] border text-[12px] leading-tight cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#6b1122]/25 ${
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

            <div className="flex flex-col gap-1.5">
              <label htmlFor="editKeluar" className="text-[13px] font-medium text-[#5c4f50]">
                {meta.keluarLabel}
              </label>
              <div className="relative flex items-center">
                <span
                  aria-hidden="true"
                  className="absolute left-3 font-mono text-[12.5px] font-medium text-[#7a6c6d] pointer-events-none"
                >
                  Rp
                </span>
                <input
                  id="editKeluar"
                  type="text"
                  inputMode="numeric"
                  value={keluarText}
                  onChange={(e) => {
                    const formatted = formatMoneyDigits(e.target.value);
                    setKeluarText(formatted);
                    if (parseMoneyDigits(formatted) === 0) {
                      setCategoryError(false);
                      if (error === CATEGORY_ERROR_TEXT) setError('');
                    }
                  }}
                  placeholder="0"
                  className="w-full h-10 pl-9 pr-3 bg-white border border-[#d6cbc4] rounded-lg text-right font-mono tabular-nums text-sm text-[#1f1718] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15"
                />
              </div>
              {isKeluarga && (
                <div
                  role="radiogroup"
                  aria-label="Pilih sumber saldo uang keluarga keluar"
                  className="grid grid-cols-2 gap-1 p-1 bg-[#f2ebe5] border border-[#e7dfd8] rounded-lg mt-0.5"
                >
                  {WALLET_OPTIONS.map((opt) => {
                    const selected = wallet === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => setWallet(opt.key)}
                        className={`min-h-[34px] px-2 py-1 rounded-[6px] border text-[12px] leading-tight cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#6b1122]/25 ${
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

          {isKeluarga && masukVal > 0 && keluarVal > 0 && (
            <p className="text-[12.5px] text-[#7a6c6d] -mt-2 leading-snug">
              Catatan gabungan ini menggunakan satu sumber saldo:{' '}
              <span className="font-medium text-[#4a3e3f]">{getWalletLabel(wallet)}</span>.
            </p>
          )}

          {isKeluarga && (
            <AllocationSection
              rows={keluarRows}
              allocation={allocation}
              selectedCategory={selectedCategory}
              previewKeluarAmount={keluarVal}
              categoryError={categoryError}
              isRequiredPending={isRequiredPending}
              onSelectCategory={handleSelectCategory}
              firstButtonRef={firstAllocBtnRef}
              excludeTxId={transaction.id}
              compact
            />
          )}

          {error && (
            <p role="alert" className="text-[13px] font-medium text-[#c81e1e]">
              {error}
            </p>
          )}

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 rounded-lg border border-[#d6cbc4] bg-white text-[#4a3e3f] text-sm font-medium hover:bg-[#f4eee9] cursor-pointer whitespace-nowrap shrink-0"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="h-10 px-4 rounded-lg bg-[#6b1122] text-white text-sm font-semibold hover:bg-[#4f0c19] disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#c9a86a]/50"
            >
              {isSaving ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
