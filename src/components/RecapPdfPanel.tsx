import { useMemo, useState } from 'react';
import { Archive, Download } from 'lucide-react';
import {
  SHEET_META,
  SheetKey,
  TransactionWithBalance,
  WalletTransferRecord,
} from '../types/cashbook';
import {
  computeWalletBalances,
  formatRupiah,
  getMonthStartLocalISO,
  getTodayLocalISO,
} from '../lib/format';
import { generateRecapPdf } from '../lib/pdfExport';

interface RecapPdfPanelProps {
  activeSheet: SheetKey;
  rows: TransactionWithBalance[];
  walletTransfers?: WalletTransferRecord[];
  onOpenBackup: () => void;
}

export function RecapPdfPanel({
  activeSheet,
  rows,
  walletTransfers = [],
  onOpenBackup,
}: RecapPdfPanelProps) {
  const meta = SHEET_META[activeSheet];
  const [startDate, setStartDate] = useState(getMonthStartLocalISO);
  const [endDate, setEndDate] = useState(getTodayLocalISO);
  const [statusMessage, setStatusMessage] = useState<{
    text: string;
    type: '' | 'error' | 'success';
  }>({ text: '', type: '' });

  const isKeluarga = activeSheet === 'kasKeluarga';

  const recap = useMemo(() => {
    const start = startDate.trim();
    const end = endDate.trim();
    if (!start || !end) {
      return {
        valid: false,
        error: 'Pilih Dari Tanggal dan Sampai Tanggal terlebih dahulu.',
        filtered: [] as TransactionWithBalance[],
        masuk: 0,
        keluar: 0,
        selisih: 0,
        saldoAkhir: 0,
        bankSaldo: 0,
        cashSaldo: 0,
      };
    }
    if (start > end) {
      return {
        valid: false,
        error: 'Dari Tanggal tidak boleh lebih besar dari Sampai Tanggal.',
        filtered: [] as TransactionWithBalance[],
        masuk: 0,
        keluar: 0,
        selisih: 0,
        saldoAkhir: 0,
        bankSaldo: 0,
        cashSaldo: 0,
      };
    }

    const filtered: TransactionWithBalance[] = [];
    const upToEnd: TransactionWithBalance[] = [];
    let masuk = 0;
    let keluar = 0;
    for (const r of rows) {
      if (r.tanggal <= end) {
        upToEnd.push(r);
      }
      if (r.tanggal >= start && r.tanggal <= end) {
        filtered.push(r);
        masuk += r.masuk;
        keluar += r.keluar;
      }
    }
    const transfersUpToEnd = isKeluarga
      ? walletTransfers.filter((tr) => tr.tanggal <= end)
      : [];
    const last = filtered.length > 0 ? filtered[filtered.length - 1] : null;
    const walletTotals = isKeluarga
      ? computeWalletBalances(upToEnd, transfersUpToEnd)
      : { bankSaldo: 0, cashSaldo: 0 };

    return {
      valid: true,
      error: '',
      filtered,
      masuk,
      keluar,
      selisih: masuk - keluar,
      saldoAkhir: last ? last.saldo : 0,
      bankSaldo: walletTotals.bankSaldo,
      cashSaldo: walletTotals.cashSaldo,
    };
  }, [rows, walletTransfers, startDate, endDate, isKeluarga]);

  const handleDownload = () => {
    if (!recap.valid) {
      setStatusMessage({ text: recap.error, type: 'error' });
      return;
    }
    if (recap.filtered.length === 0) {
      setStatusMessage({
        text: 'Tidak ada transaksi pada rentang tanggal ini.',
        type: 'error',
      });
      return;
    }
    try {
      const fileName = generateRecapPdf({
        meta,
        start: startDate,
        end: endDate,
        rows: recap.filtered,
        totals: {
          masuk: recap.masuk,
          keluar: recap.keluar,
          selisih: recap.selisih,
          saldoAkhir: recap.saldoAkhir,
        },
        walletSummary: isKeluarga
          ? {
              bankSaldo: recap.bankSaldo,
              cashSaldo: recap.cashSaldo,
            }
          : undefined,
      });
      setStatusMessage({ text: `PDF berhasil diunduh: ${fileName}`, type: 'success' });
    } catch (err) {
      setStatusMessage({
        text: `Gagal membuat file PDF: ${
          err instanceof Error ? err.message : 'kesalahan tidak dikenal'
        }`,
        type: 'error',
      });
    }
  };

  const hintText = statusMessage.text
    ? statusMessage.text
    : !recap.valid
      ? recap.error
      : rows.length === 0
        ? 'Belum ada data untuk direkap ke PDF.'
        : recap.filtered.length === 0
          ? 'Tidak ada transaksi pada rentang tanggal ini.'
          : '';

  const hintType = statusMessage.text
    ? statusMessage.type
    : !recap.valid
      ? 'error'
      : '';

  return (
    <section
      className="bg-white border border-[#e7dfd8] rounded-[10px]"
      aria-labelledby="recapHeading"
    >
      <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#e7dfd8] flex items-center justify-between gap-3">
        <h2 id="recapHeading" className="text-[15px] font-semibold tracking-tight text-[#1f1718]">
          Rekap PDF {meta.label}
        </h2>
        <span className="text-[13px] text-[#7a6c6d] whitespace-nowrap tabular-nums">
          {recap.valid ? `${recap.filtered.length} transaksi` : 'Rentang belum valid'}
        </span>
      </div>

      <div className="p-4 sm:px-6 sm:py-5 flex flex-col gap-4">
        <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-3.5 items-end">
          <div className="flex flex-col gap-1.5 min-w-0">
            <label htmlFor="pdfStartInput" className="text-[13px] font-medium text-[#5c4f50]">
              Dari Tanggal
            </label>
            <input
              id="pdfStartInput"
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setStatusMessage({ text: '', type: '' });
              }}
              className="w-full h-11 sm:h-10 px-3 bg-white border border-[#d6cbc4] rounded-lg text-[13.5px] font-mono tabular-nums text-[#1f1718] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15"
            />
          </div>

          <div className="flex flex-col gap-1.5 min-w-0">
            <label htmlFor="pdfEndInput" className="text-[13px] font-medium text-[#5c4f50]">
              Sampai Tanggal
            </label>
            <input
              id="pdfEndInput"
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setStatusMessage({ text: '', type: '' });
              }}
              className="w-full h-11 sm:h-10 px-3 bg-white border border-[#d6cbc4] rounded-lg text-[13.5px] font-mono tabular-nums text-[#1f1718] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15"
            />
          </div>

          <button
            type="button"
            onClick={handleDownload}
            disabled={!recap.valid || recap.filtered.length === 0}
            className="h-11 sm:h-10 px-4.5 w-full sm:w-auto rounded-lg border border-[#6b1122] bg-white text-[#6b1122] text-sm font-semibold hover:bg-[#faf1f3] hover:border-[#4f0c19] hover:text-[#4f0c19] disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#c9a86a]/50"
          >
            <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Download PDF</span>
          </button>
        </div>

        <div
          aria-live="polite"
          className="pt-3.5 border-t border-[#e7dfd8] flex flex-col gap-1.5"
        >
          <span className="text-[12.5px] font-semibold text-[#5c4f50]">
            Total Periode {meta.label}
          </span>
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-[13.5px] text-[#7a6c6d]">
            <span>
              Masuk{' '}
              <strong className="font-mono tabular-nums font-semibold text-[#15803d]">
                {formatRupiah(recap.masuk)}
              </strong>
            </span>
            <span>
              Keluar{' '}
              <strong className="font-mono tabular-nums font-semibold text-[#c81e1e]">
                {formatRupiah(recap.keluar)}
              </strong>
            </span>
            <span>
              Selisih{' '}
              <strong
                className={`font-mono tabular-nums font-semibold ${
                  recap.selisih > 0
                    ? 'text-[#15803d]'
                    : recap.selisih < 0
                      ? 'text-[#c81e1e]'
                      : 'text-[#1f1718]'
                }`}
              >
                {formatRupiah(recap.selisih)}
              </strong>
            </span>
            {isKeluarga && (
              <>
                <span>
                  Saldo Bank{' '}
                  <strong
                    className={`font-mono tabular-nums font-semibold ${
                      recap.bankSaldo < 0 ? 'text-[#c81e1e]' : 'text-[#1f1718]'
                    }`}
                  >
                    {formatRupiah(recap.bankSaldo)}
                  </strong>
                </span>
                <span>
                  Saldo Cash{' '}
                  <strong
                    className={`font-mono tabular-nums font-semibold ${
                      recap.cashSaldo < 0 ? 'text-[#c81e1e]' : 'text-[#1f1718]'
                    }`}
                  >
                    {formatRupiah(recap.cashSaldo)}
                  </strong>
                </span>
              </>
            )}
          </div>
        </div>

        {hintText && (
          <p
            role="status"
            aria-live="polite"
            className={`text-[13.5px] ${
              hintType === 'error'
                ? 'text-[#c81e1e] font-medium'
                : hintType === 'success'
                  ? 'text-[#15803d] font-medium'
                  : 'text-[#7a6c6d]'
            }`}
          >
            {hintText}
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
  );
}
