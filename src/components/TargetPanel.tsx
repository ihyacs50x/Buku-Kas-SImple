import React, { useMemo, useRef, useState } from 'react';
import { Archive, Download, Pencil, Search, Trash2, X } from 'lucide-react';
import {
  MAX_TARGET_NAME_LEN,
  TargetInput,
  TargetRecord,
} from '../types/cashbook';
import {
  formatDateDisplay,
  formatMoneyDigits,
  formatPct,
  formatRupiah,
  getDaysUntilDate,
  parseMoneyDigits,
} from '../lib/format';
import { generateTargetsPdf } from '../lib/pdfExport';

type TargetSortKey = 'targetWaktu' | 'kekurangan' | 'kebutuhanDana';

interface TargetPanelProps {
  targets: TargetRecord[];
  isLoading: boolean;
  onSaveTarget: (input: TargetInput) => Promise<void>;
  onEditTarget: (target: TargetRecord) => void;
  onDeleteTarget: (target: TargetRecord) => void;
  onOpenBackup: () => void;
}

const DEFAULT_TARGET_HINT =
  'Kekurangan dihitung otomatis dari Kebutuhan Dana dikurangi Pencapaian Saat Ini.';

function getTargetDateStatus(
  targetWaktu: string | null,
  isAchieved: boolean,
): { text: string; note: string; tone: 'muted' | 'warn' | 'danger' | 'normal' | 'success' } {
  if (!targetWaktu) {
    return { text: '—', note: '', tone: 'muted' };
  }
  const formatted = formatDateDisplay(targetWaktu);
  if (isAchieved) {
    return { text: formatted, note: 'Sudah tercapai', tone: 'success' };
  }
  const diff = getDaysUntilDate(targetWaktu);
  if (diff === null) {
    return { text: formatted, note: '', tone: 'normal' };
  }
  if (diff < 0) {
    return { text: formatted, note: 'Lewat target waktu', tone: 'danger' };
  }
  if (diff === 0) {
    return { text: formatted, note: 'Hari ini', tone: 'warn' };
  }
  if (diff <= 30) {
    return { text: formatted, note: `${diff} hari lagi`, tone: 'warn' };
  }
  return { text: formatted, note: '', tone: 'normal' };
}

export function TargetPanel({
  targets,
  isLoading,
  onSaveTarget,
  onEditTarget,
  onDeleteTarget,
  onOpenBackup,
}: TargetPanelProps) {
  const [namaTarget, setNamaTarget] = useState('');
  const [kebutuhanText, setKebutuhanText] = useState('');
  const [pencapaianText, setPencapaianText] = useState('');
  const [targetWaktu, setTargetWaktu] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; type: '' | 'error' | 'success' }>({
    text: DEFAULT_TARGET_HINT,
    type: '',
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<TargetSortKey>('targetWaktu');
  const [pdfStatus, setPdfStatus] = useState<{ text: string; type: '' | 'error' | 'success' }>({
    text: '',
    type: '',
  });

  const namaRef = useRef<HTMLInputElement>(null);

  const previewKebutuhan = parseMoneyDigits(kebutuhanText);
  const previewPencapaian = parseMoneyDigits(pencapaianText);
  const previewKekurangan = Math.max(0, previewKebutuhan - previewPencapaian);

  const summary = useMemo(() => {
    let totalKebutuhan = 0;
    let totalPencapaian = 0;
    let totalKekurangan = 0;
    let achievedCount = 0;

    for (const item of targets) {
      totalKebutuhan += item.kebutuhanDana;
      totalPencapaian += item.pencapaianSaatIni;
      const kurang = Math.max(0, item.kebutuhanDana - item.pencapaianSaatIni);
      totalKekurangan += kurang;
      if (item.kebutuhanDana > 0 && item.pencapaianSaatIni >= item.kebutuhanDana) {
        achievedCount += 1;
      }
    }

    const overallPct =
      totalKebutuhan > 0 ? Math.min(100, (totalPencapaian / totalKebutuhan) * 100) : 0;

    return {
      totalKebutuhan,
      totalPencapaian,
      totalKekurangan,
      achievedCount,
      overallPct,
    };
  }, [targets]);

  const sortedAndFiltered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = q
      ? targets.filter((item) => {
          return (
            item.namaTarget.toLowerCase().includes(q) ||
            (item.targetWaktu && formatDateDisplay(item.targetWaktu).toLowerCase().includes(q))
          );
        })
      : [...targets];

    list.sort((a, b) => {
      if (sortBy === 'kekurangan') {
        const kA = Math.max(0, a.kebutuhanDana - a.pencapaianSaatIni);
        const kB = Math.max(0, b.kebutuhanDana - b.pencapaianSaatIni);
        return kB - kA;
      }
      if (sortBy === 'kebutuhanDana') {
        return b.kebutuhanDana - a.kebutuhanDana;
      }
      // targetWaktu terdekat di atas, null di bawah
      if (a.targetWaktu && b.targetWaktu) {
        return a.targetWaktu.localeCompare(b.targetWaktu);
      }
      if (a.targetWaktu) return -1;
      if (b.targetWaktu) return 1;
      return b.createdAtMs - a.createdAtMs;
    });

    return list;
  }, [targets, searchQuery, sortBy]);

  const filteredTotals = useMemo(() => {
    let kebutuhan = 0;
    let pencapaian = 0;
    let kekurangan = 0;
    for (const item of sortedAndFiltered) {
      kebutuhan += item.kebutuhanDana;
      pencapaian += item.pencapaianSaatIni;
      kekurangan += Math.max(0, item.kebutuhanDana - item.pencapaianSaatIni);
    }
    return { kebutuhan, pencapaian, kekurangan };
  }, [sortedAndFiltered]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    const cleanNama = namaTarget.trim();
    const cleanDate = targetWaktu.trim();

    if (!cleanNama) {
      setFeedback({ text: 'Nama target wajib diisi.', type: 'error' });
      namaRef.current?.focus();
      return;
    }

    setIsSaving(true);
    setFeedback({ text: 'Menyimpan data target...', type: '' });

    try {
      await onSaveTarget({
        namaTarget: cleanNama,
        kebutuhanDana: previewKebutuhan,
        pencapaianSaatIni: previewPencapaian,
        targetWaktu: cleanDate || null,
      });
      setNamaTarget('');
      setKebutuhanText('');
      setPencapaianText('');
      setTargetWaktu('');
      setFeedback({ text: 'Target berhasil ditambahkan.', type: 'success' });
      namaRef.current?.focus();
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Gagal menyimpan data target.',
        type: 'error',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDownloadPdf = () => {
    if (sortedAndFiltered.length === 0) {
      setPdfStatus({ text: 'Belum ada data target untuk diunduh ke PDF.', type: 'error' });
      return;
    }
    try {
      const fileName = generateTargetsPdf(sortedAndFiltered);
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
      {/* Summary Cards matching Kas Keluarga & Neraca Aset rhythm */}
      <section
        aria-label="Ringkasan Target Dana"
        className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4"
      >
        <div className="bg-white border border-[#e7dfd8] rounded-[10px] px-5 sm:px-6 py-4.5 sm:py-5.5 flex items-end justify-between gap-4 flex-wrap">
          <div className="flex flex-col gap-1.5 min-w-0">
            <span className="text-[13px] font-medium text-[#7a6c6d]">Total Kebutuhan Dana</span>
            {isLoading ? (
              <div className="skeleton-bar h-9 w-48 max-w-full rounded-md" />
            ) : (
              <div
                aria-live="polite"
                className="font-mono tabular-nums text-[clamp(24px,3vw,32px)] font-semibold tracking-tight leading-tight text-[#1f1718] break-words"
              >
                {formatRupiah(summary.totalKebutuhan)}
              </div>
            )}
          </div>
          <span className="text-[13px] text-[#7a6c6d] whitespace-nowrap tabular-nums">
            {isLoading ? 'Memuat...' : `${targets.length} target`}
          </span>
        </div>

        <div className="bg-white border border-[#e7dfd8] rounded-[10px] px-5 sm:px-6 py-4.5 sm:py-5.5 flex flex-col gap-2.5">
          <div className="flex items-end justify-between gap-4 flex-wrap">
            <div className="flex flex-col gap-1.5 min-w-0">
              <span className="text-[13px] font-medium text-[#7a6c6d]">Pencapaian Saat Ini</span>
              {isLoading ? (
                <div className="skeleton-bar h-9 w-44 max-w-full rounded-md" />
              ) : (
                <div
                  aria-live="polite"
                  className="font-mono tabular-nums text-[clamp(24px,3vw,32px)] font-semibold tracking-tight leading-tight text-[#15803d] break-words"
                >
                  {formatRupiah(summary.totalPencapaian)}
                </div>
              )}
            </div>
            <span className="text-[13px] text-[#7a6c6d] whitespace-nowrap tabular-nums">
              {isLoading ? 'Memuat...' : `${summary.achievedCount} tercapai`}
            </span>
          </div>

          {!isLoading && targets.length > 0 && (
            <div className="flex flex-col gap-1.5 pt-1">
              <div
                aria-hidden="true"
                className="w-full h-1.5 rounded-full bg-[#efe6df] overflow-hidden"
              >
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    summary.totalKekurangan === 0 && summary.totalKebutuhan > 0
                      ? 'bg-[#15803d]'
                      : 'bg-[#6b1122]'
                  }`}
                  style={{ width: `${summary.overallPct}%` }}
                />
              </div>
              <div className="flex items-center justify-between gap-2 text-[12.5px] text-[#7a6c6d] flex-wrap">
                <span>
                  Kekurangan{' '}
                  <strong
                    className={`font-mono tabular-nums font-semibold ${
                      summary.totalKekurangan > 0 ? 'text-[#c81e1e]' : 'text-[#15803d]'
                    }`}
                  >
                    {summary.totalKekurangan > 0
                      ? formatRupiah(summary.totalKekurangan)
                      : 'Rp 0 (tercapai)'}
                  </strong>
                </span>
                <span className="font-mono tabular-nums">{formatPct(summary.overallPct)}</span>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Target Entry Form */}
      <section
        className="bg-white border border-[#e7dfd8] rounded-[10px]"
        aria-labelledby="targetFormHeading"
      >
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#e7dfd8] flex items-center justify-between gap-3 flex-wrap">
          <h2
            id="targetFormHeading"
            className="text-[15px] font-semibold tracking-tight text-[#1f1718]"
          >
            Tambah Data Target
          </h2>
          <span className="text-[13px] text-[#7a6c6d] whitespace-nowrap">
            Kekurangan dihitung otomatis
          </span>
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-4 sm:px-6 sm:py-5 flex flex-col gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_200px] gap-3.5">
            <div className="flex flex-col gap-1.5 min-w-0">
              <label htmlFor="namaTargetInput" className="text-[13px] font-medium text-[#5c4f50]">
                Nama Target
              </label>
              <input
                ref={namaRef}
                id="namaTargetInput"
                type="text"
                value={namaTarget}
                onChange={(e) => setNamaTarget(e.target.value)}
                maxLength={MAX_TARGET_NAME_LEN}
                placeholder="Contoh: Dana Darurat, Pendidikan Anak, atau Umrah"
                required
                className="w-full h-11 sm:h-10 px-3 bg-white border border-[#d6cbc4] rounded-lg text-sm text-[#1f1718] placeholder:text-[#9c8e8f] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15 transition-colors"
              />
            </div>

            <div className="flex flex-col gap-1.5 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="targetWaktuInput" className="text-[13px] font-medium text-[#5c4f50]">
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
                id="targetWaktuInput"
                type="date"
                value={targetWaktu}
                onChange={(e) => setTargetWaktu(e.target.value)}
                className="w-full h-11 sm:h-10 px-3 bg-white border border-[#d6cbc4] rounded-lg text-[13.5px] font-mono tabular-nums text-[#1f1718] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15 transition-colors"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 items-end">
            <div className="flex flex-col gap-1.5 min-w-0">
              <label htmlFor="kebutuhanDanaInput" className="text-[13px] font-medium text-[#5c4f50]">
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
                  id="kebutuhanDanaInput"
                  type="text"
                  inputMode="numeric"
                  value={kebutuhanText}
                  onChange={(e) => setKebutuhanText(formatMoneyDigits(e.target.value))}
                  placeholder="0"
                  autoComplete="off"
                  className="w-full h-11 sm:h-10 pl-9 pr-3 bg-white border border-[#d6cbc4] rounded-lg text-right font-mono tabular-nums text-sm text-[#1f1718] placeholder:text-[#9c8e8f] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15 transition-colors"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5 min-w-0">
              <label
                htmlFor="pencapaianSaatIniInput"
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
                  id="pencapaianSaatIniInput"
                  type="text"
                  inputMode="numeric"
                  value={pencapaianText}
                  onChange={(e) => setPencapaianText(formatMoneyDigits(e.target.value))}
                  placeholder="0"
                  autoComplete="off"
                  className="w-full h-11 sm:h-10 pl-9 pr-3 bg-white border border-[#d6cbc4] rounded-lg text-right font-mono tabular-nums text-sm text-[#1f1718] placeholder:text-[#9c8e8f] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15 transition-colors"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5 min-w-0">
              <span className="text-[13px] font-medium text-[#5c4f50]">Kekurangan</span>
              <div
                aria-live="polite"
                className={`w-full h-11 sm:h-10 px-3 bg-[#f4eee9] border border-[#e7dfd8] rounded-lg flex items-center justify-end font-mono tabular-nums text-sm font-semibold ${
                  previewKekurangan > 0
                    ? 'text-[#c81e1e]'
                    : previewKebutuhan > 0
                      ? 'text-[#15803d]'
                      : 'text-[#7a6c6d]'
                }`}
              >
                {previewKekurangan > 0
                  ? formatRupiah(previewKekurangan)
                  : previewKebutuhan > 0
                    ? 'Tercapai'
                    : 'Rp 0'}
              </div>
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
              {isSaving ? 'Menyimpan...' : 'Simpan Target'}
            </button>
          </div>
        </form>
      </section>

      {/* Target List Section */}
      <section
        className="bg-white border border-[#e7dfd8] rounded-[10px]"
        aria-labelledby="targetListHeading"
      >
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#e7dfd8] flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-baseline gap-2.5 flex-wrap">
              <h2
                id="targetListHeading"
                className="text-[15px] font-semibold tracking-tight text-[#1f1718]"
              >
                Daftar Target
              </h2>
              <span className="text-[13px] text-[#7a6c6d] whitespace-nowrap tabular-nums">
                {isLoading
                  ? 'Memuat...'
                  : searchQuery.trim()
                    ? `${sortedAndFiltered.length} dari ${targets.length} target`
                    : `${targets.length} target`}
              </span>
            </div>

            {targets.length > 0 && (
              <div className="relative w-full sm:w-64">
                <Search
                  aria-hidden="true"
                  className="w-4 h-4 text-[#9c8e8f] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama target atau waktu"
                  aria-label="Cari target"
                  className="w-full h-9 pl-9 pr-8 rounded-lg border border-[#d6cbc4] bg-white text-[13px] text-[#1f1718] placeholder:text-[#9c8e8f] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Bersihkan pencarian target"
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 rounded text-[#9c8e8f] hover:text-[#1f1718] inline-flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            )}
          </div>

          {targets.length > 1 && (
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[12.5px] text-[#7a6c6d]">Urutkan:</span>
              <div
                role="group"
                aria-label="Urutkan daftar target"
                className="inline-flex items-center gap-1 p-1 bg-[#f2ebe5] border border-[#e7dfd8] rounded-lg"
              >
                {(
                  [
                    { key: 'targetWaktu', label: 'Target Waktu' },
                    { key: 'kekurangan', label: 'Kekurangan' },
                    { key: 'kebutuhanDana', label: 'Kebutuhan Dana' },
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

        {isLoading ? (
          <div className="p-4 sm:px-6 space-y-3">
            {[0, 1, 2].map((idx) => (
              <div key={idx} className="skeleton-bar h-9 w-full rounded" />
            ))}
          </div>
        ) : targets.length === 0 ? (
          <div className="px-6 py-11 text-center flex flex-col items-center gap-2">
            <p className="text-[15px] font-semibold text-[#1f1718]">
              Belum ada target tercatat
            </p>
            <p className="text-[13.5px] text-[#5c4f50] max-w-lg leading-relaxed">
              Isi formulir di atas lalu tekan <strong>Simpan Target</strong> untuk mulai memantau
              kebutuhan dana, pencapaian saat ini, kekurangan otomatis, dan target waktu Anda.
            </p>
          </div>
        ) : sortedAndFiltered.length === 0 ? (
          <div className="px-6 py-10 text-center flex flex-col items-center gap-2">
            <p className="text-[14.5px] font-semibold text-[#1f1718]">
              Tidak ada target yang cocok
            </p>
            <p className="text-[13.5px] text-[#5c4f50]">
              Coba kata kunci lain atau hapus teks pencarian untuk melihat seluruh daftar target.
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full border-collapse min-w-[760px]" aria-label="Tabel Target Dana">
                <thead>
                  <tr className="bg-[#f4eee9] border-b border-[#e7dfd8] text-[12.5px] font-semibold text-[#5c4f50] whitespace-nowrap">
                    <th scope="col" className="py-3 pl-6 pr-4 text-left">
                      Nama Target
                    </th>
                    <th scope="col" className="py-3 px-4 text-right w-[150px]">
                      Kebutuhan Dana
                    </th>
                    <th scope="col" className="py-3 px-4 text-right w-[150px]">
                      Pencapaian Saat Ini
                    </th>
                    <th scope="col" className="py-3 px-4 text-right w-[150px]">
                      Kekurangan
                    </th>
                    <th scope="col" className="py-3 px-4 text-left w-[144px]">
                      Target Waktu
                    </th>
                    <th scope="col" className="py-3 pl-3 pr-6 text-right w-[92px]">
                      Aksi
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {sortedAndFiltered.map((item) => {
                    const kekurangan = Math.max(0, item.kebutuhanDana - item.pencapaianSaatIni);
                    const isAchieved =
                      item.kebutuhanDana > 0 && item.pencapaianSaatIni >= item.kebutuhanDana;
                    const pct =
                      item.kebutuhanDana > 0
                        ? Math.min(100, (item.pencapaianSaatIni / item.kebutuhanDana) * 100)
                        : 0;
                    const dateStatus = getTargetDateStatus(item.targetWaktu, isAchieved);

                    return (
                      <tr
                        key={item.id}
                        className="border-b border-[#e7dfd8] last:border-b-0 hover:bg-[#faf6f3] transition-colors"
                      >
                        <td className="py-2.5 pl-6 pr-4 min-w-[200px]">
                          <div className="text-[13.5px] font-medium text-[#1f1718] break-words">
                            {item.namaTarget}
                          </div>
                          {item.kebutuhanDana > 0 && (
                            <div className="flex items-center gap-2 mt-1.5">
                              <div
                                aria-hidden="true"
                                className="flex-1 max-w-[160px] h-1 rounded-full bg-[#efe6df] overflow-hidden"
                              >
                                <div
                                  className={`h-full rounded-full ${
                                    isAchieved ? 'bg-[#15803d]' : 'bg-[#6b1122]'
                                  }`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                              <span className="text-[11.5px] font-mono tabular-nums text-[#7a6c6d]">
                                {formatPct(pct)}
                              </span>
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-right text-[13.5px] font-mono tabular-nums text-[#1f1718] whitespace-nowrap">
                          {formatRupiah(item.kebutuhanDana)}
                        </td>
                        <td className="py-2.5 px-4 text-right text-[13.5px] font-mono tabular-nums text-[#15803d] whitespace-nowrap">
                          {formatRupiah(item.pencapaianSaatIni)}
                        </td>
                        <td
                          className={`py-2.5 px-4 text-right text-[13.5px] font-mono tabular-nums font-semibold whitespace-nowrap ${
                            kekurangan > 0
                              ? 'text-[#c81e1e]'
                              : isAchieved
                                ? 'text-[#15803d]'
                                : 'text-[#7a6c6d]'
                          }`}
                        >
                          {kekurangan > 0
                            ? formatRupiah(kekurangan)
                            : isAchieved
                              ? 'Tercapai'
                              : 'Rp 0'}
                        </td>
                        <td className="py-2.5 px-4 text-[13px] font-mono tabular-nums whitespace-nowrap">
                          <div
                            className={
                              dateStatus.tone === 'muted'
                                ? 'text-[#9c8e8f]'
                                : dateStatus.tone === 'danger'
                                  ? 'text-[#c81e1e] font-medium'
                                  : dateStatus.tone === 'warn'
                                    ? 'text-[#8f6c2f] font-medium'
                                    : dateStatus.tone === 'success'
                                      ? 'text-[#15803d] font-medium'
                                      : 'text-[#5c4f50]'
                            }
                          >
                            {dateStatus.text}
                          </div>
                          {dateStatus.note && (
                            <div
                              className={`text-[11.5px] font-sans mt-0.5 ${
                                dateStatus.tone === 'danger'
                                  ? 'text-[#c81e1e]'
                                  : dateStatus.tone === 'success'
                                    ? 'text-[#15803d]'
                                    : 'text-[#8f6c2f]'
                              }`}
                            >
                              {dateStatus.note}
                            </div>
                          )}
                        </td>
                        <td className="py-2 pl-3 pr-6 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => onEditTarget(item)}
                              aria-label={`Ubah target ${item.namaTarget}`}
                              title="Ubah"
                              className="w-8 h-8 rounded-md text-[#7a6c6d] hover:bg-[#efe6df] hover:text-[#58111e] inline-flex items-center justify-center cursor-pointer transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteTarget(item)}
                              aria-label={`Hapus target ${item.namaTarget}`}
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
                  <tr className="bg-[#f4eee9] border-t border-[#d6cbc4] text-[13.5px] font-semibold">
                    <td className="py-3 pl-6 pr-4 text-left text-[#1f1718]">
                      {searchQuery.trim()
                        ? `Total Hasil (${sortedAndFiltered.length} target)`
                        : `Total (${sortedAndFiltered.length} target)`}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#1f1718] whitespace-nowrap">
                      {formatRupiah(filteredTotals.kebutuhan)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#15803d] whitespace-nowrap">
                      {formatRupiah(filteredTotals.pencapaian)}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap ${
                        filteredTotals.kekurangan > 0 ? 'text-[#c81e1e]' : 'text-[#15803d]'
                      }`}
                    >
                      {formatRupiah(filteredTotals.kekurangan)}
                    </td>
                    <td className="py-3 px-4" colSpan={2} />
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Mobile Card List (no clipping down to 320px) */}
            <div className="sm:hidden divide-y divide-[#e7dfd8]">
              {sortedAndFiltered.map((item) => {
                const kekurangan = Math.max(0, item.kebutuhanDana - item.pencapaianSaatIni);
                const isAchieved =
                  item.kebutuhanDana > 0 && item.pencapaianSaatIni >= item.kebutuhanDana;
                const pct =
                  item.kebutuhanDana > 0
                    ? Math.min(100, (item.pencapaianSaatIni / item.kebutuhanDana) * 100)
                    : 0;
                const dateStatus = getTargetDateStatus(item.targetWaktu, isAchieved);

                return (
                  <div key={item.id} className="p-4 flex flex-col gap-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[14px] font-semibold text-[#1f1718] break-words">
                          {item.namaTarget}
                        </div>
                        <div
                          className={`text-[12.5px] mt-0.5 ${
                            dateStatus.tone === 'danger'
                              ? 'text-[#c81e1e] font-medium'
                              : dateStatus.tone === 'warn'
                                ? 'text-[#8f6c2f] font-medium'
                                : dateStatus.tone === 'success'
                                  ? 'text-[#15803d] font-medium'
                                  : 'text-[#7a6c6d]'
                          }`}
                        >
                          Target waktu {dateStatus.text}
                          {dateStatus.note ? ` (${dateStatus.note})` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onEditTarget(item)}
                          aria-label={`Ubah target ${item.namaTarget}`}
                          className="w-9 h-9 rounded-md text-[#7a6c6d] hover:bg-[#efe6df] hover:text-[#58111e] inline-flex items-center justify-center cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteTarget(item)}
                          aria-label={`Hapus target ${item.namaTarget}`}
                          className="w-9 h-9 rounded-md text-[#7a6c6d] hover:bg-red-100 hover:text-[#c81e1e] inline-flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {item.kebutuhanDana > 0 && (
                      <div className="flex items-center gap-2">
                        <div
                          aria-hidden="true"
                          className="flex-1 h-1.5 rounded-full bg-[#efe6df] overflow-hidden"
                        >
                          <div
                            className={`h-full rounded-full ${
                              isAchieved ? 'bg-[#15803d]' : 'bg-[#6b1122]'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="text-[12px] font-mono tabular-nums text-[#7a6c6d]">
                          {formatPct(pct)}
                        </span>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[12.5px] pt-0.5">
                      <div>
                        <span className="text-[#7a6c6d] block">Kebutuhan Dana</span>
                        <span className="font-mono tabular-nums font-semibold text-[#1f1718]">
                          {formatRupiah(item.kebutuhanDana)}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-[#7a6c6d] block">Pencapaian</span>
                        <span className="font-mono tabular-nums font-semibold text-[#15803d]">
                          {formatRupiah(item.pencapaianSaatIni)}
                        </span>
                      </div>
                    </div>

                    <div className="pt-1.5 border-t border-[#f0e9e3] flex items-center justify-between text-[13px]">
                      <span className="text-[#5c4f50]">Kekurangan</span>
                      <span
                        className={`font-mono tabular-nums font-semibold ${
                          kekurangan > 0
                            ? 'text-[#c81e1e]'
                            : isAchieved
                              ? 'text-[#15803d]'
                              : 'text-[#7a6c6d]'
                        }`}
                      >
                        {kekurangan > 0
                          ? formatRupiah(kekurangan)
                          : isAchieved
                            ? 'Tercapai'
                            : 'Rp 0'}
                      </span>
                    </div>
                  </div>
                );
              })}

              <div className="px-4 py-3.5 bg-[#f4eee9] flex flex-col gap-1 text-[13px] font-semibold">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#1f1718]">Kebutuhan ({sortedAndFiltered.length} target)</span>
                  <span className="font-mono tabular-nums text-[#1f1718]">
                    {formatRupiah(filteredTotals.kebutuhan)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#5c4f50] font-medium">Pencapaian</span>
                  <span className="font-mono tabular-nums text-[#15803d]">
                    {formatRupiah(filteredTotals.pencapaian)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#5c4f50] font-medium">Kekurangan</span>
                  <span
                    className={`font-mono tabular-nums ${
                      filteredTotals.kekurangan > 0 ? 'text-[#c81e1e]' : 'text-[#15803d]'
                    }`}
                  >
                    {formatRupiah(filteredTotals.kekurangan)}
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
        aria-labelledby="targetRecapHeading"
      >
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#e7dfd8] flex items-center justify-between gap-3">
          <h2
            id="targetRecapHeading"
            className="text-[15px] font-semibold tracking-tight text-[#1f1718]"
          >
            Rekap PDF Target
          </h2>
          <span className="text-[13px] text-[#7a6c6d] whitespace-nowrap tabular-nums">
            {sortedAndFiltered.length} target
          </span>
        </div>

        <div className="p-4 sm:px-6 sm:py-5 flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <p className="text-[13.5px] text-[#5c4f50]">
                Unduh tabel Target ({sortedAndFiltered.length} baris) dengan total kekurangan{' '}
                <strong
                  className={`font-mono tabular-nums font-semibold ${
                    filteredTotals.kekurangan > 0 ? 'text-[#c81e1e]' : 'text-[#15803d]'
                  }`}
                >
                  {formatRupiah(filteredTotals.kekurangan)}
                </strong>
                .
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
