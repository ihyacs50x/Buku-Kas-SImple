import { useMemo, useState } from 'react';
import { Pencil, Search, Trash2, X } from 'lucide-react';
import {
  SHEET_META,
  SheetKey,
  TransactionWithBalance,
} from '../types/cashbook';
import {
  formatDateDisplay,
  formatRupiah,
  getRowWallet,
  getWalletShortLabel,
} from '../lib/format';

interface TransactionTableProps {
  activeSheet: SheetKey;
  rows: TransactionWithBalance[];
  isLoading: boolean;
  onEdit: (tx: TransactionWithBalance) => void;
  onDelete: (tx: TransactionWithBalance) => void;
}

export function TransactionTable({
  activeSheet,
  rows,
  isLoading,
  onEdit,
  onDelete,
}: TransactionTableProps) {
  const meta = SHEET_META[activeSheet];
  const [searchQuery, setSearchQuery] = useState('');

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => {
      const wallet = getRowWallet(r);
      const walletText = wallet ? getWalletShortLabel(wallet).toLowerCase() : '';
      return (
        r.keterangan.toLowerCase().includes(q) ||
        formatDateDisplay(r.tanggal).toLowerCase().includes(q) ||
        (r.category && r.category.toLowerCase().includes(q)) ||
        (walletText && walletText.includes(q))
      );
    });
  }, [rows, searchQuery]);

  const totals = useMemo(() => {
    let masuk = 0;
    let keluar = 0;
    for (const r of filteredRows) {
      masuk += r.masuk;
      keluar += r.keluar;
    }
    const lastSaldo =
      filteredRows.length > 0 ? filteredRows[filteredRows.length - 1].saldo : 0;
    return {
      masuk,
      keluar,
      saldoAkhir: searchQuery.trim() ? masuk - keluar : lastSaldo,
    };
  }, [filteredRows, searchQuery]);

  return (
    <section
      className="bg-white border border-[#e7dfd8] rounded-[10px]"
      aria-labelledby="listHeading"
    >
      <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#e7dfd8] flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-baseline gap-2.5 flex-wrap">
          <h2 id="listHeading" className="text-[15px] font-semibold tracking-tight text-[#1f1718]">
            Daftar Transaksi {meta.label}
          </h2>
          <span className="text-[13px] text-[#7a6c6d] whitespace-nowrap tabular-nums">
            {isLoading
              ? 'Memuat...'
              : searchQuery.trim()
                ? `${filteredRows.length} dari ${rows.length} baris`
                : `${rows.length} baris`}
          </span>
        </div>

        {rows.length > 0 && (
          <div className="relative w-full sm:w-64">
            <Search
              aria-hidden="true"
              className="w-4 h-4 text-[#9c8e8f] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                activeSheet === 'kasKeluarga'
                  ? 'Cari keterangan, kategori, atau dompet'
                  : 'Cari keterangan atau tanggal'
              }
              aria-label="Cari transaksi"
              className="w-full h-9 pl-9 pr-8 rounded-lg border border-[#d6cbc4] bg-white text-[13px] text-[#1f1718] placeholder:text-[#9c8e8f] outline-none hover:border-[#b9aba2] focus:border-[#6b1122] focus:ring-3 focus:ring-[#6b1122]/15"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Bersihkan pencarian"
                className="absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 rounded text-[#9c8e8f] hover:text-[#1f1718] inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>

      {isLoading ? (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse min-w-[760px]">
            <thead>
              <tr className="bg-[#f4eee9] border-b border-[#e7dfd8] text-[12.5px] font-semibold text-[#5c4f50]">
                <th className="py-3 pl-4 sm:pl-6 pr-4 text-left w-[124px]">Tanggal</th>
                <th className="py-3 px-4 text-left">Keterangan</th>
                <th className="py-3 px-4 text-right">{meta.masukLabel}</th>
                <th className="py-3 px-4 text-right">{meta.keluarLabel}</th>
                <th className="py-3 px-4 text-right">{meta.saldoLabel}</th>
                <th className="py-3 pl-4 pr-4 sm:pr-6 text-right w-[92px]">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {[0, 1, 2, 3].map((idx) => (
                <tr key={idx} className="border-b border-[#e7dfd8] last:border-b-0">
                  <td className="py-3 pl-4 sm:pl-6 pr-4">
                    <span className="skeleton-bar inline-block h-3.5 w-20 rounded" />
                  </td>
                  <td className="py-3 px-4">
                    <span className="skeleton-bar inline-block h-3.5 w-52 rounded" />
                  </td>
                  <td className="py-3 px-4 text-right">
                    <span className="skeleton-bar inline-block h-3.5 w-24 rounded" />
                  </td>
                  <td className="py-3 px-4 text-right">
                    <span className="skeleton-bar inline-block h-3.5 w-24 rounded" />
                  </td>
                  <td className="py-3 px-4 text-right">
                    <span className="skeleton-bar inline-block h-3.5 w-28 rounded" />
                  </td>
                  <td className="py-3 pl-4 pr-4 sm:pr-6 text-right">
                    <span className="skeleton-bar inline-block h-3.5 w-14 rounded" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : rows.length === 0 ? (
        <div className="px-6 py-11 text-center flex flex-col items-center gap-2">
          <p className="text-[15px] font-semibold text-[#1f1718]">
            Belum ada catatan transaksi
          </p>
          <p className="text-[13.5px] text-[#5c4f50] max-w-lg leading-relaxed">
            Isi formulir di atas lalu tekan <strong>Simpan</strong> untuk mulai mencatat transaksi{' '}
            {meta.label} pertama Anda. Semua data otomatis tersimpan pribadi di akun Google Anda.
          </p>
        </div>
      ) : filteredRows.length === 0 ? (
        <div className="px-6 py-10 text-center flex flex-col items-center gap-2">
          <p className="text-[14.5px] font-semibold text-[#1f1718]">
            Tidak ada transaksi yang cocok
          </p>
          <p className="text-[13.5px] text-[#5c4f50]">
            Coba kata kunci lain atau hapus teks pencarian untuk melihat semua catatan.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse min-w-[760px]" aria-label={`Tabel ${meta.label}`}>
            <thead>
              <tr className="bg-[#f4eee9] border-b border-[#e7dfd8] text-[12.5px] font-semibold text-[#5c4f50] whitespace-nowrap">
                <th scope="col" className="py-3 pl-4 sm:pl-6 pr-4 text-left w-[124px]">
                  Tanggal
                </th>
                <th scope="col" className="py-3 px-4 text-left">
                  Keterangan
                </th>
                <th scope="col" className="py-3 px-4 text-right">
                  {meta.masukLabel}
                </th>
                <th scope="col" className="py-3 px-4 text-right">
                  {meta.keluarLabel}
                </th>
                <th scope="col" className="py-3 px-4 text-right">
                  {meta.saldoLabel}
                </th>
                <th scope="col" className="py-3 pl-3 pr-4 sm:pr-6 text-right w-[92px]">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.map((row) => (
                <tr
                  key={row.id}
                  className="border-b border-[#e7dfd8] last:border-b-0 hover:bg-[#faf6f3] transition-colors"
                >
                  <td className="py-2.5 pl-4 sm:pl-6 pr-4 text-[13px] font-mono tabular-nums text-[#5c4f50] whitespace-nowrap">
                    {formatDateDisplay(row.tanggal)}
                  </td>
                  <td className="py-2.5 px-4 text-[13.5px] font-medium text-[#1f1718] min-w-[200px] break-words">
                    <div>{row.keterangan || '—'}</div>
                    {activeSheet === 'kasKeluarga' && (
                      <div className="text-[12px] font-normal text-[#7a6c6d] mt-0.5">
                        {getWalletShortLabel(getRowWallet(row) ?? 'bank')}
                      </div>
                    )}
                  </td>
                  <td
                    className={`py-2.5 px-4 text-right text-[13.5px] font-mono tabular-nums whitespace-nowrap ${
                      row.masuk > 0 ? 'text-[#15803d]' : 'text-[#9c8e8f]'
                    }`}
                  >
                    {row.masuk > 0 ? formatRupiah(row.masuk) : '—'}
                  </td>
                  <td
                    className={`py-2.5 px-4 text-right text-[13.5px] font-mono tabular-nums whitespace-nowrap ${
                      row.keluar > 0 ? 'text-[#c81e1e]' : 'text-[#9c8e8f]'
                    }`}
                  >
                    {row.keluar > 0 ? formatRupiah(row.keluar) : '—'}
                  </td>
                  <td
                    className={`py-2.5 px-4 text-right text-[13.5px] font-mono tabular-nums font-semibold whitespace-nowrap ${
                      row.saldo < 0 ? 'text-[#c81e1e]' : 'text-[#1f1718]'
                    }`}
                  >
                    {formatRupiah(row.saldo)}
                  </td>
                  <td className="py-2 pl-3 pr-4 sm:pr-6 text-right whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => onEdit(row)}
                        aria-label={`Edit transaksi ${row.keterangan}`}
                        title="Edit"
                        className="w-8 h-8 rounded-md text-[#7a6c6d] hover:bg-[#efe6df] hover:text-[#58111e] inline-flex items-center justify-center cursor-pointer transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(row)}
                        aria-label={`Hapus transaksi ${row.keterangan}`}
                        title="Hapus"
                        className="w-8 h-8 rounded-md text-[#7a6c6d] hover:bg-red-100 hover:text-[#c81e1e] inline-flex items-center justify-center cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-[#f4eee9] border-t border-[#d6cbc4] text-[13.5px] font-semibold">
                <td className="py-3 pl-4 sm:pl-6 pr-4" />
                <td className="py-3 px-4 text-left text-[#1f1718]">
                  {searchQuery.trim()
                    ? `Total Hasil (${filteredRows.length} transaksi)`
                    : `Total (${filteredRows.length} transaksi)`}
                </td>
                <td
                  className={`py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap ${
                    totals.masuk > 0 ? 'text-[#15803d]' : 'text-[#1f1718]'
                  }`}
                >
                  {formatRupiah(totals.masuk)}
                </td>
                <td
                  className={`py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap ${
                    totals.keluar > 0 ? 'text-[#c81e1e]' : 'text-[#1f1718]'
                  }`}
                >
                  {formatRupiah(totals.keluar)}
                </td>
                <td
                  className={`py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap ${
                    totals.saldoAkhir < 0 ? 'text-[#c81e1e]' : 'text-[#1f1718]'
                  }`}
                >
                  {formatRupiah(totals.saldoAkhir)}
                </td>
                <td className="py-3 pl-3 pr-4 sm:pr-6" />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </section>
  );
}
