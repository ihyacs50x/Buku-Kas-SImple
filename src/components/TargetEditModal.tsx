import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  MAX_TARGET_NAME_LEN,
  TargetInput,
  TargetRecord,
} from '../types/cashbook';
import {
  formatMoneyDigits,
  formatRupiah,
  parseMoneyDigits,
} from '../lib/format';

interface TargetEditModalProps {
  target: TargetRecord | null;
  onClose: () => void;
  onSave: (targetId: string, input: TargetInput) => Promise<void>;
}

export function TargetEditModal({ target, onClose, onSave }: TargetEditModalProps) {
  const [namaTarget, setNamaTarget] = useState('');
  const [kebutuhanText, setKebutuhanText] = useState('');
  const [pencapaianText, setPencapaianText] = useState('');
  const [targetWaktu, setTargetWaktu] = useState('');
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!target) return;
    setNamaTarget(target.namaTarget);
    setKebutuhanText(
      target.kebutuhanDana > 0 ? formatMoneyDigits(String(target.kebutuhanDana)) : '0',
    );
    setPencapaianText(
      target.pencapaianSaatIni > 0 ? formatMoneyDigits(String(target.pencapaianSaatIni)) : '0',
    );
    setTargetWaktu(target.targetWaktu || '');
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

  const kebutuhanVal = parseMoneyDigits(kebutuhanText);
  const pencapaianVal = parseMoneyDigits(pencapaianText);
  const kekuranganVal = Math.max(0, kebutuhanVal - pencapaianVal);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    const cleanNama = namaTarget.trim();
    const cleanDate = targetWaktu.trim();

    if (!cleanNama) {
      setError('Nama target wajib diisi.');
      return;
    }

    setError('');
    setIsSaving(true);
    try {
      await onSave(target.id, {
        namaTarget: cleanNama,
        kebutuhanDana: kebutuhanVal,
        pencapaianSaatIni: pencapaianVal,
        targetWaktu: cleanDate || null,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan perubahan target.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#2b0b12]/40 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="targetEditModalTitle"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg bg-white border border-[#e7dfd8] rounded-[10px] overflow-hidden max-h-[90vh] flex flex-col">
        <div className="px-5 py-4 border-b border-[#e7dfd8] flex items-center justify-between gap-4 shrink-0">
          <h2 id="targetEditModalTitle" className="text-[15px] font-semibold text-[#1f1718]">
            Ubah Data Target
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog edit target"
            className="w-8 h-8 rounded-md text-[#7a6c6d] hover:bg-[#f4eee9] hover:text-[#1f1718] inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-5 flex flex-col gap-4 overflow-y-auto">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="editNamaTarget" className="text-[13px] font-medium text-[#5c4f50]">
              Nama Target
            </label>
            <input
              id="editNamaTarget"
              type="text"
              value={namaTarget}
              onChange={(e) => setNamaTarget(e.target.value)}
              maxLength={MAX_TARGET_NAME_LEN}
              placeholder="Contoh: Dana Pendidikan Anak, Renovasi Rumah, Umrah"
              className="w-full h-11 sm:h-10 px-3 bg-white border border-[#d6cbc4] rounded-lg text-sm text-[#1f1718] placeholder:text-[#9c8e8f] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="flex flex-col gap-1.5 min-w-0">
              <label htmlFor="editKebutuhanDana" className="text-[13px] font-medium text-[#5c4f50]">
                Kebutuhan Dana
              </label>
              <div className="relative flex items-center">
                <span
                  aria-hidden="true"
                  className="absolute left-3 font-mono text-[12.5px] font-medium text-[#7a6c6d] pointer-events-none select-none"
                >
                  Rp
                </span>
                <input
                  id="editKebutuhanDana"
                  type="text"
                  inputMode="numeric"
                  value={kebutuhanText}
                  onChange={(e) => setKebutuhanText(formatMoneyDigits(e.target.value))}
                  placeholder="0"
                  autoComplete="off"
                  className="w-full h-11 sm:h-10 pl-9 pr-3 bg-white border border-[#d6cbc4] rounded-lg text-right font-mono tabular-nums text-sm text-[#1f1718] placeholder:text-[#9c8e8f] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5 min-w-0">
              <label
                htmlFor="editPencapaianSaatIni"
                className="text-[13px] font-medium text-[#5c4f50]"
              >
                Pencapaian Saat Ini
              </label>
              <div className="relative flex items-center">
                <span
                  aria-hidden="true"
                  className="absolute left-3 font-mono text-[12.5px] font-medium text-[#7a6c6d] pointer-events-none select-none"
                >
                  Rp
                </span>
                <input
                  id="editPencapaianSaatIni"
                  type="text"
                  inputMode="numeric"
                  value={pencapaianText}
                  onChange={(e) => setPencapaianText(formatMoneyDigits(e.target.value))}
                  placeholder="0"
                  autoComplete="off"
                  className="w-full h-11 sm:h-10 pl-9 pr-3 bg-white border border-[#d6cbc4] rounded-lg text-right font-mono tabular-nums text-sm text-[#1f1718] placeholder:text-[#9c8e8f] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-lg bg-[#f4eee9] border border-[#e7dfd8] px-3.5 py-2.5 text-[13px]">
            <span className="text-[#5c4f50] font-medium">Kekurangan (otomatis)</span>
            <strong
              className={`font-mono tabular-nums font-semibold ${
                kekuranganVal > 0 ? 'text-[#c81e1e]' : 'text-[#15803d]'
              }`}
            >
              {kekuranganVal > 0
                ? formatRupiah(kekuranganVal)
                : kebutuhanVal > 0
                  ? 'Tercapai'
                  : 'Rp 0'}
            </strong>
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="editTargetWaktu" className="text-[13px] font-medium text-[#5c4f50]">
                Target Waktu
              </label>
              {targetWaktu && (
                <button
                  type="button"
                  onClick={() => setTargetWaktu('')}
                  className="text-[12px] font-medium text-[#6b1122] hover:underline cursor-pointer"
                >
                  Kosongkan
                </button>
              )}
            </div>
            <input
              id="editTargetWaktu"
              type="date"
              value={targetWaktu}
              onChange={(e) => setTargetWaktu(e.target.value)}
              className="w-full h-11 sm:h-10 px-3 bg-white border border-[#d6cbc4] rounded-lg text-[13.5px] font-mono tabular-nums text-[#1f1718] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15"
            />
            <span className="text-[12px] text-[#7a6c6d]">Opsional</span>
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
