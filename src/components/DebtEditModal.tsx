import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  DebtInput,
  DebtRecord,
  MAX_DEBT_NAME_LEN,
  SETTLEMENT_STATUS_LABELS,
  SettlementStatus,
} from '../types/cashbook';
import { formatMoneyDigits, parseMoneyDigits } from '../lib/format';

interface DebtEditModalProps {
  debt: DebtRecord | null;
  onClose: () => void;
  onSave: (debtId: string, input: DebtInput) => Promise<void>;
}

export function DebtEditModal({ debt, onClose, onSave }: DebtEditModalProps) {
  const [namaUtang, setNamaUtang] = useState('');
  const [angsuranText, setAngsuranText] = useState('');
  const [tanggalJatuhTempo, setTanggalJatuhTempo] = useState('');
  const [status, setStatus] = useState<SettlementStatus>('belum_lunas');
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!debt) return;
    setNamaUtang(debt.namaUtang);
    setAngsuranText(
      debt.angsuranPerBulan > 0 ? formatMoneyDigits(String(debt.angsuranPerBulan)) : '0',
    );
    setTanggalJatuhTempo(debt.tanggalJatuhTempo);
    setStatus(debt.status);
    setError('');
  }, [debt]);

  useEffect(() => {
    if (!debt) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [debt, onClose]);

  if (!debt) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    const cleanNama = namaUtang.trim();
    const cleanDate = tanggalJatuhTempo.trim();
    if (!cleanNama) {
      setError('Nama utang / pemberi pinjaman wajib diisi.');
      return;
    }
    if (!cleanDate) {
      setError('Tanggal jatuh tempo wajib diisi.');
      return;
    }

    setError('');
    setIsSaving(true);
    try {
      await onSave(debt.id, {
        namaUtang: cleanNama,
        angsuranPerBulan: parseMoneyDigits(angsuranText),
        tanggalJatuhTempo: cleanDate,
        status,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan perubahan utang.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#2b0b12]/40 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="debtEditModalTitle"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg bg-white border border-[#e7dfd8] rounded-[10px] overflow-hidden max-h-[90vh] flex flex-col">
        <div className="px-5 py-4 border-b border-[#e7dfd8] flex items-center justify-between gap-4 shrink-0">
          <h2 id="debtEditModalTitle" className="text-[15px] font-semibold text-[#1f1718]">
            Ubah Data Utang
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog ubah utang"
            className="w-8 h-8 rounded-md text-[#7a6c6d] hover:bg-[#f4eee9] hover:text-[#1f1718] inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-5 flex flex-col gap-4 overflow-y-auto">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="editNamaUtang" className="text-[13px] font-medium text-[#5c4f50]">
              Nama Utang / Pemberi Pinjaman
            </label>
            <input
              id="editNamaUtang"
              type="text"
              value={namaUtang}
              onChange={(e) => setNamaUtang(e.target.value)}
              maxLength={MAX_DEBT_NAME_LEN}
              placeholder="Contoh: KPR Bank, Cicilan Motor"
              className="w-full h-11 sm:h-10 px-3 bg-white border border-[#d6cbc4] rounded-lg text-sm text-[#1f1718] placeholder:text-[#9c8e8f] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="flex flex-col gap-1.5 min-w-0">
              <label htmlFor="editAngsuranUtang" className="text-[13px] font-medium text-[#5c4f50]">
                Angsuran / Bulan
              </label>
              <div className="relative flex items-center">
                <span
                  aria-hidden="true"
                  className="absolute left-3 font-mono text-[12.5px] font-medium text-[#7a6c6d] pointer-events-none select-none"
                >
                  Rp
                </span>
                <input
                  id="editAngsuranUtang"
                  type="text"
                  inputMode="numeric"
                  value={angsuranText}
                  onChange={(e) => setAngsuranText(formatMoneyDigits(e.target.value))}
                  placeholder="0"
                  autoComplete="off"
                  className="w-full h-11 sm:h-10 pl-9 pr-3 bg-white border border-[#d6cbc4] rounded-lg text-right font-mono tabular-nums text-sm text-[#1f1718] placeholder:text-[#9c8e8f] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5 min-w-0">
              <label htmlFor="editJatuhTempoUtang" className="text-[13px] font-medium text-[#5c4f50]">
                Tanggal Jatuh Tempo
              </label>
              <input
                id="editJatuhTempoUtang"
                type="date"
                value={tanggalJatuhTempo}
                onChange={(e) => setTanggalJatuhTempo(e.target.value)}
                className="w-full h-11 sm:h-10 px-3 bg-white border border-[#d6cbc4] rounded-lg text-[13.5px] font-mono tabular-nums text-[#1f1718] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <span id="editDebtStatusLabel" className="text-[13px] font-medium text-[#5c4f50]">
              Status
            </span>
            <div
              role="radiogroup"
              aria-labelledby="editDebtStatusLabel"
              className="grid grid-cols-2 gap-2"
            >
              {(['belum_lunas', 'lunas'] as const).map((opt) => {
                const selected = status === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setStatus(opt)}
                    className={`h-11 sm:h-10 px-3 rounded-lg border text-[13.5px] font-semibold cursor-pointer transition-colors ${
                      selected
                        ? opt === 'lunas'
                          ? 'bg-[#ecfdf3] border-[#15803d] text-[#15803d]'
                          : 'bg-[#fef2f2] border-[#c81e1e] text-[#c81e1e]'
                        : 'bg-white border-[#d6cbc4] text-[#5c4f50] hover:bg-[#faf6f3]'
                    }`}
                  >
                    {SETTLEMENT_STATUS_LABELS[opt]}
                  </button>
                );
              })}
            </div>
          </div>

          {error && (
            <p role="alert" className="text-sm font-medium text-[#c81e1e]">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#e7dfd8]">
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
