import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { TargetRecord } from '../types/cashbook';
import { formatDateDisplay, formatRupiah } from '../lib/format';

interface TargetDeleteConfirmModalProps {
  target: TargetRecord | null;
  onClose: () => void;
  onConfirm: (target: TargetRecord) => Promise<void>;
}

export function TargetDeleteConfirmModal({
  target,
  onClose,
  onConfirm,
}: TargetDeleteConfirmModalProps) {
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setError('');
  }, [target]);

  useEffect(() => {
    if (!target) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [target, onClose]);

  if (!target) return null;

  const kekurangan = Math.max(0, target.kebutuhanDana - target.pencapaianSaatIni);

  const handleConfirm = async () => {
    if (isDeleting) return;
    setIsDeleting(true);
    setError('');
    try {
      await onConfirm(target);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus data target.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#2b0b12]/40 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="targetDeleteModalTitle"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md bg-white border border-[#e7dfd8] rounded-[10px] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#e7dfd8] flex items-center justify-between gap-4">
          <h2 id="targetDeleteModalTitle" className="text-[15px] font-semibold text-[#1f1718]">
            Hapus Data Target?
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup konfirmasi hapus target"
            className="w-8 h-8 rounded-md text-[#7a6c6d] hover:bg-[#f4eee9] hover:text-[#1f1718] inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 flex flex-col gap-4">
          <p className="text-sm text-[#5c4f50] leading-relaxed">
            Target ini akan dihapus permanen dari tab <strong>Target</strong> dan ringkasan
            kebutuhan dana akan diperbarui otomatis.
          </p>

          <div className="rounded-lg bg-[#f4eee9] border border-[#e7dfd8] px-3.5 py-3 text-sm space-y-1">
            <div className="font-semibold text-[#1f1718] break-words">
              {target.namaTarget}
            </div>
            <div className="text-xs text-[#5c4f50] font-mono tabular-nums flex flex-wrap gap-x-3 gap-y-1 pt-0.5">
              <span>Kebutuhan: {formatRupiah(target.kebutuhanDana)}</span>
              <span className="text-[#15803d]">
                Tercapai: {formatRupiah(target.pencapaianSaatIni)}
              </span>
              <span className={kekurangan > 0 ? 'text-[#c81e1e]' : 'text-[#15803d]'}>
                {kekurangan > 0 ? `Kurang: ${formatRupiah(kekurangan)}` : 'Tercapai'}
              </span>
              {target.targetWaktu && (
                <span className="font-sans text-[#7a6c6d]">
                  Target: {formatDateDisplay(target.targetWaktu)}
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
