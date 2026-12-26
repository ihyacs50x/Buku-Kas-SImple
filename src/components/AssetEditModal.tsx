import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  AssetInput,
  AssetRecord,
  MAX_ASSET_LOCATION_LEN,
  MAX_ASSET_TYPE_LEN,
} from '../types/cashbook';
import { formatMoneyDigits, parseMoneyDigits } from '../lib/format';

interface AssetEditModalProps {
  asset: AssetRecord | null;
  onClose: () => void;
  onSave: (assetId: string, input: AssetInput) => Promise<void>;
}

export function AssetEditModal({ asset, onClose, onSave }: AssetEditModalProps) {
  const [jenisAset, setJenisAset] = useState('');
  const [lokasiProduk, setLokasiProduk] = useState('');
  const [nilaiText, setNilaiText] = useState('');
  const [tanggalBeli, setTanggalBeli] = useState('');
  const [tanggalJatuhTempo, setTanggalJatuhTempo] = useState('');
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!asset) return;
    setJenisAset(asset.jenisAset);
    setLokasiProduk(asset.lokasiProduk);
    setNilaiText(asset.nilaiPokok > 0 ? formatMoneyDigits(String(asset.nilaiPokok)) : '0');
    setTanggalBeli(asset.tanggalBeli);
    setTanggalJatuhTempo(asset.tanggalJatuhTempo || '');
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    const cleanJenis = jenisAset.trim();
    const cleanLokasi = lokasiProduk.trim();
    const cleanBeli = tanggalBeli.trim();
    const cleanDue = tanggalJatuhTempo.trim();
    const nilaiPokok = parseMoneyDigits(nilaiText);

    if (!cleanJenis) {
      setError('Jenis aset wajib diisi.');
      return;
    }
    if (!cleanLokasi) {
      setError('Lokasi / Produk wajib diisi.');
      return;
    }
    if (!cleanBeli) {
      setError('Tanggal beli wajib diisi.');
      return;
    }

    setError('');
    setIsSaving(true);
    try {
      await onSave(asset.id, {
        jenisAset: cleanJenis,
        lokasiProduk: cleanLokasi,
        nilaiPokok,
        tanggalBeli: cleanBeli,
        tanggalJatuhTempo: cleanDue || null,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan perubahan aset.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#2b0b12]/40 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="assetEditModalTitle"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg bg-white border border-[#e7dfd8] rounded-[10px] overflow-hidden max-h-[90vh] flex flex-col">
        <div className="px-5 py-4 border-b border-[#e7dfd8] flex items-center justify-between gap-4 shrink-0">
          <h2 id="assetEditModalTitle" className="text-[15px] font-semibold text-[#1f1718]">
            Ubah Data Aset
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog edit aset"
            className="w-8 h-8 rounded-md text-[#7a6c6d] hover:bg-[#f4eee9] hover:text-[#1f1718] inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-5 flex flex-col gap-4 overflow-y-auto">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="editJenisAset" className="text-[13px] font-medium text-[#5c4f50]">
              Jenis Aset
            </label>
            <input
              id="editJenisAset"
              type="text"
              value={jenisAset}
              onChange={(e) => setJenisAset(e.target.value)}
              maxLength={MAX_ASSET_TYPE_LEN}
              placeholder="Contoh: Deposito, Emas, Saham, Tanah"
              className="w-full h-11 sm:h-10 px-3 bg-white border border-[#d6cbc4] rounded-lg text-sm text-[#1f1718] placeholder:text-[#9c8e8f] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="editLokasiProduk" className="text-[13px] font-medium text-[#5c4f50]">
              Lokasi / Produk
            </label>
            <input
              id="editLokasiProduk"
              type="text"
              value={lokasiProduk}
              onChange={(e) => setLokasiProduk(e.target.value)}
              maxLength={MAX_ASSET_LOCATION_LEN}
              placeholder="Contoh: BCA Deposito 6 Bulan atau Antam 10 gr"
              className="w-full h-11 sm:h-10 px-3 bg-white border border-[#d6cbc4] rounded-lg text-sm text-[#1f1718] placeholder:text-[#9c8e8f] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="editNilaiPokok" className="text-[13px] font-medium text-[#5c4f50]">
              Nilai Pokok
            </label>
            <div className="relative flex items-center">
              <span
                aria-hidden="true"
                className="absolute left-3 font-mono text-[12.5px] font-medium text-[#7a6c6d] pointer-events-none select-none"
              >
                Rp
              </span>
              <input
                id="editNilaiPokok"
                type="text"
                inputMode="numeric"
                value={nilaiText}
                onChange={(e) => setNilaiText(formatMoneyDigits(e.target.value))}
                placeholder="0"
                autoComplete="off"
                className="w-full h-11 sm:h-10 pl-9 pr-3 bg-white border border-[#d6cbc4] rounded-lg text-right font-mono tabular-nums text-sm text-[#1f1718] placeholder:text-[#9c8e8f] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="flex flex-col gap-1.5 min-w-0">
              <label htmlFor="editTanggalBeli" className="text-[13px] font-medium text-[#5c4f50]">
                Tanggal Beli
              </label>
              <input
                id="editTanggalBeli"
                type="date"
                value={tanggalBeli}
                onChange={(e) => setTanggalBeli(e.target.value)}
                className="w-full h-11 sm:h-10 px-3 bg-white border border-[#d6cbc4] rounded-lg text-[13.5px] font-mono tabular-nums text-[#1f1718] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15"
              />
            </div>

            <div className="flex flex-col gap-1.5 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="editTanggalJatuhTempo"
                  className="text-[13px] font-medium text-[#5c4f50]"
                >
                  Tanggal Jatuh Tempo
                </label>
                {tanggalJatuhTempo && (
                  <button
                    type="button"
                    onClick={() => setTanggalJatuhTempo('')}
                    className="text-[12px] font-medium text-[#6b1122] hover:underline cursor-pointer"
                  >
                    Kosongkan
                  </button>
                )}
              </div>
              <input
                id="editTanggalJatuhTempo"
                type="date"
                value={tanggalJatuhTempo}
                onChange={(e) => setTanggalJatuhTempo(e.target.value)}
                className="w-full h-11 sm:h-10 px-3 bg-white border border-[#d6cbc4] rounded-lg text-[13.5px] font-mono tabular-nums text-[#1f1718] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15"
              />
              <span className="text-[12px] text-[#7a6c6d]">Opsional</span>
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
