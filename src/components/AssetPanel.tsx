import React, { useMemo, useRef, useState } from 'react';
import { Archive, Download, Pencil, Search, Trash2, X } from 'lucide-react';
import {
  ASSET_RETURN_PERIOD_LABELS,
  ASSET_RETURN_PERIOD_OPTIONS,
  AssetInput,
  AssetRecord,
  AssetReturnPeriod,
  AssetReturnType,
  MAX_ASSET_LOCATION_LEN,
  MAX_ASSET_TYPE_LEN,
} from '../types/cashbook';
import {
  formatDateDisplay,
  formatMoneyDigits,
  formatReturnPct,
  formatReturnPctInput,
  formatRupiah,
  formatSignedRupiah,
  getAssetPeriodLabel,
  getDaysUntilDate,
  getNilaiInvestasi,
  getSignedImbalHasil,
  getTodayLocalISO,
  normalizeAssetReturnPeriod,
  normalizeAssetReturnType,
  parseMoneyDigits,
  parseReturnPct,
  sanitizeReturnPctText,
} from '../lib/format';
import { generateAssetsPdf } from '../lib/pdfExport';

type AssetSortKey = 'tanggalBeli' | 'jatuhTempo' | 'nilaiPokok' | 'imbalHasil' | 'nilaiInvestasi';
type AssetPeriodFilter = 'semua' | AssetReturnPeriod;

interface AssetPanelProps {
  assets: AssetRecord[];
  isLoading: boolean;
  onSaveAsset: (input: AssetInput) => Promise<void>;
  onEditAsset: (asset: AssetRecord) => void;
  onDeleteAsset: (asset: AssetRecord) => void;
  onOpenBackup: () => void;
}

const DEFAULT_ASSET_HINT =
  'Imbal hasil dan tanggal jatuh tempo bersifat opsional (boleh dikosongkan).';

function renderDueLabel(dueDate: string | null): { text: string; note: string; tone: 'muted' | 'warn' | 'danger' | 'normal' } {
  if (!dueDate) {
    return { text: '—', note: '', tone: 'muted' };
  }
  const diff = getDaysUntilDate(dueDate);
  const formatted = formatDateDisplay(dueDate);
  if (diff === null) {
    return { text: formatted, note: '', tone: 'normal' };
  }
  if (diff < 0) {
    return { text: formatted, note: 'Lewat jatuh tempo', tone: 'danger' };
  }
  if (diff === 0) {
    return { text: formatted, note: 'Hari ini', tone: 'warn' };
  }
  if (diff <= 30) {
    return { text: formatted, note: `${diff} hari lagi`, tone: 'warn' };
  }
  return { text: formatted, note: '', tone: 'normal' };
}

export function AssetPanel({
  assets,
  isLoading,
  onSaveAsset,
  onEditAsset,
  onDeleteAsset,
  onOpenBackup,
}: AssetPanelProps) {
  const [jenisAset, setJenisAset] = useState('');
  const [lokasiProduk, setLokasiProduk] = useState('');
  const [nilaiText, setNilaiText] = useState('');
  const [imbalText, setImbalText] = useState('');
  const [imbalPctText, setImbalPctText] = useState('');
  const [imbalTipe, setImbalTipe] = useState<AssetReturnType>('untung');
  const [imbalPeriode, setImbalPeriode] = useState<AssetReturnPeriod>('total');
  const [lastImbalEdited, setLastImbalEdited] = useState<'amount' | 'pct' | null>(null);
  const [tanggalBeli, setTanggalBeli] = useState(getTodayLocalISO);
  const [tanggalJatuhTempo, setTanggalJatuhTempo] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; type: '' | 'error' | 'success' }>({
    text: DEFAULT_ASSET_HINT,
    type: '',
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [periodFilter, setPeriodFilter] = useState<AssetPeriodFilter>('semua');
  const [sortBy, setSortBy] = useState<AssetSortKey>('tanggalBeli');
  const [pdfStatus, setPdfStatus] = useState<{ text: string; type: '' | 'error' | 'success' }>({
    text: '',
    type: '',
  });

  const jenisRef = useRef<HTMLInputElement>(null);
  const lokasiRef = useRef<HTMLInputElement>(null);
  const beliRef = useRef<HTMLInputElement>(null);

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

  const draftPokok = parseMoneyDigits(nilaiText);
  const draftImbal = parseMoneyDigits(imbalText);
  const draftSignedImbal = draftImbal > 0 ? (imbalTipe === 'rugi' ? -draftImbal : draftImbal) : 0;
  const draftNilaiInvestasi = draftPokok + draftSignedImbal;

  const summary = useMemo(() => {
    let totalNilaiPokok = 0;
    let totalImbalBersih = 0;
    const dated: AssetRecord[] = [];
    for (const item of assets) {
      totalNilaiPokok += item.nilaiPokok;
      totalImbalBersih += getSignedImbalHasil(item);
      if (item.tanggalJatuhTempo) {
        dated.push(item);
      }
    }
    dated.sort((a, b) => (a.tanggalJatuhTempo || '').localeCompare(b.tanggalJatuhTempo || ''));
    const nearest = dated.length > 0 ? dated[0] : null;
    const nearestDiff =
      nearest && nearest.tanggalJatuhTempo ? getDaysUntilDate(nearest.tanggalJatuhTempo) : null;
    const weightedPct =
      totalNilaiPokok > 0 ? (totalImbalBersih / totalNilaiPokok) * 100 : 0;

    return {
      totalNilaiPokok,
      totalImbalBersih,
      totalNilaiInvestasi: totalNilaiPokok + totalImbalBersih,
      weightedPct,
      withDueCount: dated.length,
      nearest,
      nearestDiff,
    };
  }, [assets]);

  const sortedAndFiltered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = assets.filter((item) => {
      if (periodFilter !== 'semua' && normalizeAssetReturnPeriod(item.imbalHasilPeriode) !== periodFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.jenisAset.toLowerCase().includes(q) ||
        item.lokasiProduk.toLowerCase().includes(q) ||
        getAssetPeriodLabel(item.imbalHasilPeriode).toLowerCase().includes(q) ||
        formatDateDisplay(item.tanggalBeli).toLowerCase().includes(q) ||
        (item.tanggalJatuhTempo &&
          formatDateDisplay(item.tanggalJatuhTempo).toLowerCase().includes(q))
      );
    });

    list.sort((a, b) => {
      if (sortBy === 'nilaiPokok') {
        return b.nilaiPokok - a.nilaiPokok;
      }
      if (sortBy === 'imbalHasil') {
        return getSignedImbalHasil(b) - getSignedImbalHasil(a);
      }
      if (sortBy === 'nilaiInvestasi') {
        return getNilaiInvestasi(b) - getNilaiInvestasi(a);
      }
      if (sortBy === 'jatuhTempo') {
        if (a.tanggalJatuhTempo && b.tanggalJatuhTempo) {
          return a.tanggalJatuhTempo.localeCompare(b.tanggalJatuhTempo);
        }
        if (a.tanggalJatuhTempo) return -1;
        if (b.tanggalJatuhTempo) return 1;
        return b.tanggalBeli.localeCompare(a.tanggalBeli);
      }
      // default: tanggalBeli terbaru di atas
      if (a.tanggalBeli !== b.tanggalBeli) {
        return b.tanggalBeli.localeCompare(a.tanggalBeli);
      }
      return b.createdAtMs - a.createdAtMs;
    });

    return list;
  }, [assets, searchQuery, periodFilter, sortBy]);

  const filteredSummary = useMemo(() => {
    let pokok = 0;
    let imbalBersih = 0;
    for (const item of sortedAndFiltered) {
      pokok += item.nilaiPokok;
      imbalBersih += getSignedImbalHasil(item);
    }
    return {
      pokok,
      imbalBersih,
      totalInvestasi: pokok + imbalBersih,
      weightedPct: pokok > 0 ? (imbalBersih / pokok) * 100 : 0,
    };
  }, [sortedAndFiltered]);

  const isFiltered = Boolean(searchQuery.trim()) || periodFilter !== 'semua';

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
      setFeedback({ text: 'Jenis aset wajib diisi.', type: 'error' });
      jenisRef.current?.focus();
      return;
    }
    if (!cleanLokasi) {
      setFeedback({ text: 'Lokasi / Produk wajib diisi.', type: 'error' });
      lokasiRef.current?.focus();
      return;
    }
    if (!cleanBeli) {
      setFeedback({ text: 'Tanggal beli wajib diisi.', type: 'error' });
      beliRef.current?.focus();
      return;
    }

    setIsSaving(true);
    setFeedback({ text: 'Menyimpan data aset...', type: '' });

    try {
      await onSaveAsset({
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
      setJenisAset('');
      setLokasiProduk('');
      setNilaiText('');
      setImbalText('');
      setImbalPctText('');
      setImbalTipe('untung');
      setImbalPeriode('total');
      setLastImbalEdited(null);
      setTanggalBeli(getTodayLocalISO());
      setTanggalJatuhTempo('');
      setFeedback({ text: 'Aset berhasil ditambahkan ke Neraca Aset.', type: 'success' });
      jenisRef.current?.focus();
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Gagal menyimpan data aset.',
        type: 'error',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDownloadPdf = () => {
    if (sortedAndFiltered.length === 0) {
      setPdfStatus({ text: 'Belum ada data aset untuk diunduh ke PDF.', type: 'error' });
      return;
    }
    try {
      const fileName = generateAssetsPdf(sortedAndFiltered);
      setPdfStatus({ text: `PDF berhasil diunduh: ${fileName}`, type: 'success' });
    } catch (err) {
      setPdfStatus({
        text: `Gagal membuat file PDF: ${
          err instanceof Error ? err.message : 'kesalahan tidak dikenal'
        }`,
        type: 'error',
      });
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Summary Cards matching Kas Keluarga & Kas Usaha visual rhythm */}
      <section
        aria-label="Ringkasan Neraca Aset"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4"
      >
        <div className="sm:col-span-2 lg:col-span-1 bg-[#58111e] border border-[#430c16] border-t-2 border-t-[#c9a86a] rounded-[10px] px-5 sm:px-6 py-4.5 sm:py-5.5 flex items-end justify-between gap-4 flex-wrap text-white">
          <div className="flex flex-col gap-1.5 min-w-0">
            <span className="text-[13px] font-medium text-[#ead8b6]">
              Total Nilai Investasi
            </span>
            {isLoading ? (
              <div className="h-9 w-48 max-w-full rounded-md bg-white/15 animate-pulse" />
            ) : (
              <>
                <div
                  aria-live="polite"
                  className="font-mono tabular-nums text-[clamp(22px,2.7vw,29px)] font-semibold tracking-tight leading-tight text-white break-words"
                >
                  {formatRupiah(summary.totalNilaiInvestasi)}
                </div>
                <span className="text-[12px] text-[#f3e6e8]/80 font-mono tabular-nums">
                  Modal {formatRupiah(summary.totalNilaiPokok)}
                </span>
              </>
            )}
          </div>
          <span className="text-[13px] text-[#ead8b6] whitespace-nowrap tabular-nums">
            {isLoading ? 'Memuat...' : `${assets.length} aset`}
          </span>
        </div>

        <div className="bg-white border border-[#e7dfd8] rounded-[10px] px-5 sm:px-6 py-4.5 sm:py-5.5 flex items-end justify-between gap-4 flex-wrap">
          <div className="flex flex-col gap-1.5 min-w-0">
            <span className="text-[13px] font-medium text-[#7a6c6d]">Imbal Hasil Bersih</span>
            {isLoading ? (
              <div className="skeleton-bar h-9 w-40 max-w-full rounded-md" />
            ) : (
              <>
                <div
                  className={`font-mono tabular-nums text-[clamp(21px,2.4vw,27px)] font-semibold tracking-tight leading-tight break-words ${
                    summary.totalImbalBersih > 0
                      ? 'text-[#15803d]'
                      : summary.totalImbalBersih < 0
                        ? 'text-[#c81e1e]'
                        : 'text-[#1f1718]'
                  }`}
                >
                  {formatSignedRupiah(summary.totalImbalBersih)}
                </div>
                {summary.totalNilaiPokok > 0 && summary.totalImbalBersih !== 0 && (
                  <span
                    className={`text-[12px] font-mono tabular-nums font-medium ${
                      summary.totalImbalBersih > 0 ? 'text-[#15803d]' : 'text-[#c81e1e]'
                    }`}
                  >
                    {summary.totalImbalBersih > 0 ? '+' : ''}
                    {formatReturnPct(summary.weightedPct)} dari modal
                  </span>
                )}
              </>
            )}
          </div>
          <span className="text-[13px] text-[#7a6c6d] whitespace-nowrap tabular-nums">
            {isLoading ? 'Memuat...' : 'Untung − Rugi'}
          </span>
        </div>

        <div className="bg-white border border-[#e7dfd8] rounded-[10px] px-5 sm:px-6 py-4.5 sm:py-5.5 flex items-end justify-between gap-4 flex-wrap">
          <div className="flex flex-col gap-1.5 min-w-0 flex-1">
            <span className="text-[13px] font-medium text-[#7a6c6d]">Jatuh Tempo Terdekat</span>
            {isLoading ? (
              <div className="skeleton-bar h-9 w-44 max-w-full rounded-md" />
            ) : summary.nearest && summary.nearest.tanggalJatuhTempo ? (
              <>
                <div
                  className={`font-mono tabular-nums text-[clamp(20px,2.3vw,24px)] font-semibold tracking-tight leading-tight ${
                    summary.nearestDiff !== null && summary.nearestDiff < 0
                      ? 'text-[#c81e1e]'
                      : summary.nearestDiff !== null && summary.nearestDiff <= 30
                        ? 'text-[#8f6c2f]'
                        : 'text-[#1f1718]'
                  }`}
                >
                  {formatDateDisplay(summary.nearest.tanggalJatuhTempo)}
                </div>
                <span className="text-[12.5px] text-[#5c4f50] truncate">
                  {summary.nearest.jenisAset} · {summary.nearest.lokasiProduk}
                </span>
              </>
            ) : (
              <div className="text-[16px] font-medium text-[#7a6c6d] leading-snug pt-1">
                Tidak ada jatuh tempo
              </div>
            )}
          </div>
          <span className="text-[13px] text-[#7a6c6d] whitespace-nowrap tabular-nums">
            {isLoading ? 'Memuat...' : `${summary.withDueCount} berjangka`}
          </span>
        </div>
      </section>

      {/* Asset Entry Form */}
      <section
        className="bg-white border border-[#e7dfd8] rounded-[10px]"
        aria-labelledby="assetFormHeading"
      >
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#e7dfd8] flex items-center justify-between gap-3 flex-wrap">
          <h2
            id="assetFormHeading"
            className="text-[15px] font-semibold tracking-tight text-[#1f1718]"
          >
            Tambah Data Aset
          </h2>
          <span className="text-[13px] text-[#7a6c6d] whitespace-nowrap">
            Tersimpan di akun Anda
          </span>
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-4 sm:px-6 sm:py-5 flex flex-col gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="flex flex-col gap-1.5 min-w-0">
              <label htmlFor="jenisAsetInput" className="text-[13px] font-medium text-[#5c4f50]">
                Jenis Aset
              </label>
              <input
                ref={jenisRef}
                id="jenisAsetInput"
                type="text"
                value={jenisAset}
                onChange={(e) => setJenisAset(e.target.value)}
                maxLength={MAX_ASSET_TYPE_LEN}
                placeholder="Contoh: Deposito, Emas, Saham, Tanah"
                required
                className="w-full h-11 sm:h-10 px-3 bg-white border border-[#d6cbc4] rounded-lg text-sm text-[#1f1718] placeholder:text-[#9c8e8f] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15 transition-colors"
              />
            </div>

            <div className="flex flex-col gap-1.5 min-w-0">
              <label htmlFor="lokasiProdukInput" className="text-[13px] font-medium text-[#5c4f50]">
                Lokasi / Produk
              </label>
              <input
                ref={lokasiRef}
                id="lokasiProdukInput"
                type="text"
                value={lokasiProduk}
                onChange={(e) => setLokasiProduk(e.target.value)}
                maxLength={MAX_ASSET_LOCATION_LEN}
                placeholder="Contoh: BCA Deposito 6 Bulan atau Antam 10 gr"
                required
                className="w-full h-11 sm:h-10 px-3 bg-white border border-[#d6cbc4] rounded-lg text-sm text-[#1f1718] placeholder:text-[#9c8e8f] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15 transition-colors"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="flex flex-col gap-1.5 min-w-0">
              <label htmlFor="nilaiPokokInput" className="text-[13px] font-medium text-[#5c4f50]">
                Nilai Pokok (Modal)
              </label>
              <div className="relative flex items-center">
                <span
                  aria-hidden="true"
                  className="absolute left-3 font-mono text-[12.5px] font-medium text-[#7a6c6d] pointer-events-none select-none"
                >
                  Rp
                </span>
                <input
                  id="nilaiPokokInput"
                  type="text"
                  inputMode="numeric"
                  value={nilaiText}
                  onChange={(e) => handleNilaiPokokChange(e.target.value)}
                  placeholder="0"
                  autoComplete="off"
                  className="w-full h-11 sm:h-10 pl-9 pr-3 bg-white border border-[#d6cbc4] rounded-lg text-right font-mono tabular-nums text-sm text-[#1f1718] placeholder:text-[#9c8e8f] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15 transition-colors"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="imbalHasilInput" className="text-[13px] font-medium text-[#5c4f50]">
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
                  id="imbalHasilInput"
                  type="text"
                  inputMode="numeric"
                  value={imbalText}
                  onChange={(e) => handleImbalAmountChange(e.target.value)}
                  placeholder="0"
                  autoComplete="off"
                  className="w-full h-11 sm:h-10 pl-9 pr-3 bg-white border border-[#d6cbc4] rounded-lg text-right font-mono tabular-nums text-sm text-[#1f1718] placeholder:text-[#9c8e8f] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15 transition-colors"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="imbalHasilPctInput" className="text-[13px] font-medium text-[#5c4f50]">
                  Imbal Hasil (%)
                </label>
                <span className="text-[11.5px] text-[#9c8e8f]">Opsional</span>
              </div>
              <div className="relative flex items-center">
                <input
                  id="imbalHasilPctInput"
                  type="text"
                  inputMode="decimal"
                  value={imbalPctText}
                  onChange={(e) => handleImbalPctChange(e.target.value)}
                  placeholder="0"
                  autoComplete="off"
                  className="w-full h-11 sm:h-10 pl-3 pr-8 bg-white border border-[#d6cbc4] rounded-lg text-right font-mono tabular-nums text-sm text-[#1f1718] placeholder:text-[#9c8e8f] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15 transition-colors"
                />
                <span
                  aria-hidden="true"
                  className="absolute right-3 font-mono text-[12.5px] font-medium text-[#7a6c6d] pointer-events-none select-none"
                >
                  %
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-1.5 min-w-0">
              <label htmlFor="imbalHasilPeriodeInput" className="text-[13px] font-medium text-[#5c4f50]">
                Periode Imbal Hasil
              </label>
              <select
                id="imbalHasilPeriodeInput"
                value={imbalPeriode}
                onChange={(e) => setImbalPeriode(e.target.value as AssetReturnPeriod)}
                className="w-full h-11 sm:h-10 px-3 bg-white border border-[#d6cbc4] rounded-lg text-sm text-[#1f1718] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15 transition-colors cursor-pointer"
              >
                {ASSET_RETURN_PERIOD_OPTIONS.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-[#f9f4ef] border border-[#e7dfd8]">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="text-[12.5px] font-medium text-[#5c4f50]">Tipe:</span>
              <div
                role="group"
                aria-label="Tipe imbal hasil"
                className="inline-flex items-center p-0.5 rounded-lg bg-[#efe7df] border border-[#dfd4cb]"
              >
                <button
                  type="button"
                  onClick={() => setImbalTipe('untung')}
                  aria-pressed={imbalTipe === 'untung'}
                  className={`px-3 py-1 rounded-[6px] text-[12.5px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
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
                  className={`px-3 py-1 rounded-[6px] text-[12.5px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                    imbalTipe === 'rugi'
                      ? 'bg-white text-[#c81e1e] shadow-xs'
                      : 'text-[#5c4f50] hover:text-[#1f1718]'
                  }`}
                >
                  Rugi (−)
                </button>
              </div>
            </div>

            <div className="text-[13px] text-[#5c4f50] flex items-baseline gap-2 flex-wrap">
              <span>Nilai Investasi:</span>
              <strong
                className={`font-mono tabular-nums text-[14.5px] font-semibold ${
                  draftNilaiInvestasi < 0
                    ? 'text-[#c81e1e]'
                    : draftSignedImbal > 0
                      ? 'text-[#15803d]'
                      : draftSignedImbal < 0
                        ? 'text-[#c81e1e]'
                        : 'text-[#1f1718]'
                }`}
              >
                {formatRupiah(draftNilaiInvestasi)}
              </strong>
              <span className="text-[11.5px] text-[#7a6c6d]">
                ({imbalTipe === 'rugi' ? 'Modal − Rugi' : 'Modal + Untung'})
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="flex flex-col gap-1.5 min-w-0">
              <label htmlFor="tanggalBeliInput" className="text-[13px] font-medium text-[#5c4f50]">
                Tanggal Beli
              </label>
              <input
                ref={beliRef}
                id="tanggalBeliInput"
                type="date"
                value={tanggalBeli}
                onChange={(e) => setTanggalBeli(e.target.value)}
                required
                className="w-full h-11 sm:h-10 px-3 bg-white border border-[#d6cbc4] rounded-lg text-[13.5px] font-mono tabular-nums text-[#1f1718] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15 transition-colors"
              />
            </div>

            <div className="flex flex-col gap-1.5 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="tanggalJatuhTempoInput"
                  className="text-[13px] font-medium text-[#5c4f50]"
                >
                  Tanggal Jatuh Tempo
                </label>
                {tanggalJatuhTempo ? (
                  <button
                    type="button"
                    onClick={() => setTanggalJatuhTempo('')}
                    className="text-[12px] font-medium text-[#6b1122] hover:underline cursor-pointer"
                  >
                    Kosongkan
                  </button>
                ) : (
                  <span className="text-[11.5px] text-[#9c8e8f]">Opsional</span>
                )}
              </div>
              <input
                id="tanggalJatuhTempoInput"
                type="date"
                value={tanggalJatuhTempo}
                onChange={(e) => setTanggalJatuhTempo(e.target.value)}
                className="w-full h-11 sm:h-10 px-3 bg-white border border-[#d6cbc4] rounded-lg text-[13.5px] font-mono tabular-nums text-[#1f1718] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15 transition-colors"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 pt-1 flex-wrap">
            <div
              role="status"
              aria-live="polite"
              className={`text-[13.5px] flex-1 min-w-[220px] ${
                feedback.type === 'error'
                  ? 'text-[#c81e1e] font-medium'
                  : feedback.type === 'success'
                    ? 'text-[#15803d] font-medium'
                    : 'text-[#7a6c6d]'
              }`}
            >
              {feedback.text}
            </div>

            <button
              type="submit"
              disabled={isSaving}
              className="h-11 sm:h-10 px-5 w-full sm:w-auto rounded-lg bg-[#6b1122] text-white text-sm font-semibold hover:bg-[#4f0c19] disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#c9a86a]/50"
            >
              {isSaving ? 'Menyimpan...' : 'Simpan Aset'}
            </button>
          </div>
        </form>
      </section>

      {/* Asset List Section */}
      <section
        className="bg-white border border-[#e7dfd8] rounded-[10px]"
        aria-labelledby="assetListHeading"
      >
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#e7dfd8] flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-baseline gap-2.5 flex-wrap">
              <h2
                id="assetListHeading"
                className="text-[15px] font-semibold tracking-tight text-[#1f1718]"
              >
                Daftar Neraca Aset
              </h2>
              <span className="text-[13px] text-[#7a6c6d] whitespace-nowrap tabular-nums">
                {isLoading
                  ? 'Memuat...'
                  : isFiltered
                    ? `${sortedAndFiltered.length} dari ${assets.length} aset`
                    : `${assets.length} aset`}
              </span>
            </div>

            {assets.length > 0 && (
              <div className="relative w-full sm:w-64">
                <Search
                  aria-hidden="true"
                  className="w-4 h-4 text-[#9c8e8f] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari jenis, lokasi, atau periode"
                  aria-label="Cari aset"
                  className="w-full h-9 pl-9 pr-8 rounded-lg border border-[#d6cbc4] bg-white text-[13px] text-[#1f1718] placeholder:text-[#9c8e8f] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Bersihkan pencarian aset"
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 rounded text-[#9c8e8f] hover:text-[#1f1718] inline-flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            )}
          </div>

          {assets.length > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 flex-wrap">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[12.5px] text-[#7a6c6d]">Periode:</span>
                <div
                  role="group"
                  aria-label="Filter periode imbal hasil"
                  className="inline-flex items-center gap-1 p-1 bg-[#f2ebe5] border border-[#e7dfd8] rounded-lg flex-wrap"
                >
                  {(
                    [
                      { key: 'semua', label: 'Semua' },
                      ...ASSET_RETURN_PERIOD_OPTIONS,
                    ] as const
                  ).map((opt) => {
                    const selected = periodFilter === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setPeriodFilter(opt.key)}
                        aria-pressed={selected}
                        className={`px-2.5 py-1 rounded-[6px] border text-[12px] whitespace-nowrap cursor-pointer transition-colors ${
                          selected
                            ? 'bg-white text-[#58111e] border-[#dfd4cb] font-semibold shadow-xs'
                            : 'bg-transparent text-[#5c4f50] border-transparent font-medium hover:text-[#1f1718]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {assets.length > 1 && (
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[12.5px] text-[#7a6c6d]">Urutkan:</span>
                  <div
                    role="group"
                    aria-label="Urutkan daftar aset"
                    className="inline-flex items-center gap-1 p-1 bg-[#f2ebe5] border border-[#e7dfd8] rounded-lg flex-wrap"
                  >
                    {(
                      [
                        { key: 'tanggalBeli', label: 'Tanggal Beli' },
                        { key: 'jatuhTempo', label: 'Jatuh Tempo' },
                        { key: 'nilaiPokok', label: 'Nilai Pokok' },
                        { key: 'imbalHasil', label: 'Imbal Hasil' },
                        { key: 'nilaiInvestasi', label: 'Nilai Investasi' },
                      ] as const
                    ).map((opt) => {
                      const selected = sortBy === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => setSortBy(opt.key)}
                          aria-pressed={selected}
                          className={`px-2.5 py-1 rounded-[6px] border text-[12px] whitespace-nowrap cursor-pointer transition-colors ${
                            selected
                              ? 'bg-white text-[#58111e] border-[#dfd4cb] font-semibold shadow-xs'
                              : 'bg-transparent text-[#5c4f50] border-transparent font-medium hover:text-[#1f1718]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {isLoading ? (
          <div className="p-4 sm:px-6 space-y-3">
            {[0, 1, 2].map((idx) => (
              <div key={idx} className="skeleton-bar h-9 w-full rounded" />
            ))}
          </div>
        ) : assets.length === 0 ? (
          <div className="px-6 py-11 text-center flex flex-col items-center gap-2">
            <p className="text-[15px] font-semibold text-[#1f1718]">
              Belum ada aset tercatat
            </p>
            <p className="text-[13.5px] text-[#5c4f50] max-w-lg leading-relaxed">
              Isi formulir di atas lalu tekan <strong>Simpan Aset</strong> untuk mulai mendata
              aset Anda beserta nilai pokok, imbal hasil, tanggal beli, dan tanggal jatuh tempo.
            </p>
          </div>
        ) : sortedAndFiltered.length === 0 ? (
          <div className="px-6 py-10 text-center flex flex-col items-center gap-2">
            <p className="text-[14.5px] font-semibold text-[#1f1718]">
              Tidak ada aset yang cocok
            </p>
            <p className="text-[13.5px] text-[#5c4f50]">
              Coba kata kunci lain atau hapus teks pencarian untuk melihat seluruh daftar aset.
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full border-collapse min-w-[1020px]" aria-label="Tabel Neraca Aset">
                <thead>
                  <tr className="bg-[#f4eee9] border-b border-[#e7dfd8] text-[12.5px] font-semibold text-[#5c4f50] whitespace-nowrap">
                    <th scope="col" className="py-3 pl-6 pr-4 text-left">
                      Jenis Aset
                    </th>
                    <th scope="col" className="py-3 px-4 text-left">
                      Lokasi / Produk
                    </th>
                    <th scope="col" className="py-3 px-4 text-left w-[120px]">
                      Tanggal Beli
                    </th>
                    <th scope="col" className="py-3 px-4 text-left w-[136px]">
                      Jatuh Tempo
                    </th>
                    <th scope="col" className="py-3 px-4 text-right w-[144px]">
                      Nilai Pokok
                    </th>
                    <th scope="col" className="py-3 px-4 text-right w-[156px]">
                      Imbal Hasil
                    </th>
                    <th scope="col" className="py-3 px-4 text-right w-[152px]">
                      Nilai Investasi
                    </th>
                    <th scope="col" className="py-3 pl-3 pr-6 text-right w-[86px]">
                      Aksi
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {sortedAndFiltered.map((item) => {
                    const due = renderDueLabel(item.tanggalJatuhTempo);
                    const imbal = Number(item.imbalHasil) || 0;
                    const pct = Number(item.imbalHasilPct) || 0;
                    const tipe = normalizeAssetReturnType(item.imbalHasilTipe);
                    const signedImbal = getSignedImbalHasil(item);
                    const nilaiInvestasi = getNilaiInvestasi(item);
                    const periodLabel = ASSET_RETURN_PERIOD_LABELS[normalizeAssetReturnPeriod(item.imbalHasilPeriode)];
                    const isLoss = tipe === 'rugi';
                    return (
                      <tr
                        key={item.id}
                        className="border-b border-[#e7dfd8] last:border-b-0 hover:bg-[#faf6f3] transition-colors"
                      >
                        <td className="py-2.5 pl-6 pr-4 text-[13.5px] font-medium text-[#1f1718] break-words">
                          {item.jenisAset}
                        </td>
                        <td className="py-2.5 px-4 text-[13.5px] text-[#3a2f30] break-words">
                          {item.lokasiProduk}
                        </td>
                        <td className="py-2.5 px-4 text-[13px] font-mono tabular-nums text-[#5c4f50] whitespace-nowrap">
                          {formatDateDisplay(item.tanggalBeli)}
                        </td>
                        <td className="py-2.5 px-4 text-[13px] font-mono tabular-nums whitespace-nowrap">
                          <div
                            className={
                              due.tone === 'muted'
                                ? 'text-[#9c8e8f]'
                                : due.tone === 'danger'
                                  ? 'text-[#c81e1e] font-medium'
                                  : due.tone === 'warn'
                                    ? 'text-[#8f6c2f] font-medium'
                                    : 'text-[#5c4f50]'
                            }
                          >
                            {due.text}
                          </div>
                          {due.note && (
                            <div
                              className={`text-[11.5px] font-sans mt-0.5 ${
                                due.tone === 'danger' ? 'text-[#c81e1e]' : 'text-[#8f6c2f]'
                              }`}
                            >
                              {due.note}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-right text-[13.5px] font-mono tabular-nums font-medium text-[#1f1718] whitespace-nowrap">
                          {formatRupiah(item.nilaiPokok)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                          {imbal > 0 || pct > 0 ? (
                            <div className="flex flex-col items-end leading-tight gap-0.5">
                              <span
                                className={`text-[13.5px] font-semibold ${
                                  isLoss ? 'text-[#c81e1e]' : 'text-[#15803d]'
                                }`}
                              >
                                {formatSignedRupiah(signedImbal)}
                              </span>
                              <span
                                className={`text-[11px] font-sans font-medium ${
                                  isLoss ? 'text-[#c81e1e]/80' : 'text-[#15803d]/80'
                                }`}
                              >
                                {pct > 0 ? `${formatReturnPct(pct)} · ` : ''}
                                {periodLabel}
                              </span>
                            </div>
                          ) : (
                            <div className="flex flex-col items-end leading-tight gap-0.5">
                              <span className="text-[13px] text-[#9c8e8f]">—</span>
                              {item.imbalHasilPeriode && item.imbalHasilPeriode !== 'total' && (
                                <span className="text-[11px] font-sans text-[#9c8e8f]">
                                  {periodLabel}
                                </span>
                              )}
                            </div>
                          )}
                        </td>
                        <td
                          className={`py-2.5 px-4 text-right text-[13.5px] font-mono tabular-nums font-semibold whitespace-nowrap ${
                            nilaiInvestasi < 0
                              ? 'text-[#c81e1e]'
                              : signedImbal > 0
                                ? 'text-[#58111e]'
                                : signedImbal < 0
                                  ? 'text-[#c81e1e]'
                                  : 'text-[#1f1718]'
                          }`}
                        >
                          {formatRupiah(nilaiInvestasi)}
                        </td>
                        <td className="py-2 pl-3 pr-6 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => onEditAsset(item)}
                              aria-label={`Ubah aset ${item.jenisAset} ${item.lokasiProduk}`}
                              title="Ubah"
                              className="w-8 h-8 rounded-md text-[#7a6c6d] hover:bg-[#efe6df] hover:text-[#58111e] inline-flex items-center justify-center cursor-pointer transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteAsset(item)}
                              aria-label={`Hapus aset ${item.jenisAset} ${item.lokasiProduk}`}
                              title="Hapus"
                              className="w-8 h-8 rounded-md text-[#7a6c6d] hover:bg-red-100 hover:text-[#c81e1e] inline-flex items-center justify-center cursor-pointer transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-[#faf5ef] border-t border-[#d6cbc4] text-[13.5px] font-semibold">
                    <td className="py-3 pl-6 pr-4 text-left text-[#58111e]" colSpan={4}>
                      {isFiltered
                        ? `Total Hasil (${sortedAndFiltered.length} aset)`
                        : `Total (${sortedAndFiltered.length} aset)`}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#1f1718] whitespace-nowrap">
                      {formatRupiah(filteredSummary.pokok)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                      <span
                        className={
                          filteredSummary.imbalBersih > 0
                            ? 'text-[#15803d]'
                            : filteredSummary.imbalBersih < 0
                              ? 'text-[#c81e1e]'
                              : 'text-[#7a6c6d]'
                        }
                      >
                        {formatSignedRupiah(filteredSummary.imbalBersih)}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#58111e] whitespace-nowrap">
                      {formatRupiah(filteredSummary.totalInvestasi)}
                    </td>
                    <td className="py-3 pl-3 pr-6" />
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Mobile Card List (no horizontal clipping down to 320px) */}
            <div className="sm:hidden divide-y divide-[#e7dfd8]">
              {sortedAndFiltered.map((item) => {
                const due = renderDueLabel(item.tanggalJatuhTempo);
                const imbal = Number(item.imbalHasil) || 0;
                const pct = Number(item.imbalHasilPct) || 0;
                const tipe = normalizeAssetReturnType(item.imbalHasilTipe);
                const signedImbal = getSignedImbalHasil(item);
                const nilaiInvestasi = getNilaiInvestasi(item);
                const periodLabel = ASSET_RETURN_PERIOD_LABELS[normalizeAssetReturnPeriod(item.imbalHasilPeriode)];
                const isLoss = tipe === 'rugi';
                return (
                  <div key={item.id} className="p-4 flex flex-col gap-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[14px] font-semibold text-[#1f1718] break-words">
                          {item.jenisAset}
                        </div>
                        <div className="text-[13px] text-[#5c4f50] break-words">
                          {item.lokasiProduk}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onEditAsset(item)}
                          aria-label={`Ubah aset ${item.jenisAset}`}
                          className="w-9 h-9 rounded-md text-[#7a6c6d] hover:bg-[#efe6df] hover:text-[#58111e] inline-flex items-center justify-center cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteAsset(item)}
                          aria-label={`Hapus aset ${item.jenisAset}`}
                          className="w-9 h-9 rounded-md text-[#7a6c6d] hover:bg-red-100 hover:text-[#c81e1e] inline-flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-x-3 gap-y-2 rounded-lg bg-[#faf6f3] border border-[#eee6df] px-3 py-2.5">
                      <div className="flex flex-col">
                        <span className="text-[11px] text-[#7a6c6d]">Nilai Pokok</span>
                        <span className="font-mono tabular-nums text-[13.5px] font-medium text-[#1f1718]">
                          {formatRupiah(item.nilaiPokok)}
                        </span>
                      </div>
                      <div className="flex flex-col items-end">
                        <span className="text-[11px] text-[#7a6c6d]">Imbal Hasil</span>
                        {imbal > 0 || pct > 0 ? (
                          <span
                            className={`font-mono tabular-nums text-[13.5px] font-semibold text-right ${
                              isLoss ? 'text-[#c81e1e]' : 'text-[#15803d]'
                            }`}
                          >
                            {formatSignedRupiah(signedImbal)}
                            <span className="block text-[10.5px] font-sans font-medium opacity-85">
                              {pct > 0 ? `${formatReturnPct(pct)} · ` : ''}
                              {periodLabel}
                            </span>
                          </span>
                        ) : (
                          <span className="text-[12.5px] text-[#9c8e8f]">—</span>
                        )}
                      </div>
                      <div className="col-span-2 pt-1.5 border-t border-[#e7dfd8] flex items-center justify-between gap-2">
                        <span className="text-[11.5px] font-medium text-[#5c4f50]">Nilai Investasi</span>
                        <span
                          className={`font-mono tabular-nums text-[14.5px] font-semibold ${
                            nilaiInvestasi < 0 || isLoss ? 'text-[#c81e1e]' : 'text-[#58111e]'
                          }`}
                        >
                          {formatRupiah(nilaiInvestasi)}
                        </span>
                      </div>
                    </div>

                    <div className="text-[12.5px] text-[#7a6c6d] flex flex-wrap gap-x-3 gap-y-0.5">
                      <span>Beli {formatDateDisplay(item.tanggalBeli)}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          due.tone === 'danger'
                            ? 'text-[#c81e1e] font-medium'
                            : due.tone === 'warn'
                              ? 'text-[#8f6c2f] font-medium'
                              : ''
                        }
                      >
                        Jatuh tempo {due.text}
                        {due.note ? ` (${due.note})` : ''}
                      </span>
                    </div>
                  </div>
                );
              })}

              <div className="px-4 py-3.5 bg-[#f4eee9] flex flex-col gap-1.5 text-[13px]">
                <div className="flex items-center justify-between gap-3 text-[#5c4f50]">
                  <span>Total Modal Pokok ({sortedAndFiltered.length} aset)</span>
                  <span className="font-mono tabular-nums text-[#1f1718]">
                    {formatRupiah(filteredSummary.pokok)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 text-[#5c4f50]">
                  <span>Imbal Hasil Bersih</span>
                  <span
                    className={`font-mono tabular-nums font-medium ${
                      filteredSummary.imbalBersih > 0
                        ? 'text-[#15803d]'
                        : filteredSummary.imbalBersih < 0
                          ? 'text-[#c81e1e]'
                          : 'text-[#1f1718]'
                    }`}
                  >
                    {formatSignedRupiah(filteredSummary.imbalBersih)}
                  </span>
                </div>
                <div className="pt-1.5 border-t border-[#d6cbc4] flex items-center justify-between gap-3 text-[13.5px] font-semibold text-[#58111e]">
                  <span>Total Nilai Investasi</span>
                  <span className="font-mono tabular-nums">
                    {formatRupiah(filteredSummary.totalInvestasi)}
                  </span>
                </div>
              </div>
            </div>
          </>
        )}
      </section>

      {/* Rekap PDF + Cadangan & Pulihkan Data panel */}
      <section
        className="bg-white border border-[#e7dfd8] rounded-[10px]"
        aria-labelledby="assetRecapHeading"
      >
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#e7dfd8] flex items-center justify-between gap-3">
          <h2
            id="assetRecapHeading"
            className="text-[15px] font-semibold tracking-tight text-[#1f1718]"
          >
            Rekap PDF Neraca Aset
          </h2>
          <span className="text-[13px] text-[#7a6c6d] whitespace-nowrap tabular-nums">
            {sortedAndFiltered.length} aset
          </span>
        </div>

        <div className="p-4 sm:px-6 sm:py-5 flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <p className="text-[13.5px] text-[#5c4f50]">
                Unduh tabel Neraca Aset ({sortedAndFiltered.length} baris) dengan total nilai investasi{' '}
                <strong className="font-mono tabular-nums font-semibold text-[#58111e]">
                  {formatRupiah(filteredSummary.totalInvestasi)}
                </strong>{' '}
                (modal{' '}
                <span className="font-mono tabular-nums text-[#3a2f30]">
                  {formatRupiah(filteredSummary.pokok)}
                </span>{' '}
                {filteredSummary.imbalBersih < 0 ? '− rugi ' : '+ imbal hasil '}
                <span
                  className={`font-mono tabular-nums ${
                    filteredSummary.imbalBersih < 0 ? 'text-[#c81e1e]' : 'text-[#15803d]'
                  }`}
                >
                  {formatRupiah(Math.abs(filteredSummary.imbalBersih))}
                </span>
                ).
              </p>
            </div>

            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={sortedAndFiltered.length === 0}
              className="h-11 sm:h-10 px-4.5 w-full sm:w-auto rounded-lg border border-[#6b1122] bg-white text-[#6b1122] text-sm font-semibold hover:bg-[#faf1f3] hover:border-[#4f0c19] hover:text-[#4f0c19] disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#c9a86a]/50"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Download PDF</span>
            </button>
          </div>

          {pdfStatus.text && (
            <p
              role="status"
              aria-live="polite"
              className={`text-[13.5px] ${
                pdfStatus.type === 'error'
                  ? 'text-[#c81e1e] font-medium'
                  : pdfStatus.type === 'success'
                    ? 'text-[#15803d] font-medium'
                    : 'text-[#7a6c6d]'
              }`}
            >
              {pdfStatus.text}
            </p>
          )}

          <div className="pt-4 border-t border-[#e7dfd8] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <h3 className="text-[13.5px] font-semibold text-[#1f1718]">
                Cadangan &amp; Pulihkan Data
              </h3>
              <p className="text-[13px] text-[#7a6c6d] leading-snug">
                Simpan salinan atau pulihkan seluruh catatan Kas Keluarga, Kas Usaha, Neraca Aset,
                Target, Utang, dan Piutang Anda.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenBackup}
              className="h-11 sm:h-10 px-4 w-full sm:w-auto rounded-lg border border-[#d6cbc4] bg-white text-[#3a2f30] text-sm font-medium hover:bg-[#f4eee9] hover:border-[#b9aba2] inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#6b1122]/15"
            >
              <Archive className="w-4 h-4 shrink-0 text-[#8f6c2f]" aria-hidden="true" />
              <span>Cadangan &amp; Pulihkan Data</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
