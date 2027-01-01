import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { AssetRecord } from '../types/cashbook';
import {
  formatDateDisplay,
  formatReturnPct,
  formatRupiah,
  formatSignedRupiah,
  getAssetPeriodLabel,
  getNilaiInvestasi,
  getSignedImbalHasil,
  normalizeAssetReturnType,
} from '../lib/format';

interface AssetDeleteConfirmModalProps {
  asset: AssetRecord | null;
  onClose: () => void;
  onConfirm: (asset: AssetRecord) => Promise<void>;
}

export function AssetDeleteConfirmModal({
  asset,
  onClose,
  onConfirm,
}: AssetDeleteConfirmModalProps) {
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setError('');
  }, [asset]);

  useEffect(() => {
    if (!asset) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [asset, onClose]);

  if (!asset) return null;

  const handleConfirm = async () => {
    if (isDeleting) return;
    setIsDeleting(true);
    setError('');
    try {
      await onConfirm(asset);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus data aset.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#2b0b12]/40 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="assetDeleteModalTitle"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md bg-white border border-[#e7dfd8] rounded-[10px] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#e7dfd8] flex items-center justify-between gap-4">
          <h2 id="assetDeleteModalTitle" className="text-[15px] font-semibold text-[#1f1718]">
            Hapus Data Aset?
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup konfirmasi hapus aset"
            className="w-8 h-8 rounded-md text-[#7a6c6d] hover:bg-[#f4eee9] hover:text-[#1f1718] inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 flex flex-col gap-4">
          <p className="text-sm text-[#5c4f50] leading-relaxed">
            Aset ini akan dihapus permanen dari <strong>Neraca Aset</strong> dan total nilai investasi
            akan dihitung ulang otomatis.
          </p>

          <div className="rounded-lg bg-[#f4eee9] border border-[#e7dfd8] px-3.5 py-3 text-sm space-y-1.5">
            <div className="font-semibold text-[#1f1718] break-words">
              {asset.jenisAset}
            </div>
            <div className="text-[13px] text-[#5c4f50] break-words">
              {asset.lokasiProduk}
            </div>
            <div className="text-xs text-[#5c4f50] font-mono tabular-nums flex flex-wrap gap-x-3 gap-y-1 pt-0.5">
              <span className="font-medium text-[#1f1718]">
                Modal: {formatRupiah(asset.nilaiPokok)}
              </span>
              {((Number(asset.imbalHasil) || 0) > 0 || (Number(asset.imbalHasilPct) || 0) > 0) && (
                <span
                  className={`font-semibold ${
                    normalizeAssetReturnType(asset.imbalHasilTipe) === 'rugi'
                      ? 'text-[#c81e1e]'
                      : 'text-[#15803d]'
                  }`}
                >
                  {formatSignedRupiah(getSignedImbalHasil(asset))}
                  {(Number(asset.imbalHasilPct) || 0) > 0
                    ? ` (${formatReturnPct(Number(asset.imbalHasilPct) || 0)})`
                    : ''}
                  {' · '}
                  {getAssetPeriodLabel(asset.imbalHasilPeriode)}
                </span>
              )}
              <span className="font-semibold text-[#58111e]">
                Nilai Investasi: {formatRupiah(getNilaiInvestasi(asset))}
              </span>
            </div>
            <div className="text-xs text-[#7a6c6d] font-mono tabular-nums flex flex-wrap gap-x-3 gap-y-0.5">
              <span>Beli: {formatDateDisplay(asset.tanggalBeli)}</span>
              {asset.tanggalJatuhTempo && (
                <span>Jatuh tempo: {formatDateDisplay(asset.tanggalJatuhTempo)}</span>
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
