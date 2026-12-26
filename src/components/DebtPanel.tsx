import React, { useMemo, useRef, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Download,
  Pencil,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  DebtInput,
  DebtRecord,
  MAX_DEBT_NAME_LEN,
  SETTLEMENT_STATUS_LABELS,
  SettlementStatus,
} from '../types/cashbook';
import {
  formatDateDisplay,
  formatMoneyDigits,
  formatRupiah,
  getDaysUntilDate,
  getTodayLocalISO,
  parseMoneyDigits,
} from '../lib/format';
import { generateDebtsPdf } from '../lib/pdfExport';

type DebtSortKey = 'tanggalJatuhTempo' | 'angsuranPerBulan' | 'namaUtang';
type StatusFilterKey = 'all' | SettlementStatus;

interface DebtPanelProps {
  debts: DebtRecord[];
  isLoading: boolean;
  onSaveDebt: (input: DebtInput) => Promise<void>;
  onToggleStatus: (debt: DebtRecord, nextStatus: SettlementStatus) => Promise<void>;
  onEditDebt: (debt: DebtRecord) => void;
  onDeleteDebt: (debt: DebtRecord) => void;
  onOpenBackup: () => void;
}

const DEFAULT_DEBT_HINT =
  'Catat angsuran per bulan, tanggal jatuh tempo, dan status pelunasan utang Anda.';

function getDueNote(
  tanggalJatuhTempo: string,
  status: SettlementStatus,
): { text: string; note: string; tone: 'normal' | 'warn' | 'danger' | 'success' } {
  const formatted = formatDateDisplay(tanggalJatuhTempo);
  if (status === 'lunas') {
    return { text: formatted, note: 'Sudah lunas', tone: 'success' };
  }
  const diff = getDaysUntilDate(tanggalJatuhTempo);
  if (diff === null) {
    return { text: formatted, note: '', tone: 'normal' };
  }
  if (diff < 0) {
    return { text: formatted, note: `Lewat ${Math.abs(diff)} hari`, tone: 'danger' };
  }
  if (diff === 0) {
    return { text: formatted, note: 'Jatuh tempo hari ini', tone: 'danger' };
  }
  if (diff <= 7) {
    return { text: formatted, note: `${diff} hari lagi`, tone: 'warn' };
  }
  return { text: formatted, note: '', tone: 'normal' };
}

export function DebtPanel({
  debts,
  isLoading,
  onSaveDebt,
  onToggleStatus,
  onEditDebt,
  onDeleteDebt,
  onOpenBackup,
}: DebtPanelProps) {
  const [namaUtang, setNamaUtang] = useState('');
  const [angsuranText, setAngsuranText] = useState('');
  const [tanggalJatuhTempo, setTanggalJatuhTempo] = useState(getTodayLocalISO);
  const [status, setStatus] = useState<SettlementStatus>('belum_lunas');
  const [isSaving, setIsSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ text: string; type: '' | 'error' | 'success' }>({
    text: DEFAULT_DEBT_HINT,
    type: '',
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilterKey>('all');
  const [sortBy, setSortBy] = useState<DebtSortKey>('tanggalJatuhTempo');
  const [pdfStatus, setPdfStatus] = useState<{ text: string; type: '' | 'error' | 'success' }>({
    text: '',
    type: '',
  });

  const namaRef = useRef<HTMLInputElement>(null);

  const summary = useMemo(() => {
    let activeTotal = 0;
    let activeCount = 0;
    let paidCount = 0;
    let overdueCount = 0;
    let dueSoonCount = 0;

    for (const item of debts) {
      if (item.status === 'belum_lunas') {
        activeTotal += item.angsuranPerBulan;
        activeCount += 1;
        const diff = getDaysUntilDate(item.tanggalJatuhTempo);
        if (diff !== null) {
          if (diff <= 0) overdueCount += 1;
          else if (diff <= 7) dueSoonCount += 1;
        }
      } else {
        paidCount += 1;
      }
    }

    return { activeTotal, activeCount, paidCount, overdueCount, dueSoonCount };
  }, [debts]);

  const sortedAndFiltered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = debts.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.namaUtang.toLowerCase().includes(q) ||
        formatDateDisplay(item.tanggalJatuhTempo).toLowerCase().includes(q) ||
        SETTLEMENT_STATUS_LABELS[item.status].toLowerCase().includes(q)
      );
    });

    list.sort((a, b) => {
      if (sortBy === 'angsuranPerBulan') {
        return b.angsuranPerBulan - a.angsuranPerBulan;
      }
      if (sortBy === 'namaUtang') {
        return a.namaUtang.localeCompare(b.namaUtang, 'id-ID');
      }
      // Belum lunas di atas, lalu jatuh tempo terdekat
      if (a.status !== b.status) {
        return a.status === 'belum_lunas' ? -1 : 1;
      }
      return a.tanggalJatuhTempo.localeCompare(b.tanggalJatuhTempo);
    });

    return list;
  }, [debts, searchQuery, statusFilter, sortBy]);

  const filteredTotals = useMemo(() => {
    let activeTotal = 0;
    let allTotal = 0;
    for (const item of sortedAndFiltered) {
      allTotal += item.angsuranPerBulan;
      if (item.status === 'belum_lunas') {
        activeTotal += item.angsuranPerBulan;
      }
    }
    return { activeTotal, allTotal };
  }, [sortedAndFiltered]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    const cleanNama = namaUtang.trim();
    const cleanDate = tanggalJatuhTempo.trim();
    const angsuranVal = parseMoneyDigits(angsuranText);

    if (!cleanNama) {
      setFeedback({ text: 'Nama utang / pemberi pinjaman wajib diisi.', type: 'error' });
      namaRef.current?.focus();
      return;
    }
    if (!cleanDate) {
      setFeedback({ text: 'Tanggal jatuh tempo wajib diisi.', type: 'error' });
      return;
    }

    setIsSaving(true);
    setFeedback({ text: 'Menyimpan data utang...', type: '' });

    try {
      await onSaveDebt({
        namaUtang: cleanNama,
        angsuranPerBulan: angsuranVal,
        tanggalJatuhTempo: cleanDate,
        status,
      });
      setNamaUtang('');
      setAngsuranText('');
      setStatus('belum_lunas');
      setFeedback({ text: 'Catatan utang berhasil ditambahkan.', type: 'success' });
      namaRef.current?.focus();
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Gagal menyimpan data utang.',
        type: 'error',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleQuickToggle = async (item: DebtRecord) => {
    if (togglingId) return;
    const nextStatus: SettlementStatus = item.status === 'lunas' ? 'belum_lunas' : 'lunas';
    setTogglingId(item.id);
    try {
      await onToggleStatus(item, nextStatus);
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Gagal mengubah status utang.',
        type: 'error',
      });
    } finally {
      setTogglingId(null);
    }
  };

  const handleDownloadPdf = () => {
    if (sortedAndFiltered.length === 0) {
      setPdfStatus({ text: 'Belum ada data utang untuk diunduh ke PDF.', type: 'error' });
      return;
    }
    try {
      const fileName = generateDebtsPdf(sortedAndFiltered);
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
      {/* Summary Cards */}
      <section
        aria-label="Ringkasan Utang"
        className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4"
      >
        <div className="bg-white border border-[#e7dfd8] rounded-[10px] px-5 sm:px-6 py-4.5 sm:py-5.5 flex items-end justify-between gap-4 flex-wrap">
          <div className="flex flex-col gap-1.5 min-w-0">
            <span className="text-[13px] font-medium text-[#7a6c6d]">
              Angsuran / Bulan (Belum Lunas)
            </span>
            {isLoading ? (
              <div className="skeleton-bar h-9 w-48 max-w-full rounded-md" />
            ) : (
              <div
                aria-live="polite"
                className={`font-mono tabular-nums text-[clamp(24px,3vw,32px)] font-semibold tracking-tight leading-tight break-words ${
                  summary.activeTotal > 0 ? 'text-[#c81e1e]' : 'text-[#15803d]'
                }`}
              >
                {formatRupiah(summary.activeTotal)}
              </div>
            )}
          </div>
          <span className="text-[13px] text-[#7a6c6d] whitespace-nowrap tabular-nums">
            {isLoading ? 'Memuat...' : `${summary.activeCount} belum lunas`}
          </span>
        </div>

        <div className="bg-white border border-[#e7dfd8] rounded-[10px] px-5 sm:px-6 py-4.5 sm:py-5.5 flex flex-col justify-between gap-2">
          <div className="flex items-end justify-between gap-4 flex-wrap">
            <div className="flex flex-col gap-1.5 min-w-0">
              <span className="text-[13px] font-medium text-[#7a6c6d]">Status Utang</span>
              {isLoading ? (
                <div className="skeleton-bar h-9 w-44 max-w-full rounded-md" />
              ) : (
                <div
                  aria-live="polite"
                  className="text-[clamp(20px,2.5vw,26px)] font-semibold tracking-tight leading-tight text-[#1f1718] flex items-baseline gap-2 flex-wrap"
                >
                  <span className={summary.activeCount > 0 ? 'text-[#c81e1e]' : 'text-[#1f1718]'}>
                    {summary.activeCount} Belum Lunas
                  </span>
                  <span aria-hidden="true" className="text-[#c7bcb4] font-normal">
                    ·
                  </span>
                  <span className="text-[#15803d]">{summary.paidCount} Lunas</span>
                </div>
              )}
            </div>
            <span className="text-[13px] text-[#7a6c6d] whitespace-nowrap tabular-nums">
              {isLoading ? 'Memuat...' : `${debts.length} catatan`}
            </span>
          </div>

          {!isLoading && (summary.overdueCount > 0 || summary.dueSoonCount > 0) && (
            <div className="text-[12.5px] flex flex-wrap gap-x-3 gap-y-0.5 pt-0.5">
              {summary.overdueCount > 0 && (
                <span className="text-[#c81e1e] font-medium">
                  {summary.overdueCount} jatuh tempo hari ini / lewat
                </span>
              )}
              {summary.dueSoonCount > 0 && (
                <span className="text-[#8f6c2f] font-medium">
                  {summary.dueSoonCount} jatuh tempo ≤ 7 hari
                </span>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Debt Entry Form */}
      <section
        className="bg-white border border-[#e7dfd8] rounded-[10px]"
        aria-labelledby="debtFormHeading"
      >
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#e7dfd8] flex items-center justify-between gap-3 flex-wrap">
          <h2
            id="debtFormHeading"
            className="text-[15px] font-semibold tracking-tight text-[#1f1718]"
          >
            Tambah Data Utang
          </h2>
          <span className="text-[13px] text-[#7a6c6d] whitespace-nowrap">
            Cicilan &amp; tanggal jatuh tempo
          </span>
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-4 sm:px-6 sm:py-5 flex flex-col gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_200px] gap-3.5">
            <div className="flex flex-col gap-1.5 min-w-0">
              <label htmlFor="namaUtangInput" className="text-[13px] font-medium text-[#5c4f50]">
                Nama Utang / Pemberi Pinjaman
              </label>
              <input
                ref={namaRef}
                id="namaUtangInput"
                type="text"
                value={namaUtang}
                onChange={(e) => setNamaUtang(e.target.value)}
                maxLength={MAX_DEBT_NAME_LEN}
                placeholder="Contoh: KPR Bank, Cicilan Motor, atau Pinjaman Keluarga"
                required
                className="w-full h-11 sm:h-10 px-3 bg-white border border-[#d6cbc4] rounded-lg text-sm text-[#1f1718] placeholder:text-[#9c8e8f] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15 transition-colors"
              />
            </div>

            <div className="flex flex-col gap-1.5 min-w-0">
              <label htmlFor="debtDueDateInput" className="text-[13px] font-medium text-[#5c4f50]">
                Tanggal Jatuh Tempo
              </label>
              <input
                id="debtDueDateInput"
                type="date"
                value={tanggalJatuhTempo}
                onChange={(e) => setTanggalJatuhTempo(e.target.value)}
                required
                className="w-full h-11 sm:h-10 px-3 bg-white border border-[#d6cbc4] rounded-lg text-[13.5px] font-mono tabular-nums text-[#1f1718] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15 transition-colors"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
            <div className="flex flex-col gap-1.5 min-w-0">
              <label htmlFor="angsuranInput" className="text-[13px] font-medium text-[#5c4f50]">
                Angsuran / Bulan
              </label>
              <div className="relative flex items-center">
                <span
                  aria-hidden="true"
                  className="absolute left-3 font-mono text-[12.5px] font-medium text-[#7a6c6d] pointer-events-none select-none"
                >
                  Rp
                </span>
                <input
                  id="angsuranInput"
                  type="text"
                  inputMode="numeric"
                  value={angsuranText}
                  onChange={(e) => setAngsuranText(formatMoneyDigits(e.target.value))}
                  placeholder="0"
                  autoComplete="off"
                  className="w-full h-11 sm:h-10 pl-9 pr-3 bg-white border border-[#d6cbc4] rounded-lg text-right font-mono tabular-nums text-sm text-[#1f1718] placeholder:text-[#9c8e8f] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15 transition-colors"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5 min-w-0">
              <span id="debtStatusLabel" className="text-[13px] font-medium text-[#5c4f50]">
                Status
              </span>
              <div
                role="radiogroup"
                aria-labelledby="debtStatusLabel"
                className="grid grid-cols-2 gap-2"
              >
                {(['belum_lunas', 'lunas'] as const).map((opt) => {
                  const selected = status === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setStatus(opt)}
                      className={`h-11 sm:h-10 px-3 rounded-lg border text-[13.5px] font-semibold cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#6b1122]/20 ${
                        selected
                          ? opt === 'lunas'
                            ? 'bg-[#ecfdf3] border-[#15803d] text-[#15803d]'
                            : 'bg-[#fef2f2] border-[#c81e1e] text-[#c81e1e]'
                          : 'bg-white border-[#d6cbc4] text-[#5c4f50] hover:bg-[#faf6f3]'
                      }`}
                    >
                      {SETTLEMENT_STATUS_LABELS[opt]}
                    </button>
                  );
                })}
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
              {isSaving ? 'Menyimpan...' : 'Simpan Utang'}
            </button>
          </div>
        </form>
      </section>

      {/* Debt List Section */}
      <section
        className="bg-white border border-[#e7dfd8] rounded-[10px]"
        aria-labelledby="debtListHeading"
      >
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#e7dfd8] flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-baseline gap-2.5 flex-wrap">
              <h2
                id="debtListHeading"
                className="text-[15px] font-semibold tracking-tight text-[#1f1718]"
              >
                Daftar Utang
              </h2>
              <span className="text-[13px] text-[#7a6c6d] whitespace-nowrap tabular-nums">
                {isLoading
                  ? 'Memuat...'
                  : searchQuery.trim() || statusFilter !== 'all'
                    ? `${sortedAndFiltered.length} dari ${debts.length} utang`
                    : `${debts.length} utang`}
              </span>
            </div>

            {debts.length > 0 && (
              <div className="relative w-full sm:w-64">
                <Search
                  aria-hidden="true"
                  className="w-4 h-4 text-[#9c8e8f] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama utang atau tanggal"
                  aria-label="Cari utang"
                  className="w-full h-9 pl-9 pr-8 rounded-lg border border-[#d6cbc4] bg-white text-[13px] text-[#1f1718] placeholder:text-[#9c8e8f] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Bersihkan pencarian utang"
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 rounded text-[#9c8e8f] hover:text-[#1f1718] inline-flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            )}
          </div>

          {debts.length > 0 && (
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div
                role="group"
                aria-label="Filter status utang"
                className="inline-flex items-center gap-1 p-1 bg-[#f2ebe5] border border-[#e7dfd8] rounded-lg"
              >
                {(
                  [
                    { key: 'all', label: 'Semua' },
                    { key: 'belum_lunas', label: 'Belum Lunas' },
                    { key: 'lunas', label: 'Lunas' },
                  ] as const
                ).map((opt) => {
                  const selected = statusFilter === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setStatusFilter(opt.key)}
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

              {debts.length > 1 && (
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[12.5px] text-[#7a6c6d]">Urutkan:</span>
                  <div
                    role="group"
                    aria-label="Urutkan daftar utang"
                    className="inline-flex items-center gap-1 p-1 bg-[#f2ebe5] border border-[#e7dfd8] rounded-lg"
                  >
                    {(
                      [
                        { key: 'tanggalJatuhTempo', label: 'Jatuh Tempo' },
                        { key: 'angsuranPerBulan', label: 'Angsuran' },
                        { key: 'namaUtang', label: 'Nama' },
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
        ) : debts.length === 0 ? (
          <div className="px-6 py-11 text-center flex flex-col items-center gap-2">
            <p className="text-[15px] font-semibold text-[#1f1718]">Belum ada utang tercatat</p>
            <p className="text-[13.5px] text-[#5c4f50] max-w-lg leading-relaxed">
              Isi formulir di atas lalu tekan <strong>Simpan Utang</strong> untuk mulai memantau
              angsuran bulanan, tanggal jatuh tempo, dan status pelunasan Anda.
            </p>
          </div>
        ) : sortedAndFiltered.length === 0 ? (
          <div className="px-6 py-10 text-center flex flex-col items-center gap-2">
            <p className="text-[14.5px] font-semibold text-[#1f1718]">
              Tidak ada utang yang cocok
            </p>
            <p className="text-[13.5px] text-[#5c4f50]">
              Coba ubah filter status atau kata kunci pencarian untuk melihat daftar lainnya.
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full border-collapse min-w-[720px]" aria-label="Tabel Daftar Utang">
                <thead>
                  <tr className="bg-[#f4eee9] border-b border-[#e7dfd8] text-[12.5px] font-semibold text-[#5c4f50] whitespace-nowrap">
                    <th scope="col" className="py-3 pl-6 pr-4 text-left">
                      Nama Utang / Pemberi
                    </th>
                    <th scope="col" className="py-3 px-4 text-right w-[160px]">
                      Angsuran / Bulan
                    </th>
                    <th scope="col" className="py-3 px-4 text-left w-[170px]">
                      Tanggal Jatuh Tempo
                    </th>
                    <th scope="col" className="py-3 px-4 text-left w-[130px]">
                      Status
                    </th>
                    <th scope="col" className="py-3 pl-3 pr-6 text-right w-[136px]">
                      Aksi
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {sortedAndFiltered.map((item) => {
                    const due = getDueNote(item.tanggalJatuhTempo, item.status);
                    const isLunas = item.status === 'lunas';
                    return (
                      <tr
                        key={item.id}
                        className="border-b border-[#e7dfd8] last:border-b-0 hover:bg-[#faf6f3] transition-colors"
                      >
                        <td className="py-2.5 pl-6 pr-4 text-[13.5px] font-medium text-[#1f1718] break-words">
                          {item.namaUtang}
                        </td>
                        <td className="py-2.5 px-4 text-right text-[13.5px] font-mono tabular-nums font-semibold text-[#1f1718] whitespace-nowrap">
                          {formatRupiah(item.angsuranPerBulan)}
                        </td>
                        <td className="py-2.5 px-4 text-[13px] font-mono tabular-nums whitespace-nowrap">
                          <div
                            className={
                              due.tone === 'danger'
                                ? 'text-[#c81e1e] font-medium'
                                : due.tone === 'warn'
                                  ? 'text-[#8f6c2f] font-medium'
                                  : due.tone === 'success'
                                    ? 'text-[#15803d]'
                                    : 'text-[#5c4f50]'
                            }
                          >
                            {due.text}
                          </div>
                          {due.note && (
                            <div
                              className={`text-[11.5px] font-sans mt-0.5 ${
                                due.tone === 'danger'
                                  ? 'text-[#c81e1e]'
                                  : due.tone === 'warn'
                                    ? 'text-[#8f6c2f]'
                                    : 'text-[#15803d]'
                              }`}
                            >
                              {due.note}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <span
                            className={`text-[13px] font-semibold ${
                              isLunas ? 'text-[#15803d]' : 'text-[#c81e1e]'
                            }`}
                          >
                            {SETTLEMENT_STATUS_LABELS[item.status]}
                          </span>
                        </td>
                        <td className="py-2 pl-3 pr-6 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => handleQuickToggle(item)}
                              disabled={togglingId === item.id}
                              aria-label={
                                isLunas
                                  ? `Ubah ${item.namaUtang} menjadi Belum Lunas`
                                  : `Tandai ${item.namaUtang} Lunas`
                              }
                              title={isLunas ? 'Kembalikan ke Belum Lunas' : 'Tandai Lunas'}
                              className={`w-8 h-8 rounded-md inline-flex items-center justify-center cursor-pointer disabled:opacity-50 transition-colors ${
                                isLunas
                                  ? 'text-[#7a6c6d] hover:bg-[#efe6df] hover:text-[#58111e]'
                                  : 'text-[#15803d] hover:bg-[#ecfdf3]'
                              }`}
                            >
                              {isLunas ? (
                                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                              ) : (
                                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => onEditDebt(item)}
                              aria-label={`Ubah utang ${item.namaUtang}`}
                              title="Ubah"
                              className="w-8 h-8 rounded-md text-[#7a6c6d] hover:bg-[#efe6df] hover:text-[#58111e] inline-flex items-center justify-center cursor-pointer transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteDebt(item)}
                              aria-label={`Hapus utang ${item.namaUtang}`}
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
                      Total Angsuran ({sortedAndFiltered.length} utang)
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#1f1718] whitespace-nowrap">
                      {formatRupiah(filteredTotals.allTotal)}
                    </td>
                    <td className="py-3 px-4 text-[12.5px] font-medium text-[#5c4f50]" colSpan={3}>
                      Belum lunas:{' '}
                      <strong className="font-mono tabular-nums text-[#c81e1e]">
                        {formatRupiah(filteredTotals.activeTotal)}
                      </strong>
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="sm:hidden divide-y divide-[#e7dfd8]">
              {sortedAndFiltered.map((item) => {
                const due = getDueNote(item.tanggalJatuhTempo, item.status);
                const isLunas = item.status === 'lunas';
                return (
                  <div key={item.id} className="p-4 flex flex-col gap-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[14px] font-semibold text-[#1f1718] break-words">
                          {item.namaUtang}
                        </div>
                        <div
                          className={`text-[12.5px] mt-0.5 font-semibold ${
                            isLunas ? 'text-[#15803d]' : 'text-[#c81e1e]'
                          }`}
                        >
                          {SETTLEMENT_STATUS_LABELS[item.status]}
                        </div>
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleQuickToggle(item)}
                          disabled={togglingId === item.id}
                          aria-label={
                            isLunas
                              ? `Ubah ${item.namaUtang} menjadi Belum Lunas`
                              : `Tandai ${item.namaUtang} Lunas`
                          }
                          className={`w-9 h-9 rounded-md inline-flex items-center justify-center cursor-pointer disabled:opacity-50 ${
                            isLunas
                              ? 'text-[#7a6c6d] hover:bg-[#efe6df] hover:text-[#58111e]'
                              : 'text-[#15803d] hover:bg-[#ecfdf3]'
                          }`}
                        >
                          {isLunas ? (
                            <RotateCcw className="w-4 h-4" aria-hidden="true" />
                          ) : (
                            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditDebt(item)}
                          aria-label={`Ubah utang ${item.namaUtang}`}
                          className="w-9 h-9 rounded-md text-[#7a6c6d] hover:bg-[#efe6df] hover:text-[#58111e] inline-flex items-center justify-center cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteDebt(item)}
                          aria-label={`Hapus utang ${item.namaUtang}`}
                          className="w-9 h-9 rounded-md text-[#7a6c6d] hover:bg-red-100 hover:text-[#c81e1e] inline-flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 pt-1 text-[13px] border-t border-[#f0e9e3]">
                      <div
                        className={`min-w-0 ${
                          due.tone === 'danger'
                            ? 'text-[#c81e1e] font-medium'
                            : due.tone === 'warn'
                              ? 'text-[#8f6c2f] font-medium'
                              : due.tone === 'success'
                                ? 'text-[#15803d]'
                                : 'text-[#7a6c6d]'
                        }`}
                      >
                        Jatuh tempo {due.text}
                        {due.note ? ` · ${due.note}` : ''}
                      </div>
                      <span className="font-mono tabular-nums font-semibold text-[#1f1718] whitespace-nowrap shrink-0">
                        {formatRupiah(item.angsuranPerBulan)}
                      </span>
                    </div>
                  </div>
                );
              })}

              <div className="px-4 py-3.5 bg-[#f4eee9] flex flex-col gap-1 text-[13px] font-semibold">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#1f1718]">
                    Total ({sortedAndFiltered.length} utang)
                  </span>
                  <span className="font-mono tabular-nums text-[#1f1718]">
                    {formatRupiah(filteredTotals.allTotal)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#5c4f50] font-medium">Belum Lunas</span>
                  <span className="font-mono tabular-nums text-[#c81e1e]">
                    {formatRupiah(filteredTotals.activeTotal)}
                  </span>
                </div>
              </div>
            </div>
          </>
        )}
      </section>

      {/* Rekap PDF + Cadangan & Pulihkan Data */}
      <section
        className="bg-white border border-[#e7dfd8] rounded-[10px]"
        aria-labelledby="debtRecapHeading"
      >
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#e7dfd8] flex items-center justify-between gap-3">
          <h2
            id="debtRecapHeading"
            className="text-[15px] font-semibold tracking-tight text-[#1f1718]"
          >
            Rekap PDF Utang
          </h2>
          <span className="text-[13px] text-[#7a6c6d] whitespace-nowrap tabular-nums">
            {sortedAndFiltered.length} utang
          </span>
        </div>

        <div className="p-4 sm:px-6 sm:py-5 flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-[13.5px] text-[#5c4f50] min-w-0">
              Unduh daftar Utang ({sortedAndFiltered.length} baris) dengan angsuran belum lunas{' '}
              <strong
                className={`font-mono tabular-nums font-semibold ${
                  filteredTotals.activeTotal > 0 ? 'text-[#c81e1e]' : 'text-[#15803d]'
                }`}
              >
                {formatRupiah(filteredTotals.activeTotal)}
              </strong>{' '}
              per bulan.
            </p>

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
