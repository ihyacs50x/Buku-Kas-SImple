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
  MAX_RECEIVABLE_NAME_LEN,
  MAX_RECEIVABLE_PLAN_LEN,
  MAX_RECEIVABLE_PURPOSE_LEN,
  ReceivableInput,
  ReceivableRecord,
  SETTLEMENT_STATUS_LABELS,
  SettlementStatus,
} from '../types/cashbook';
import {
  formatDateDisplay,
  formatMoneyDigits,
  formatRupiah,
  getTodayLocalISO,
  parseMoneyDigits,
} from '../lib/format';
import { generateReceivablesPdf } from '../lib/pdfExport';

type ReceivableSortKey = 'tanggalPinjamDesc' | 'tanggalPinjamAsc' | 'jumlahDesc';
type StatusFilterKey = 'all' | SettlementStatus;

interface ReceivablePanelProps {
  receivables: ReceivableRecord[];
  isLoading: boolean;
  onSaveReceivable: (input: ReceivableInput) => Promise<void>;
  onToggleStatus: (
    receivable: ReceivableRecord,
    nextStatus: SettlementStatus,
  ) => Promise<void>;
  onEditReceivable: (receivable: ReceivableRecord) => void;
  onDeleteReceivable: (receivable: ReceivableRecord) => void;
  onOpenBackup: () => void;
}

const DEFAULT_RECEIVABLE_HINT =
  'Catat uang yang dipinjam pihak lain lengkap dengan keperluan, rencana bayar, dan status.';

export function ReceivablePanel({
  receivables,
  isLoading,
  onSaveReceivable,
  onToggleStatus,
  onEditReceivable,
  onDeleteReceivable,
  onOpenBackup,
}: ReceivablePanelProps) {
  const [tanggalPinjam, setTanggalPinjam] = useState(getTodayLocalISO);
  const [namaPeminjam, setNamaPeminjam] = useState('');
  const [keperluan, setKeperluan] = useState('');
  const [jumlahText, setJumlahText] = useState('');
  const [rencanaBayar, setRencanaBayar] = useState('');
  const [status, setStatus] = useState<SettlementStatus>('belum_lunas');
  const [isSaving, setIsSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ text: string; type: '' | 'error' | 'success' }>({
    text: DEFAULT_RECEIVABLE_HINT,
    type: '',
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilterKey>('all');
  const [sortBy, setSortBy] = useState<ReceivableSortKey>('tanggalPinjamDesc');
  const [pdfStatus, setPdfStatus] = useState<{ text: string; type: '' | 'error' | 'success' }>({
    text: '',
    type: '',
  });

  const peminjamRef = useRef<HTMLInputElement>(null);

  const summary = useMemo(() => {
    let unpaidTotal = 0;
    let unpaidCount = 0;
    let paidTotal = 0;
    let paidCount = 0;

    for (const item of receivables) {
      if (item.status === 'belum_lunas') {
        unpaidTotal += item.jumlah;
        unpaidCount += 1;
      } else {
        paidTotal += item.jumlah;
        paidCount += 1;
      }
    }

    return { unpaidTotal, unpaidCount, paidTotal, paidCount };
  }, [receivables]);

  const sortedAndFiltered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = receivables.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.namaPeminjam.toLowerCase().includes(q) ||
        item.keperluan.toLowerCase().includes(q) ||
        item.rencanaBayar.toLowerCase().includes(q) ||
        formatDateDisplay(item.tanggalPinjam).toLowerCase().includes(q) ||
        SETTLEMENT_STATUS_LABELS[item.status].toLowerCase().includes(q)
      );
    });

    list.sort((a, b) => {
      if (sortBy === 'jumlahDesc') {
        return b.jumlah - a.jumlah;
      }
      if (sortBy === 'tanggalPinjamAsc') {
        return a.tanggalPinjam.localeCompare(b.tanggalPinjam);
      }
      const dateCmp = b.tanggalPinjam.localeCompare(a.tanggalPinjam);
      if (dateCmp !== 0) return dateCmp;
      return b.createdAtMs - a.createdAtMs;
    });

    return list;
  }, [receivables, searchQuery, statusFilter, sortBy]);

  const filteredTotals = useMemo(() => {
    let unpaid = 0;
    let total = 0;
    for (const item of sortedAndFiltered) {
      total += item.jumlah;
      if (item.status === 'belum_lunas') {
        unpaid += item.jumlah;
      }
    }
    return { unpaid, total };
  }, [sortedAndFiltered]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    const cleanDate = tanggalPinjam.trim();
    const cleanPeminjam = namaPeminjam.trim();
    const cleanKeperluan = keperluan.trim();
    const cleanRencana = rencanaBayar.trim();
    const jumlahVal = parseMoneyDigits(jumlahText);

    if (!cleanDate) {
      setFeedback({ text: 'Tanggal pinjam wajib diisi.', type: 'error' });
      return;
    }
    if (!cleanPeminjam) {
      setFeedback({ text: 'Nama peminjam wajib diisi.', type: 'error' });
      peminjamRef.current?.focus();
      return;
    }
    if (!cleanKeperluan) {
      setFeedback({ text: 'Keperluan pinjaman wajib diisi.', type: 'error' });
      return;
    }

    setIsSaving(true);
    setFeedback({ text: 'Menyimpan data piutang...', type: '' });

    try {
      await onSaveReceivable({
        tanggalPinjam: cleanDate,
        namaPeminjam: cleanPeminjam,
        keperluan: cleanKeperluan,
        jumlah: jumlahVal,
        rencanaBayar: cleanRencana,
        status,
      });
      setNamaPeminjam('');
      setKeperluan('');
      setJumlahText('');
      setRencanaBayar('');
      setStatus('belum_lunas');
      setFeedback({ text: 'Catatan piutang berhasil ditambahkan.', type: 'success' });
      peminjamRef.current?.focus();
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Gagal menyimpan data piutang.',
        type: 'error',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleQuickToggle = async (item: ReceivableRecord) => {
    if (togglingId) return;
    const nextStatus: SettlementStatus = item.status === 'lunas' ? 'belum_lunas' : 'lunas';
    setTogglingId(item.id);
    try {
      await onToggleStatus(item, nextStatus);
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Gagal mengubah status piutang.',
        type: 'error',
      });
    } finally {
      setTogglingId(null);
    }
  };

  const handleDownloadPdf = () => {
    if (sortedAndFiltered.length === 0) {
      setPdfStatus({ text: 'Belum ada data piutang untuk diunduh ke PDF.', type: 'error' });
      return;
    }
    try {
      const fileName = generateReceivablesPdf(sortedAndFiltered);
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
        aria-label="Ringkasan Piutang"
        className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4"
      >
        <div className="bg-white border border-[#e7dfd8] rounded-[10px] px-5 sm:px-6 py-4.5 sm:py-5.5 flex items-end justify-between gap-4 flex-wrap">
          <div className="flex flex-col gap-1.5 min-w-0">
            <span className="text-[13px] font-medium text-[#7a6c6d]">Piutang Belum Lunas</span>
            {isLoading ? (
              <div className="skeleton-bar h-9 w-48 max-w-full rounded-md" />
            ) : (
              <div
                aria-live="polite"
                className={`font-mono tabular-nums text-[clamp(24px,3vw,32px)] font-semibold tracking-tight leading-tight break-words ${
                  summary.unpaidTotal > 0 ? 'text-[#c81e1e]' : 'text-[#15803d]'
                }`}
              >
                {formatRupiah(summary.unpaidTotal)}
              </div>
            )}
          </div>
          <span className="text-[13px] text-[#7a6c6d] whitespace-nowrap tabular-nums">
            {isLoading ? 'Memuat...' : `${summary.unpaidCount} belum lunas`}
          </span>
        </div>

        <div className="bg-white border border-[#e7dfd8] rounded-[10px] px-5 sm:px-6 py-4.5 sm:py-5.5 flex items-end justify-between gap-4 flex-wrap">
          <div className="flex flex-col gap-1.5 min-w-0">
            <span className="text-[13px] font-medium text-[#7a6c6d]">Sudah Kembali (Lunas)</span>
            {isLoading ? (
              <div className="skeleton-bar h-9 w-44 max-w-full rounded-md" />
            ) : (
              <div
                aria-live="polite"
                className="font-mono tabular-nums text-[clamp(24px,3vw,32px)] font-semibold tracking-tight leading-tight text-[#15803d] break-words"
              >
                {formatRupiah(summary.paidTotal)}
              </div>
            )}
          </div>
          <span className="text-[13px] text-[#7a6c6d] whitespace-nowrap tabular-nums">
            {isLoading ? 'Memuat...' : `${summary.paidCount} lunas`}
          </span>
        </div>
      </section>

      {/* Receivable Entry Form */}
      <section
        className="bg-white border border-[#e7dfd8] rounded-[10px]"
        aria-labelledby="receivableFormHeading"
      >
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#e7dfd8] flex items-center justify-between gap-3 flex-wrap">
          <h2
            id="receivableFormHeading"
            className="text-[15px] font-semibold tracking-tight text-[#1f1718]"
          >
            Tambah Data Piutang
          </h2>
          <span className="text-[13px] text-[#7a6c6d] whitespace-nowrap">
            Rencana bayar bebas teks
          </span>
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-4 sm:px-6 sm:py-5 flex flex-col gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-[190px_minmax(0,1fr)] gap-3.5">
            <div className="flex flex-col gap-1.5 min-w-0">
              <label htmlFor="tanggalPinjamInput" className="text-[13px] font-medium text-[#5c4f50]">
                Tanggal Pinjam
              </label>
              <input
                id="tanggalPinjamInput"
                type="date"
                value={tanggalPinjam}
                onChange={(e) => setTanggalPinjam(e.target.value)}
                required
                className="w-full h-11 sm:h-10 px-3 bg-white border border-[#d6cbc4] rounded-lg text-[13.5px] font-mono tabular-nums text-[#1f1718] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15 transition-colors"
              />
            </div>

            <div className="flex flex-col gap-1.5 min-w-0">
              <label htmlFor="namaPeminjamInput" className="text-[13px] font-medium text-[#5c4f50]">
                Nama Peminjam
              </label>
              <input
                ref={peminjamRef}
                id="namaPeminjamInput"
                type="text"
                value={namaPeminjam}
                onChange={(e) => setNamaPeminjam(e.target.value)}
                maxLength={MAX_RECEIVABLE_NAME_LEN}
                placeholder="Contoh: Pak Budi, Rekan Kerja, atau Adik"
                required
                className="w-full h-11 sm:h-10 px-3 bg-white border border-[#d6cbc4] rounded-lg text-sm text-[#1f1718] placeholder:text-[#9c8e8f] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15 transition-colors"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_220px] gap-3.5">
            <div className="flex flex-col gap-1.5 min-w-0">
              <label htmlFor="keperluanInput" className="text-[13px] font-medium text-[#5c4f50]">
                Keperluan
              </label>
              <input
                id="keperluanInput"
                type="text"
                value={keperluan}
                onChange={(e) => setKeperluan(e.target.value)}
                maxLength={MAX_RECEIVABLE_PURPOSE_LEN}
                placeholder="Contoh: Modal usaha, biaya sekolah, atau keperluan mendadak"
                required
                className="w-full h-11 sm:h-10 px-3 bg-white border border-[#d6cbc4] rounded-lg text-sm text-[#1f1718] placeholder:text-[#9c8e8f] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15 transition-colors"
              />
            </div>

            <div className="flex flex-col gap-1.5 min-w-0">
              <label htmlFor="jumlahPiutangInput" className="text-[13px] font-medium text-[#5c4f50]">
                Jumlah
              </label>
              <div className="relative flex items-center">
                <span
                  aria-hidden="true"
                  className="absolute left-3 font-mono text-[12.5px] font-medium text-[#7a6c6d] pointer-events-none select-none"
                >
                  Rp
                </span>
                <input
                  id="jumlahPiutangInput"
                  type="text"
                  inputMode="numeric"
                  value={jumlahText}
                  onChange={(e) => setJumlahText(formatMoneyDigits(e.target.value))}
                  placeholder="0"
                  autoComplete="off"
                  className="w-full h-11 sm:h-10 pl-9 pr-3 bg-white border border-[#d6cbc4] rounded-lg text-right font-mono tabular-nums text-sm text-[#1f1718] placeholder:text-[#9c8e8f] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15 transition-colors"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
            <div className="flex flex-col gap-1.5 min-w-0">
              <label htmlFor="rencanaBayarInput" className="text-[13px] font-medium text-[#5c4f50]">
                Rencana Bayar
              </label>
              <input
                id="rencanaBayarInput"
                type="text"
                value={rencanaBayar}
                onChange={(e) => setRencanaBayar(e.target.value)}
                maxLength={MAX_RECEIVABLE_PLAN_LEN}
                placeholder="Contoh: Awal bulan depan atau cicil 3x (opsional)"
                className="w-full h-11 sm:h-10 px-3 bg-white border border-[#d6cbc4] rounded-lg text-sm text-[#1f1718] placeholder:text-[#9c8e8f] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15 transition-colors"
              />
            </div>

            <div className="flex flex-col gap-1.5 min-w-0">
              <span id="receivableStatusLabel" className="text-[13px] font-medium text-[#5c4f50]">
                Status
              </span>
              <div
                role="radiogroup"
                aria-labelledby="receivableStatusLabel"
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
              {isSaving ? 'Menyimpan...' : 'Simpan Piutang'}
            </button>
          </div>
        </form>
      </section>

      {/* Receivable List Section */}
      <section
        className="bg-white border border-[#e7dfd8] rounded-[10px]"
        aria-labelledby="receivableListHeading"
      >
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#e7dfd8] flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-baseline gap-2.5 flex-wrap">
              <h2
                id="receivableListHeading"
                className="text-[15px] font-semibold tracking-tight text-[#1f1718]"
              >
                Daftar Piutang
              </h2>
              <span className="text-[13px] text-[#7a6c6d] whitespace-nowrap tabular-nums">
                {isLoading
                  ? 'Memuat...'
                  : searchQuery.trim() || statusFilter !== 'all'
                    ? `${sortedAndFiltered.length} dari ${receivables.length} piutang`
                    : `${receivables.length} piutang`}
              </span>
            </div>

            {receivables.length > 0 && (
              <div className="relative w-full sm:w-72">
                <Search
                  aria-hidden="true"
                  className="w-4 h-4 text-[#9c8e8f] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama, keperluan, rencana bayar"
                  aria-label="Cari piutang"
                  className="w-full h-9 pl-9 pr-8 rounded-lg border border-[#d6cbc4] bg-white text-[13px] text-[#1f1718] placeholder:text-[#9c8e8f] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Bersihkan pencarian piutang"
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 rounded text-[#9c8e8f] hover:text-[#1f1718] inline-flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            )}
          </div>

          {receivables.length > 0 && (
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div
                role="group"
                aria-label="Filter status piutang"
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

              {receivables.length > 1 && (
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[12.5px] text-[#7a6c6d]">Urutkan:</span>
                  <div
                    role="group"
                    aria-label="Urutkan daftar piutang"
                    className="inline-flex items-center gap-1 p-1 bg-[#f2ebe5] border border-[#e7dfd8] rounded-lg"
                  >
                    {(
                      [
                        { key: 'tanggalPinjamDesc', label: 'Terbaru' },
                        { key: 'tanggalPinjamAsc', label: 'Terlama' },
                        { key: 'jumlahDesc', label: 'Jumlah' },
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
        ) : receivables.length === 0 ? (
          <div className="px-6 py-11 text-center flex flex-col items-center gap-2">
            <p className="text-[15px] font-semibold text-[#1f1718]">Belum ada piutang tercatat</p>
            <p className="text-[13.5px] text-[#5c4f50] max-w-lg leading-relaxed">
              Isi formulir di atas lalu tekan <strong>Simpan Piutang</strong> untuk mencatat siapa
              yang meminjam, keperluan, nominal, rencana bayar, dan status pengembalian.
            </p>
          </div>
        ) : sortedAndFiltered.length === 0 ? (
          <div className="px-6 py-10 text-center flex flex-col items-center gap-2">
            <p className="text-[14.5px] font-semibold text-[#1f1718]">
              Tidak ada piutang yang cocok
            </p>
            <p className="text-[13.5px] text-[#5c4f50]">
              Coba ubah filter status atau kata kunci pencarian untuk melihat daftar lainnya.
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden sm:block overflow-x-auto">
              <table
                className="w-full border-collapse min-w-[880px]"
                aria-label="Tabel Daftar Piutang"
              >
                <thead>
                  <tr className="bg-[#f4eee9] border-b border-[#e7dfd8] text-[12.5px] font-semibold text-[#5c4f50] whitespace-nowrap">
                    <th scope="col" className="py-3 pl-6 pr-3 text-left w-[124px]">
                      Tanggal Pinjam
                    </th>
                    <th scope="col" className="py-3 px-3 text-left w-[150px]">
                      Nama Peminjam
                    </th>
                    <th scope="col" className="py-3 px-3 text-left">
                      Keperluan
                    </th>
                    <th scope="col" className="py-3 px-3 text-right w-[140px]">
                      Jumlah
                    </th>
                    <th scope="col" className="py-3 px-3 text-left w-[150px]">
                      Rencana Bayar
                    </th>
                    <th scope="col" className="py-3 px-3 text-left w-[112px]">
                      Status
                    </th>
                    <th scope="col" className="py-3 pl-2 pr-6 text-right w-[124px]">
                      Aksi
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {sortedAndFiltered.map((item) => {
                    const isLunas = item.status === 'lunas';
                    return (
                      <tr
                        key={item.id}
                        className="border-b border-[#e7dfd8] last:border-b-0 hover:bg-[#faf6f3] transition-colors"
                      >
                        <td className="py-2.5 pl-6 pr-3 text-[13px] font-mono tabular-nums text-[#5c4f50] whitespace-nowrap">
                          {formatDateDisplay(item.tanggalPinjam)}
                        </td>
                        <td className="py-2.5 px-3 text-[13.5px] font-medium text-[#1f1718] break-words">
                          {item.namaPeminjam}
                        </td>
                        <td className="py-2.5 px-3 text-[13px] text-[#5c4f50] break-words">
                          {item.keperluan}
                        </td>
                        <td className="py-2.5 px-3 text-right text-[13.5px] font-mono tabular-nums font-semibold text-[#1f1718] whitespace-nowrap">
                          {formatRupiah(item.jumlah)}
                        </td>
                        <td className="py-2.5 px-3 text-[13px] text-[#5c4f50] break-words">
                          {item.rencanaBayar ? (
                            item.rencanaBayar
                          ) : (
                            <span className="text-[#9c8e8f]">—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span
                            className={`text-[13px] font-semibold ${
                              isLunas ? 'text-[#15803d]' : 'text-[#c81e1e]'
                            }`}
                          >
                            {SETTLEMENT_STATUS_LABELS[item.status]}
                          </span>
                        </td>
                        <td className="py-2 pl-2 pr-6 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => handleQuickToggle(item)}
                              disabled={togglingId === item.id}
                              aria-label={
                                isLunas
                                  ? `Ubah piutang ${item.namaPeminjam} menjadi Belum Lunas`
                                  : `Tandai piutang ${item.namaPeminjam} Lunas`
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
                              onClick={() => onEditReceivable(item)}
                              aria-label={`Ubah piutang ${item.namaPeminjam}`}
                              title="Ubah"
                              className="w-8 h-8 rounded-md text-[#7a6c6d] hover:bg-[#efe6df] hover:text-[#58111e] inline-flex items-center justify-center cursor-pointer transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteReceivable(item)}
                              aria-label={`Hapus piutang ${item.namaPeminjam}`}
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
                    <td className="py-3 pl-6 pr-3 text-left text-[#1f1718]" colSpan={3}>
                      Total ({sortedAndFiltered.length} piutang)
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-[#1f1718] whitespace-nowrap">
                      {formatRupiah(filteredTotals.total)}
                    </td>
                    <td className="py-3 px-3 text-[12.5px] font-medium text-[#5c4f50]" colSpan={3}>
                      Belum lunas:{' '}
                      <strong className="font-mono tabular-nums text-[#c81e1e]">
                        {formatRupiah(filteredTotals.unpaid)}
                      </strong>
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="sm:hidden divide-y divide-[#e7dfd8]">
              {sortedAndFiltered.map((item) => {
                const isLunas = item.status === 'lunas';
                return (
                  <div key={item.id} className="p-4 flex flex-col gap-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[14px] font-semibold text-[#1f1718] break-words">
                          {item.namaPeminjam}
                        </div>
                        <div className="text-[12.5px] text-[#5c4f50] mt-0.5 break-words">
                          {item.keperluan}
                        </div>
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleQuickToggle(item)}
                          disabled={togglingId === item.id}
                          aria-label={
                            isLunas
                              ? `Ubah piutang ${item.namaPeminjam} menjadi Belum Lunas`
                              : `Tandai piutang ${item.namaPeminjam} Lunas`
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
                          onClick={() => onEditReceivable(item)}
                          aria-label={`Ubah piutang ${item.namaPeminjam}`}
                          className="w-9 h-9 rounded-md text-[#7a6c6d] hover:bg-[#efe6df] hover:text-[#58111e] inline-flex items-center justify-center cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteReceivable(item)}
                          aria-label={`Hapus piutang ${item.namaPeminjam}`}
                          className="w-9 h-9 rounded-md text-[#7a6c6d] hover:bg-red-100 hover:text-[#c81e1e] inline-flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <div className="text-[12.5px] text-[#7a6c6d] flex flex-wrap gap-x-2 gap-y-0.5">
                      <span>Pinjam {formatDateDisplay(item.tanggalPinjam)}</span>
                      {item.rencanaBayar && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="break-words">Rencana: {item.rencanaBayar}</span>
                        </>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-3 pt-1.5 border-t border-[#f0e9e3] text-[13px]">
                      <span
                        className={`font-semibold ${
                          isLunas ? 'text-[#15803d]' : 'text-[#c81e1e]'
                        }`}
                      >
                        {SETTLEMENT_STATUS_LABELS[item.status]}
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-[#1f1718] whitespace-nowrap">
                        {formatRupiah(item.jumlah)}
                      </span>
                    </div>
                  </div>
                );
              })}

              <div className="px-4 py-3.5 bg-[#f4eee9] flex flex-col gap-1 text-[13px] font-semibold">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#1f1718]">
                    Total ({sortedAndFiltered.length} piutang)
                  </span>
                  <span className="font-mono tabular-nums text-[#1f1718]">
                    {formatRupiah(filteredTotals.total)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#5c4f50] font-medium">Belum Lunas</span>
                  <span className="font-mono tabular-nums text-[#c81e1e]">
                    {formatRupiah(filteredTotals.unpaid)}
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
        aria-labelledby="receivableRecapHeading"
      >
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#e7dfd8] flex items-center justify-between gap-3">
          <h2
            id="receivableRecapHeading"
            className="text-[15px] font-semibold tracking-tight text-[#1f1718]"
          >
            Rekap PDF Piutang
          </h2>
          <span className="text-[13px] text-[#7a6c6d] whitespace-nowrap tabular-nums">
            {sortedAndFiltered.length} piutang
          </span>
        </div>

        <div className="p-4 sm:px-6 sm:py-5 flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-[13.5px] text-[#5c4f50] min-w-0">
              Unduh daftar Piutang ({sortedAndFiltered.length} baris) dengan total belum lunas{' '}
              <strong
                className={`font-mono tabular-nums font-semibold ${
                  filteredTotals.unpaid > 0 ? 'text-[#c81e1e]' : 'text-[#15803d]'
                }`}
              >
                {formatRupiah(filteredTotals.unpaid)}
              </strong>
              .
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
