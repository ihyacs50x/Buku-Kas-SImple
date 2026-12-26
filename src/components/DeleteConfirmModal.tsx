import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { SHEET_META, TransactionWithBalance } from '../types/cashbook';
import {
  formatDateDisplay,
  formatRupiah,
  getRowWallet,
  getWalletShortLabel,
} from '../lib/format';

interface DeleteConfirmModalProps {
  transaction: TransactionWithBalance | null;
  onClose: () => void;
  onConfirm: (tx: TransactionWithBalance) => Promise<void>;
}

export function DeleteConfirmModal({
  transaction,
  onClose,
  onConfirm,
}: DeleteConfirmModalProps) {
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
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
  const wallet = getRowWallet(transaction);

  const handleConfirm = async () => {
    if (isDeleting) return;
    setIsDeleting(true);
    setError('');
    try {
      await onConfirm(transaction);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus transaksi.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#2b0b12]/40 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="deleteModalTitle"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md bg-white border border-[#e7dfd8] rounded-[10px] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#e7dfd8] flex items-center justify-between gap-4">
          <h2 id="deleteModalTitle" className="text-[15px] font-semibold text-[#1f1718]">
            Hapus Transaksi?
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup konfirmasi hapus"
            className="w-8 h-8 rounded-md text-[#7a6c6d] hover:bg-[#f4eee9] hover:text-[#1f1718] inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 flex flex-col gap-4">
          <p className="text-sm text-[#5c4f50] leading-relaxed">
            Catatan ini akan dihapus permanen dari <strong>{meta.label}</strong> dan saldo berjalan
            akan dihitung ulang otomatis.
          </p>

          <div className="rounded-lg bg-[#f4eee9] border border-[#e7dfd8] px-3.5 py-3 text-sm space-y-1">
            <div className="font-semibold text-[#1f1718] break-words">
              {transaction.keterangan}
            </div>
            <div className="text-xs text-[#5c4f50] font-mono tabular-nums flex flex-wrap gap-x-3 gap-y-1">
              <span>{formatDateDisplay(transaction.tanggal)}</span>
              {wallet && (
                <span className="font-sans text-[#7a6c6d]">
                  {getWalletShortLabel(wallet)}
                </span>
              )}
              {transaction.masuk > 0 && (
                <span className="text-[#15803d]">
                  Masuk {formatRupiah(transaction.masuk)}
                </span>
              )}
              {transaction.keluar > 0 && (
                <span className="text-[#c81e1e]">
                  Keluar {formatRupiah(transaction.keluar)}
                </span>
              )}
            </div>
          </div>

          {error && (
            <p role="alert" className="text-sm font-medium text-[#c81e1e]">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 rounded-lg border border-[#d6cbc4] bg-white text-[#4a3e3f] text-sm font-medium hover:bg-[#f4eee9] cursor-pointer whitespace-nowrap shrink-0"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={isDeleting}
              className="h-10 px-4 rounded-lg bg-[#c81e1e] text-white text-sm font-semibold hover:bg-[#991b1b] disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
            >
              {isDeleting ? 'Menghapus...' : 'Hapus Permanen'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
