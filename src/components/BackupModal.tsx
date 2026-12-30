import React, { useEffect, useRef, useState } from 'react';
import { Download, Upload, X } from 'lucide-react';
import {
  AllocationRatios,
  AssetRecord,
  BackupPayloadV1,
  DebtRecord,
  ReceivableRecord,
  TargetRecord,
  TransactionRecord,
  WalletTransferRecord,
} from '../types/cashbook';
import {
  downloadBackupFile,
  parseBackupJson,
  ParsedBackupPreview,
} from '../lib/backupJson';

interface BackupModalProps {
  open: boolean;
  transactions: TransactionRecord[];
  assets: AssetRecord[];
  targets: TargetRecord[];
  debts: DebtRecord[];
  receivables: ReceivableRecord[];
  walletTransfers: WalletTransferRecord[];
  allocation: AllocationRatios;
  onClose: () => void;
  onImport: (
    payload: BackupPayloadV1,
    mode: 'merge' | 'replace',
  ) => Promise<{
    imported: number;
    deleted: number;
    importedAssets: number;
    deletedAssets: number;
    importedTargets: number;
    deletedTargets: number;
    importedDebts: number;
    deletedDebts: number;
    importedReceivables: number;
    deletedReceivables: number;
    importedTransfers: number;
    deletedTransfers: number;
  }>;
}

export function BackupModal({
  open,
  transactions,
  assets,
  targets,
  debts,
  receivables,
  walletTransfers,
  allocation,
  onClose,
  onImport,
}: BackupModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<ParsedBackupPreview | null>(null);
  const [selectedFileName, setSelectedFileName] = useState('');
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [isImporting, setIsImporting] = useState(false);
  const [status, setStatus] = useState<{ text: string; type: '' | 'error' | 'success' }>({
    text: '',
    type: '',
  });

  useEffect(() => {
    if (!open) {
      setPreview(null);
      setSelectedFileName('');
      setImportMode('merge');
      setStatus({ text: '', type: '' });
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleExport = () => {
    try {
      const fileName = downloadBackupFile(
        transactions,
        allocation,
        assets,
        targets,
        debts,
        receivables,
        walletTransfers,
      );
      setStatus({
        text: `Salinan data berhasil diunduh: ${fileName} (${transactions.length} transaksi, ${walletTransfers.length} pindah saldo, ${assets.length} aset, ${targets.length} target, ${debts.length} utang, ${receivables.length} piutang).`,
        type: 'success',
      });
    } catch (err) {
      setStatus({
        text: err instanceof Error ? err.message : 'Gagal menyimpan salinan data.',
        type: 'error',
      });
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFileName(file.name);
    setStatus({ text: '', type: '' });

    try {
      const text = await file.text();
      const parsed = parseBackupJson(text);
      setPreview(parsed);
      if (!parsed.valid) {
        setStatus({ text: parsed.error, type: 'error' });
      }
    } catch {
      setPreview(null);
      setStatus({ text: 'Tidak dapat membaca file yang dipilih.', type: 'error' });
    } finally {
      e.target.value = '';
    }
  };

  const handleExecuteImport = async () => {
    if (!preview || !preview.valid || !preview.payload || isImporting) return;
    setIsImporting(true);
    setStatus({ text: 'Memproses pemulihan data...', type: '' });

    try {
      const result = await onImport(preview.payload, importMode);
      const extras: string[] = [];
      if (preview.hasAssetsSection || result.importedAssets > 0) {
        extras.push(`${result.importedAssets} aset`);
      }
      if (preview.hasTargetsSection || result.importedTargets > 0) {
        extras.push(`${result.importedTargets} target`);
      }
      if (preview.hasDebtsSection || result.importedDebts > 0) {
        extras.push(`${result.importedDebts} utang`);
      }
      if (preview.hasReceivablesSection || result.importedReceivables > 0) {
        extras.push(`${result.importedReceivables} piutang`);
      }
      if (preview.hasTransfersSection || result.importedTransfers > 0) {
        extras.push(`${result.importedTransfers} pindah saldo`);
      }
      const extraNote = extras.length > 0 ? `, ${extras.join(', ')}` : '';
      const deletedExtras: string[] = [];
      if (preview.hasAssetsSection) {
        deletedExtras.push(`${result.deletedAssets} aset lama dihapus`);
      }
      if (preview.hasTargetsSection) {
        deletedExtras.push(`${result.deletedTargets} target lama dihapus`);
      }
      if (preview.hasDebtsSection) {
        deletedExtras.push(`${result.deletedDebts} utang lama dihapus`);
      }
      if (preview.hasReceivablesSection) {
        deletedExtras.push(`${result.deletedReceivables} piutang lama dihapus`);
      }
      if (preview.hasTransfersSection) {
        deletedExtras.push(`${result.deletedTransfers} pindah saldo lama dihapus`);
      }
      const desc =
        importMode === 'replace'
          ? `Berhasil mengganti data (${result.deleted} transaksi lama dihapus${
              deletedExtras.length > 0 ? `, ${deletedExtras.join(', ')}` : ''
            }; ${result.imported} transaksi${extraNote} dipulihkan).`
          : `Berhasil menggabungkan ${result.imported} transaksi${extraNote} ke akun Anda.`;
      setStatus({ text: desc, type: 'success' });
      setPreview(null);
      setSelectedFileName('');
    } catch (err) {
      setStatus({
        text: err instanceof Error ? err.message : 'Gagal memulihkan salinan data.',
        type: 'error',
      });
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#2b0b12]/40 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="backupModalTitle"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg bg-white border border-[#e7dfd8] rounded-[10px] overflow-hidden max-h-[90vh] flex flex-col">
        <div className="px-5 py-4 border-b border-[#e7dfd8] flex items-center justify-between gap-4 shrink-0">
          <h2 id="backupModalTitle" className="text-[15px] font-semibold text-[#1f1718]">
            Cadangan &amp; Pulihkan Data
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog cadangan"
            className="w-8 h-8 rounded-md text-[#7a6c6d] hover:bg-[#f4eee9] hover:text-[#1f1718] inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 flex flex-col gap-5 overflow-y-auto">
          {/* Export section */}
          <div className="flex flex-col gap-2.5">
            <h3 className="text-sm font-semibold text-[#1f1718]">Simpan Salinan Data</h3>
            <p className="text-[13.5px] text-[#5c4f50] leading-relaxed">
              Unduh salinan seluruh transaksi Kas Keluarga, Kas Usaha ({transactions.length} baris),
              pindah saldo ({walletTransfers.length} catatan), Neraca Aset ({assets.length} aset),
              Target ({targets.length} target), Utang ({debts.length} catatan), Piutang (
              {receivables.length} catatan), dan pengaturan persentase ({allocation.donatesPct}/
              {allocation.investsPct}/{allocation.wantsPct}/{allocation.needsPct}) ke perangkat Anda.
            </p>
            <div>
              <button
                type="button"
                onClick={handleExport}
                className="h-10 px-4 w-full sm:w-auto rounded-lg bg-[#6b1122] text-white text-sm font-semibold hover:bg-[#4f0c19] inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#c9a86a]/50"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Unduh Salinan Data</span>
              </button>
            </div>
          </div>

          <div className="border-t border-[#e7dfd8] pt-5 flex flex-col gap-3">
            <h3 className="text-sm font-semibold text-[#1f1718]">Pulihkan dari Salinan</h3>
            <p className="text-[13.5px] text-[#5c4f50] leading-relaxed">
              Pilih file cadangan yang pernah Anda simpan sebelumnya untuk memulihkan atau
              menggabungkan catatan ke akun Anda.
            </p>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileChange}
              className="hidden"
            />

            <div className="flex items-center gap-3 flex-wrap">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isImporting}
                className="h-10 px-4 w-full sm:w-auto rounded-lg border border-[#d6cbc4] bg-white text-[#3a2f30] text-sm font-medium hover:bg-[#f4eee9] disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Upload className="w-4 h-4" aria-hidden="true" />
                <span>Pilih File Cadangan</span>
              </button>
              {selectedFileName && (
                <span className="text-xs text-[#7a6c6d] truncate max-w-[260px]">
                  {selectedFileName}
                </span>
              )}
            </div>

            {preview && preview.valid && (
              <div className="rounded-lg bg-[#f4eee9] border border-[#e7dfd8] p-3.5 flex flex-col gap-3 text-[13px]">
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-[#4a3e3f]">
                  <span>
                    Valid: <strong className="font-mono tabular-nums text-[#1f1718]">{preview.validCount}</strong>
                  </span>
                  <span>
                    Keluarga: <strong className="font-mono tabular-nums text-[#1f1718]">{preview.kasKeluargaCount}</strong>
                  </span>
                  <span>
                    Usaha: <strong className="font-mono tabular-nums text-[#1f1718]">{preview.kasUsahaCount}</strong>
                  </span>
                  {preview.hasAssetsSection && (
                    <span>
                      Aset: <strong className="font-mono tabular-nums text-[#1f1718]">{preview.assetValidCount}</strong>
                    </span>
                  )}
                  {preview.hasTargetsSection && (
                    <span>
                      Target: <strong className="font-mono tabular-nums text-[#1f1718]">{preview.targetValidCount}</strong>
                    </span>
                  )}
                  {preview.hasDebtsSection && (
                    <span>
                      Utang: <strong className="font-mono tabular-nums text-[#1f1718]">{preview.debtValidCount}</strong>
                    </span>
                  )}
                  {preview.hasReceivablesSection && (
                    <span>
                      Piutang: <strong className="font-mono tabular-nums text-[#1f1718]">{preview.receivableValidCount}</strong>
                    </span>
                  )}
                  {preview.hasTransfersSection && (
                    <span>
                      Pindah Saldo: <strong className="font-mono tabular-nums text-[#1f1718]">{preview.transferValidCount}</strong>
                    </span>
                  )}
                  {(preview.skippedCount > 0 ||
                    preview.assetSkippedCount > 0 ||
                    preview.targetSkippedCount > 0 ||
                    preview.debtSkippedCount > 0 ||
                    preview.receivableSkippedCount > 0 ||
                    preview.transferSkippedCount > 0) && (
                    <span className="text-[#c81e1e]">
                      Dilewati:{' '}
                      <strong className="font-mono tabular-nums">
                        {preview.skippedCount +
                          preview.assetSkippedCount +
                          preview.targetSkippedCount +
                          preview.debtSkippedCount +
                          preview.receivableSkippedCount +
                          preview.transferSkippedCount}
                      </strong>
                    </span>
                  )}
                </div>

                {preview.skippedReasons.length > 0 && (
                  <ul className="list-disc pl-4 text-xs text-[#991b1b] space-y-0.5">
                    {preview.skippedReasons.map((reason, idx) => (
                      <li key={idx}>{reason}</li>
                    ))}
                  </ul>
                )}

                <div className="flex flex-col gap-2 pt-2 border-t border-[#e7dfd8]">
                  <label className="flex items-start gap-2 cursor-pointer text-[#4a3e3f]">
                    <input
                      type="radio"
                      name="importMode"
                      value="merge"
                      checked={importMode === 'merge'}
                      onChange={() => setImportMode('merge')}
                      className="mt-1 accent-[#6b1122]"
                    />
                    <span>
                      <strong>Gabungkan</strong> — Tambahkan catatan dari file tanpa menghapus data saat ini.
                    </span>
                  </label>
                  <label className="flex items-start gap-2 cursor-pointer text-[#4a3e3f]">
                    <input
                      type="radio"
                      name="importMode"
                      value="replace"
                      checked={importMode === 'replace'}
                      onChange={() => setImportMode('replace')}
                      className="mt-1 accent-[#c81e1e]"
                    />
                    <span>
                      <strong>Ganti semua data</strong> —{' '}
                      {(() => {
                        const sections = [
                          { label: 'Pindah Saldo', included: preview.hasTransfersSection },
                          { label: 'Neraca Aset', included: preview.hasAssetsSection },
                          { label: 'Target', included: preview.hasTargetsSection },
                          { label: 'Utang', included: preview.hasDebtsSection },
                          { label: 'Piutang', included: preview.hasReceivablesSection },
                        ];
                        const included = sections.filter((s) => s.included).map((s) => s.label);
                        const missing = sections.filter((s) => !s.included).map((s) => s.label);
                        const parts: string[] = [];
                        if (included.length > 0) parts.push(`termasuk ${included.join(', ')}`);
                        if (missing.length > 0) {
                          parts.push(`${missing.join(', ')} tetap aman karena tidak ada di file ini`);
                        }
                        return `Hapus seluruh transaksi lama di akun ini (${parts.join('; ')}) lalu ganti dengan isi file.`;
                      })()}
                    </span>
                  </label>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setPreview(null);
                      setSelectedFileName('');
                    }}
                    className="h-9 px-3 rounded-lg border border-[#d6cbc4] bg-white text-[#4a3e3f] text-[13px] font-medium hover:bg-[#faf6f3] cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={handleExecuteImport}
                    disabled={
                      isImporting ||
                      (preview.validCount === 0 &&
                        preview.assetValidCount === 0 &&
                        preview.targetValidCount === 0 &&
                        preview.debtValidCount === 0 &&
                        preview.receivableValidCount === 0 &&
                        preview.transferValidCount === 0)
                    }
                    className={`h-9 px-4 rounded-lg text-white text-[13px] font-semibold disabled:opacity-50 cursor-pointer ${
                      importMode === 'replace'
                        ? 'bg-[#c81e1e] hover:bg-[#991b1b]'
                        : 'bg-[#6b1122] hover:bg-[#4f0c19]'
                    }`}
                  >
                    {isImporting
                      ? 'Memproses...'
                      : importMode === 'replace'
                        ? 'Ganti & Pulihkan'
                        : 'Pulihkan Sekarang'}
                  </button>
                </div>
              </div>
            )}
          </div>

          {status.text && (
            <p
              role="status"
              aria-live="polite"
              className={`text-[13.5px] font-medium ${
                status.type === 'error'
                  ? 'text-[#c81e1e]'
                  : status.type === 'success'
                    ? 'text-[#15803d]'
                    : 'text-[#5c4f50]'
              }`}
            >
              {status.text}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
