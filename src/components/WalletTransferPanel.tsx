import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  History,
  Trash2,
  X,
} from 'lucide-react';
import {
  MAX_TRANSFER_NOTE_LEN,
  SheetKey,
  WalletKey,
  WalletTransferInput,
  WalletTransferRecord,
} from '../types/cashbook';
import {
  formatDateDisplay,
  formatMoneyDigits,
  formatRupiah,
  getTodayLocalISO,
  parseMoneyDigits,
} from '../lib/format';

interface WalletTransferPanelProps {
  sheet: SheetKey;
  bankSaldo: number;
  cashSaldo: number;
  transfers: WalletTransferRecord[];
  isLoading: boolean;
  onCreateTransfer: (input: WalletTransferInput) => Promise<void>;
  onDeleteTransfer: (transferId: string) => Promise<void>;
}

export function WalletTransferPanel({
  sheet,
  bankSaldo,
  cashSaldo,
  transfers,
  isLoading,
  onCreateTransfer,
  onDeleteTransfer,
}: WalletTransferPanelProps) {
  const isUsaha = sheet === 'kasUsaha';
  const scopeLabel = isUsaha ? 'Usaha' : 'Keluarga';
  const scopeLower = isUsaha ? 'usaha' : 'keluarga';

  const [showForm, setShowForm] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [fromWallet, setFromWallet] = useState<WalletKey>('bank');
  const [tanggal, setTanggal] = useState(() => getTodayLocalISO());
  const [amountText, setAmountText] = useState('');
  const [keterangan, setKeterangan] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const toWallet: WalletKey = fromWallet === 'bank' ? 'cash' : 'bank';
  const sourceBalance = fromWallet === 'bank' ? bankSaldo : cashSaldo;
  const targetBalance = toWallet === 'bank' ? bankSaldo : cashSaldo;
  const amountNum = parseMoneyDigits(amountText);
  const exceedsSource = amountNum > 0 && amountNum > sourceBalance;

  const sheetTransfers = useMemo(
    () =>
      transfers.filter(
        (tr) => (tr.sheet === 'kasUsaha' ? 'kasUsaha' : 'kasKeluarga') === sheet,
      ),
    [transfers, sheet],
  );

  const sortedTransfers = useMemo(() => {
    return [...sheetTransfers].sort((a, b) => {
      if (a.tanggal !== b.tanggal) {
        return a.tanggal > b.tanggal ? -1 : 1;
      }
      if (a.createdAtMs !== b.createdAtMs) {
        return b.createdAtMs - a.createdAtMs;
      }
      return b.id.localeCompare(a.id);
    });
  }, [sheetTransfers]);

  const handleDirectionChange = (nextFrom: WalletKey) => {
    setFromWallet(nextFrom);
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!tanggal) {
      setError('Tanggal pemindahan saldo wajib diisi.');
      return;
    }
    if (amountNum <= 0) {
      setError('Masukkan nominal pemindahan lebih dari Rp 0.');
      return;
    }

    setIsSubmitting(true);
    try {
      await onCreateTransfer({
        sheet,
        tanggal,
        fromWallet,
        toWallet,
        amount: amountNum,
        keterangan: keterangan.trim().slice(0, MAX_TRANSFER_NOTE_LEN),
      });
      setAmountText('');
      setKeterangan('');
      setShowForm(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal menyimpan pemindahan saldo.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async (transferId: string) => {
    setDeletingId(transferId);
    try {
      await onDeleteTransfer(transferId);
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <section
      aria-label={`Pindah Saldo ${scopeLabel}`}
      className="bg-white border border-[#e7dfd8] rounded-[10px] overflow-hidden"
    >
      <div className="px-4 sm:px-6 py-3.5 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <span
            aria-hidden="true"
            className="w-8 h-8 rounded-lg bg-[#faf1f3] border border-[#ead4d9] text-[#58111e] inline-flex items-center justify-center shrink-0 mt-0.5"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </span>
          <div className="flex flex-col gap-0.5 min-w-0">
            <h2 className="text-[14px] sm:text-[14.5px] font-semibold text-[#1f1718] leading-snug">
              Pindah Saldo {scopeLabel}
            </h2>
            <p className="text-[12.5px] text-[#7a6c6d] leading-snug">
              Geser uang antara Saldo Bank {scopeLabel} dan Saldo Cash {scopeLabel} tanpa menambah daftar transaksi {scopeLower}.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
          {!isLoading && sheetTransfers.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setShowHistory((prev) => !prev);
                setConfirmDeleteId(null);
              }}
              aria-expanded={showHistory}
              className={`h-9 px-3 flex-1 sm:flex-none rounded-lg border text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#6b1122]/20 ${
                showHistory
                  ? 'border-[#6b1122] bg-[#faf1f3] text-[#58111e]'
                  : 'border-[#d6cbc4] bg-white text-[#4a3e3f] hover:bg-[#f4eee9]'
              }`}
            >
              <History className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Riwayat ({sheetTransfers.length})</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setShowForm((prev) => !prev);
              setError('');
            }}
            aria-expanded={showForm}
            className={`h-9 px-3.5 flex-1 sm:flex-none rounded-lg text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#c9a86a]/50 ${
              showForm
                ? 'border border-[#d6cbc4] bg-white text-[#4a3e3f] hover:bg-[#f4eee9]'
                : 'bg-[#6b1122] text-white hover:bg-[#4f0c19]'
            }`}
          >
            {showForm ? (
              <>
                <X className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Tutup</span>
              </>
            ) : (
              <>
                <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Pindah Saldo</span>
              </>
            )}
          </button>
        </div>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="px-4 sm:px-6 pb-4 sm:pb-5 pt-3.5 border-t border-[#eee6df] bg-[#fcfaf8] flex flex-col gap-3.5"
        >
          <div className="flex flex-col gap-1.5">
            <span className="text-[12.5px] font-medium text-[#5c4f50]">
              Arah Pemindahan Saldo
            </span>
            <div
              role="radiogroup"
              aria-label={`Pilih arah pemindahan saldo ${scopeLower}`}
              className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 p-1 bg-[#f2ebe5] border border-[#e7dfd8] rounded-lg"
            >
              <button
                type="button"
                role="radio"
                aria-checked={fromWallet === 'bank'}
                onClick={() => handleDirectionChange('bank')}
                className={`min-h-[38px] px-3 py-1.5 rounded-[6px] border text-[13px] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#6b1122]/25 ${
                  fromWallet === 'bank'
                    ? 'bg-white text-[#58111e] border-[#dfd4cb] font-semibold shadow-xs'
                    : 'bg-transparent text-[#5c4f50] border-transparent font-medium hover:text-[#1f1718]'
                }`}
              >
                <span>Bank {scopeLabel}</span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Cash {scopeLabel}</span>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={fromWallet === 'cash'}
                onClick={() => handleDirectionChange('cash')}
                className={`min-h-[38px] px-3 py-1.5 rounded-[6px] border text-[13px] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#6b1122]/25 ${
                  fromWallet === 'cash'
                    ? 'bg-white text-[#58111e] border-[#dfd4cb] font-semibold shadow-xs'
                    : 'bg-transparent text-[#5c4f50] border-transparent font-medium hover:text-[#1f1718]'
                }`}
              >
                <span>Cash {scopeLabel}</span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Bank {scopeLabel}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="transferDateInput"
                className="text-[12.5px] font-medium text-[#5c4f50]"
              >
                Tanggal
              </label>
              <input
                id="transferDateInput"
                type="date"
                value={tanggal}
                onChange={(e) => setTanggal(e.target.value)}
                required
                className="w-full h-10 px-3 bg-white border border-[#d6cbc4] rounded-lg text-sm text-[#1f1718] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="transferAmountInput"
                className="text-[12.5px] font-medium text-[#5c4f50]"
              >
                Nominal Pemindahan
              </label>
              <div className="relative flex items-center">
                <span
                  aria-hidden="true"
                  className="absolute left-3 font-mono text-[12.5px] font-medium text-[#7a6c6d] pointer-events-none select-none"
                >
                  Rp
                </span>
                <input
                  id="transferAmountInput"
                  type="text"
                  inputMode="numeric"
                  value={amountText}
                  onChange={(e) => {
                    setAmountText(formatMoneyDigits(e.target.value));
                    if (error) setError('');
                  }}
                  placeholder="0"
                  autoComplete="off"
                  className="w-full h-10 pl-9 pr-3 bg-white border border-[#d6cbc4] rounded-lg text-right font-mono tabular-nums text-sm text-[#1f1718] placeholder:text-[#9c8e8f] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5 sm:col-span-2 lg:col-span-1">
              <label
                htmlFor="transferNoteInput"
                className="text-[12.5px] font-medium text-[#5c4f50]"
              >
                Catatan <span className="text-[#8e7f80] font-normal">(opsional)</span>
              </label>
              <input
                id="transferNoteInput"
                type="text"
                maxLength={MAX_TRANSFER_NOTE_LEN}
                value={keterangan}
                onChange={(e) => setKeterangan(e.target.value)}
                placeholder={
                  fromWallet === 'bank'
                    ? 'Contoh: Tarik tunai ATM'
                    : 'Contoh: Setor tunai ke bank'
                }
                className="w-full h-10 px-3 bg-white border border-[#d6cbc4] rounded-lg text-sm text-[#1f1718] placeholder:text-[#9c8e8f] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15"
              />
            </div>
          </div>

          <div className="text-[12.5px] text-[#5c4f50] bg-[#f4eee9] border border-[#e7dfd8] rounded-lg px-3.5 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>
              Sumber ({fromWallet === 'bank' ? 'Bank' : 'Cash'}):{' '}
              <strong className="font-mono tabular-nums text-[#1f1718]">
                {formatRupiah(sourceBalance)}
              </strong>
              {amountNum > 0 && (
                <>
                  {' → '}
                  <strong
                    className={`font-mono tabular-nums ${
                      sourceBalance - amountNum < 0 ? 'text-[#c81e1e]' : 'text-[#58111e]'
                    }`}
                  >
                    {formatRupiah(sourceBalance - amountNum)}
                  </strong>
                </>
              )}
            </span>
            <span>
              Tujuan ({toWallet === 'bank' ? 'Bank' : 'Cash'}):{' '}
              <strong className="font-mono tabular-nums text-[#1f1718]">
                {formatRupiah(targetBalance)}
              </strong>
              {amountNum > 0 && (
                <>
                  {' → '}
                  <strong className="font-mono tabular-nums text-[#15803d]">
                    {formatRupiah(targetBalance + amountNum)}
                  </strong>
                </>
              )}
            </span>
          </div>

          {exceedsSource && (
            <p className="text-[12.5px] text-[#92400e] font-medium">
              Nominal melebihi saldo {fromWallet === 'bank' ? 'Bank' : 'Cash'} saat ini.
              Pemindahan tetap bisa disimpan jika Anda sedang menyesuaikan saldo.
            </p>
          )}

          {error && (
            <p role="alert" className="text-[13px] text-[#c81e1e] font-medium">
              {error}
            </p>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
            <span className="text-[12px] text-[#7a6c6d]">
              Total Saldo {scopeLabel} tidak berubah dan daftar transaksi {scopeLower} tidak terpengaruh.
            </span>
            <button
              type="submit"
              disabled={isSubmitting}
              className="h-10 px-4 w-full sm:w-auto rounded-lg bg-[#6b1122] text-white text-[13.5px] font-semibold hover:bg-[#4f0c19] disabled:opacity-60 inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#c9a86a]/50"
            >
              <ArrowLeftRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{isSubmitting ? 'Memindahkan...' : 'Pindahkan Saldo'}</span>
            </button>
          </div>
        </form>
      )}

      {showHistory && sheetTransfers.length > 0 && (
        <div className="border-t border-[#eee6df] px-4 sm:px-6 py-3.5 bg-[#faf7f5]">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <h3 className="text-[13px] font-semibold text-[#3a2f30]">
              Riwayat Pindah Saldo {scopeLabel} (Terpisah dari Daftar Transaksi)
            </h3>
          </div>
          <div className="divide-y divide-[#eee6df] border border-[#e7dfd8] rounded-lg bg-white overflow-hidden">
            {sortedTransfers.map((tr) => {
              const fromLabel = tr.fromWallet === 'bank' ? 'Bank' : 'Cash';
              const toLabel = tr.toWallet === 'bank' ? 'Bank' : 'Cash';
              const isConfirming = confirmDeleteId === tr.id;
              const isDeleting = deletingId === tr.id;

              return (
                <div
                  key={tr.id}
                  className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px]">
                      <span className="font-medium text-[#7a6c6d] tabular-nums">
                        {formatDateDisplay(tr.tanggal)}
                      </span>
                      <span className="font-semibold text-[#58111e] inline-flex items-center gap-1">
                        <span>{fromLabel}</span>
                        <ArrowRight className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>{toLabel}</span>
                      </span>
                    </div>
                    {tr.keterangan && (
                      <span className="text-[12.5px] text-[#5c4f50] break-words">
                        {tr.keterangan}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <span className="font-mono tabular-nums text-[13.5px] font-semibold text-[#1f1718]">
                      {formatRupiah(tr.amount)}
                    </span>

                    {isConfirming ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={() => handleConfirmDelete(tr.id)}
                          className="h-7 px-2.5 rounded-md bg-[#c81e1e] text-white text-[11.5px] font-semibold hover:bg-[#991b1b] disabled:opacity-60 cursor-pointer"
                        >
                          {isDeleting ? 'Menghapus...' : 'Hapus'}
                        </button>
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={() => setConfirmDeleteId(null)}
                          className="h-7 px-2 rounded-md border border-[#d6cbc4] bg-white text-[#4a3e3f] text-[11.5px] font-medium hover:bg-[#f4eee9] cursor-pointer"
                        >
                          Batal
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(tr.id)}
                        aria-label={`Hapus pemindahan saldo ${fromLabel} ke ${toLabel} ${formatRupiah(tr.amount)}`}
                        className="w-8 h-8 rounded-md text-[#7a6c6d] hover:bg-[#fef2f2] hover:text-[#c81e1e] inline-flex items-center justify-center cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
