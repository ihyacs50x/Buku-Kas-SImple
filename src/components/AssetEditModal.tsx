import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  ASSET_RETURN_PERIOD_OPTIONS,
  AssetInput,
  AssetRecord,
  AssetReturnPeriod,
  AssetReturnType,
  MAX_ASSET_LOCATION_LEN,
  MAX_ASSET_TYPE_LEN,
} from '../types/cashbook';
import {
  formatMoneyDigits,
  formatReturnPctInput,
  formatRupiah,
  normalizeAssetReturnPeriod,
  normalizeAssetReturnType,
  parseMoneyDigits,
  parseReturnPct,
  sanitizeReturnPctText,
} from '../lib/format';

interface AssetEditModalProps {
  asset: AssetRecord | null;
  onClose: () => void;
  onSave: (assetId: string, input: AssetInput) => Promise<void>;
}

export function AssetEditModal({ asset, onClose, onSave }: AssetEditModalProps) {
  const [jenisAset, setJenisAset] = useState('');
  const [lokasiProduk, setLokasiProduk] = useState('');
  const [nilaiText, setNilaiText] = useState('');
  const [imbalText, setImbalText] = useState('');
  const [imbalPctText, setImbalPctText] = useState('');
  const [imbalTipe, setImbalTipe] = useState<AssetReturnType>('untung');
  const [imbalPeriode, setImbalPeriode] = useState<AssetReturnPeriod>('total');
  const [lastImbalEdited, setLastImbalEdited] = useState<'amount' | 'pct' | null>(null);
  const [tanggalBeli, setTanggalBeli] = useState('');
  const [tanggalJatuhTempo, setTanggalJatuhTempo] = useState('');
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!asset) return;
    setJenisAset(asset.jenisAset);
    setLokasiProduk(asset.lokasiProduk);
    setNilaiText(asset.nilaiPokok > 0 ? formatMoneyDigits(String(asset.nilaiPokok)) : '0');
    const imbalVal = Number(asset.imbalHasil) || 0;
    const pctVal = Number(asset.imbalHasilPct) || 0;
    setImbalText(imbalVal > 0 ? formatMoneyDigits(String(imbalVal)) : '');
    setImbalPctText(pctVal > 0 ? formatReturnPctInput(pctVal) : '');
    setImbalTipe(normalizeAssetReturnType(asset.imbalHasilTipe));
    setImbalPeriode(normalizeAssetReturnPeriod(asset.imbalHasilPeriode));
    setLastImbalEdited(imbalVal > 0 ? 'amount' : pctVal > 0 ? 'pct' : null);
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

  const handleNilaiPokokChange = (raw: string) => {
    const formatted = formatMoneyDigits(raw);
    setNilaiText(formatted);
    const pokok = parseMoneyDigits(formatted);
    if (pokok > 0) {
      if (lastImbalEdited === 'pct' && imbalPctText.trim()) {
        const pct = parseReturnPct(imbalPctText);
        const computed = Math.round((pokok * pct) / 100);
        setImbalText(computed > 0 ? formatMoneyDigits(String(computed)) : '');
      } else if (lastImbalEdited === 'amount' && imbalText.trim()) {
        const amount = parseMoneyDigits(imbalText);
        const pct = Math.min(1000, Math.round((amount / pokok) * 10000) / 100);
        setImbalPctText(pct > 0 ? formatReturnPctInput(pct) : '');
      }
    }
  };

  const handleImbalAmountChange = (raw: string) => {
    const formatted = formatMoneyDigits(raw);
    setImbalText(formatted);
    setLastImbalEdited(formatted ? 'amount' : null);
    const pokok = parseMoneyDigits(nilaiText);
    if (pokok > 0) {
      const amount = parseMoneyDigits(formatted);
      if (amount > 0) {
        const pct = Math.min(1000, Math.round((amount / pokok) * 10000) / 100);
        setImbalPctText(formatReturnPctInput(pct));
      } else {
        setImbalPctText('');
      }
    }
  };

  const handleImbalPctChange = (raw: string) => {
    const cleaned = sanitizeReturnPctText(raw);
    setImbalPctText(cleaned);
    setLastImbalEdited(cleaned ? 'pct' : null);
    const pokok = parseMoneyDigits(nilaiText);
    if (pokok > 0) {
      const pct = parseReturnPct(cleaned);
      if (pct > 0) {
        const computed = Math.round((pokok * pct) / 100);
        setImbalText(computed > 0 ? formatMoneyDigits(String(computed)) : '');
      } else {
        setImbalText('');
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    const cleanJenis = jenisAset.trim();
    const cleanLokasi = lokasiProduk.trim();
    const cleanBeli = tanggalBeli.trim();
    const cleanDue = tanggalJatuhTempo.trim();
    const nilaiPokok = parseMoneyDigits(nilaiText);
    const imbalHasil = parseMoneyDigits(imbalText);
    const imbalHasilPct = parseReturnPct(imbalPctText);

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
        imbalHasil,
        imbalHasilPct,
        imbalHasilTipe: imbalTipe,
        imbalHasilPeriode: imbalPeriode,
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
                onChange={(e) => handleNilaiPokokChange(e.target.value)}
                placeholder="0"
                autoComplete="off"
                className="w-full h-11 sm:h-10 pl-9 pr-3 bg-white border border-[#d6cbc4] rounded-lg text-right font-mono tabular-nums text-sm text-[#1f1718] placeholder:text-[#9c8e8f] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="flex flex-col gap-1.5 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="editImbalHasil" className="text-[13px] font-medium text-[#5c4f50]">
                  Imbal Hasil (Rp)
                </label>
                <span className="text-[11.5px] text-[#9c8e8f]">Opsional</span>
              </div>
              <div className="relative flex items-center">
                <span
                  aria-hidden="true"
                  className="absolute left-3 font-mono text-[12.5px] font-medium text-[#7a6c6d] pointer-events-none select-none"
                >
                  Rp
                </span>
                <input
                  id="editImbalHasil"
                  type="text"
                  inputMode="numeric"
                  value={imbalText}
                  onChange={(e) => handleImbalAmountChange(e.target.value)}
                  placeholder="0"
                  autoComplete="off"
                  className="w-full h-11 sm:h-10 pl-9 pr-3 bg-white border border-[#d6cbc4] rounded-lg text-right font-mono tabular-nums text-sm text-[#1f1718] placeholder:text-[#9c8e8f] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="editImbalHasilPct" className="text-[13px] font-medium text-[#5c4f50]">
                  Imbal Hasil (%)
                </label>
                <span className="text-[11.5px] text-[#9c8e8f]">Opsional</span>
              </div>
              <div className="relative flex items-center">
                <input
                  id="editImbalHasilPct"
                  type="text"
                  inputMode="decimal"
                  value={imbalPctText}
                  onChange={(e) => handleImbalPctChange(e.target.value)}
                  placeholder="0"
                  autoComplete="off"
                  className="w-full h-11 sm:h-10 pl-3 pr-8 bg-white border border-[#d6cbc4] rounded-lg text-right font-mono tabular-nums text-sm text-[#1f1718] placeholder:text-[#9c8e8f] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15"
                />
                <span
                  aria-hidden="true"
                  className="absolute right-3 font-mono text-[12.5px] font-medium text-[#7a6c6d] pointer-events-none select-none"
                >
                  %
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
            <div className="flex flex-col gap-1.5 min-w-0">
              <span className="text-[13px] font-medium text-[#5c4f50]">Tipe Imbal Hasil</span>
              <div
                role="group"
                aria-label="Tipe imbal hasil"
                className="inline-flex w-full items-center p-0.5 h-11 sm:h-10 rounded-lg bg-[#efe7df] border border-[#dfd4cb]"
              >
                <button
                  type="button"
                  onClick={() => setImbalTipe('untung')}
                  aria-pressed={imbalTipe === 'untung'}
                  className={`flex-1 h-full rounded-[6px] text-[13px] font-semibold cursor-pointer transition-colors ${
                    imbalTipe === 'untung'
                      ? 'bg-white text-[#15803d] shadow-xs'
                      : 'text-[#5c4f50] hover:text-[#1f1718]'
                  }`}
                >
                  Untung (+)
                </button>
                <button
                  type="button"
                  onClick={() => setImbalTipe('rugi')}
                  aria-pressed={imbalTipe === 'rugi'}
                  className={`flex-1 h-full rounded-[6px] text-[13px] font-semibold cursor-pointer transition-colors ${
                    imbalTipe === 'rugi'
                      ? 'bg-white text-[#c81e1e] shadow-xs'
                      : 'text-[#5c4f50] hover:text-[#1f1718]'
                  }`}
                >
                  Rugi (−)
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-1.5 min-w-0">
              <label htmlFor="editImbalHasilPeriode" className="text-[13px] font-medium text-[#5c4f50]">
                Periode Imbal Hasil
              </label>
              <select
                id="editImbalHasilPeriode"
                value={imbalPeriode}
                onChange={(e) => setImbalPeriode(e.target.value as AssetReturnPeriod)}
                className="w-full h-11 sm:h-10 px-3 bg-white border border-[#d6cbc4] rounded-lg text-sm text-[#1f1718] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15 cursor-pointer"
              >
                {ASSET_RETURN_PERIOD_OPTIONS.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-[#f9f4ef] border border-[#e7dfd8] text-[13px]">
            <span className="text-[#5c4f50] font-medium">
              Nilai Investasi ({imbalTipe === 'rugi' ? 'Modal − Rugi' : 'Modal + Untung'})
            </span>
            <strong
              className={`font-mono tabular-nums text-[14.5px] font-semibold ${
                parseMoneyDigits(nilaiText) + (imbalTipe === 'rugi' ? -parseMoneyDigits(imbalText) : parseMoneyDigits(imbalText)) < 0
                  ? 'text-[#c81e1e]'
                  : parseMoneyDigits(imbalText) > 0
                    ? imbalTipe === 'rugi'
                      ? 'text-[#c81e1e]'
                      : 'text-[#15803d]'
                    : 'text-[#1f1718]'
              }`}
            >
              {formatRupiah(
                parseMoneyDigits(nilaiText) +
                  (imbalTipe === 'rugi' ? -parseMoneyDigits(imbalText) : parseMoneyDigits(imbalText)),
              )}
            </strong>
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
