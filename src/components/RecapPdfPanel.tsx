import { useMemo, useState } from 'react';
import { Archive, Download } from 'lucide-react';
import {
  SHEET_META,
  SheetKey,
  TransactionWithBalance,
} from '../types/cashbook';
import {
  formatRupiah,
  getMonthStartLocalISO,
  getTodayLocalISO,
} from '../lib/format';
import { generateRecapPdf } from '../lib/pdfExport';

interface RecapPdfPanelProps {
  activeSheet: SheetKey;
  rows: TransactionWithBalance[];
  onOpenBackup: () => void;
}

export function RecapPdfPanel({
  activeSheet,
  rows,
  onOpenBackup,
}: RecapPdfPanelProps) {
  const meta = SHEET_META[activeSheet];
  const [startDate, setStartDate] = useState(getMonthStartLocalISO);
  const [endDate, setEndDate] = useState(getTodayLocalISO);
  const [statusMessage, setStatusMessage] = useState<{
    text: string;
    type: '' | 'error' | 'success';
  }>({ text: '', type: '' });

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
      };
    }

    const filtered: TransactionWithBalance[] = [];
    let masuk = 0;
    let keluar = 0;
    for (const r of rows) {
      if (r.tanggal >= start && r.tanggal <= end) {
        filtered.push(r);
        masuk += r.masuk;
        keluar += r.keluar;
      }
    }
    const last = filtered.length > 0 ? filtered[filtered.length - 1] : null;
    return {
      valid: true,
      error: '',
      filtered,
      masuk,
      keluar,
      selisih: masuk - keluar,
      saldoAkhir: last ? last.saldo : 0,
    };
  }, [rows, startDate, endDate]);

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
      className="bg-white border border-slate-200 rounded-[10px]"
      aria-labelledby="recapHeading"
    >
      <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-200 flex items-center justify-between gap-3">
        <h2 id="recapHeading" className="text-[15px] font-semibold tracking-tight text-slate-900">
          Rekap PDF {meta.label}
        </h2>
        <span className="text-[13px] text-slate-500 whitespace-nowrap tabular-nums">
          {recap.valid ? `${recap.filtered.length} transaksi` : 'Rentang belum valid'}
        </span>
      </div>

      <div className="p-4 sm:px-6 sm:py-5 flex flex-col gap-4">
        <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-3.5 items-end">
          <div className="flex flex-col gap-1.5 min-w-0">
            <label htmlFor="pdfStartInput" className="text-[13px] font-medium text-slate-600">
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
              className="w-full h-11 sm:h-10 px-3 bg-white border border-slate-300 rounded-lg text-[13.5px] font-mono tabular-nums text-slate-900 outline-none hover:border-slate-400 focus:border-[#0f766e] focus:ring-3 focus:ring-[#0f766e]/16"
            />
          </div>

          <div className="flex flex-col gap-1.5 min-w-0">
            <label htmlFor="pdfEndInput" className="text-[13px] font-medium text-slate-600">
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
              className="w-full h-11 sm:h-10 px-3 bg-white border border-slate-300 rounded-lg text-[13.5px] font-mono tabular-nums text-slate-900 outline-none hover:border-slate-400 focus:border-[#0f766e] focus:ring-3 focus:ring-[#0f766e]/16"
            />
          </div>

          <button
            type="button"
            onClick={handleDownload}
            disabled={!recap.valid || recap.filtered.length === 0}
            className="h-11 sm:h-10 px-4.5 w-full sm:w-auto rounded-lg border border-[#0f766e] bg-white text-[#0f766e] text-sm font-semibold hover:bg-[#f0fdfa] hover:border-[#115e59] hover:text-[#115e59] disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Download PDF</span>
          </button>
        </div>

        <div
          aria-live="polite"
          className="pt-3.5 border-t border-slate-200 flex flex-col gap-1.5"
        >
          <span className="text-[12.5px] font-semibold text-slate-600">
            Total Periode {meta.label}
          </span>
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-[13.5px] text-slate-500">
            <span>
              Masuk{' '}
              <strong className="font-mono tabular-nums font-semibold text-[#15803d]">
                {formatRupiah(recap.masuk)}
              </strong>
            </span>
            <span>
              Keluar{' '}
              <strong className="font-mono tabular-nums font-semibold text-[#b91c1c]">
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
                      ? 'text-[#b91c1c]'
                      : 'text-slate-900'
                }`}
              >
                {formatRupiah(recap.selisih)}
              </strong>
            </span>
          </div>
        </div>

        {hintText && (
          <p
            role="status"
            aria-live="polite"
            className={`text-[13.5px] ${
              hintType === 'error'
                ? 'text-[#b91c1c] font-medium'
                : hintType === 'success'
                  ? 'text-[#15803d] font-medium'
                  : 'text-slate-500'
            }`}
          >
            {hintText}
          </p>
        )}

        <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <h3 className="text-[13.5px] font-semibold text-slate-900">
              Cadangan &amp; Pulihkan Data
            </h3>
            <p className="text-[13px] text-slate-500 leading-snug">
              Simpan salinan atau pulihkan seluruh catatan Kas Keluarga dan Kas Usaha Anda.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenBackup}
            className="h-11 sm:h-10 px-4 w-full sm:w-auto rounded-lg border border-slate-300 bg-white text-slate-800 text-sm font-medium hover:bg-slate-100 hover:border-slate-400 inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#0f766e]/16"
          >
            <Archive className="w-4 h-4 shrink-0 text-slate-600" aria-hidden="true" />
            <span>Cadangan &amp; Pulihkan Data</span>
          </button>
        </div>
      </div>
    </section>
  );
}
