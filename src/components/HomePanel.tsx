import { useMemo, useState } from 'react';
import {
  Archive,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  AssetRecord,
  DebtRecord,
  ReceivableRecord,
  TargetRecord,
  WorkspaceTabKey,
} from '../types/cashbook';
import {
  formatRupiah,
  formatSignedRupiah,
  getSignedImbalHasil,
} from '../lib/format';
import { generateOverallRecapPdf } from '../lib/pdfExport';

interface HomePanelProps {
  bankSaldo: number;
  bankCount: number;
  cashSaldo: number;
  cashCount: number;
  usahaSaldo: number;
  usahaCount: number;
  usahaBankSaldo: number;
  usahaBankCount: number;
  usahaCashSaldo: number;
  usahaCashCount: number;
  assets: AssetRecord[];
  targets: TargetRecord[];
  debts: DebtRecord[];
  receivables: ReceivableRecord[];
  isLoading: boolean;
  hideTotalWealth: boolean;
  onToggleHideTotalWealth: () => void;
  onNavigateTab: (tab: WorkspaceTabKey) => void;
  onOpenBackup: () => void;
  isDemoMode: boolean;
  onOpenDeleteAccount: () => void;
  onExitDemo: () => void;
}

export function HomePanel({
  bankSaldo,
  bankCount,
  cashSaldo,
  cashCount,
  usahaSaldo,
  usahaCount,
  usahaBankSaldo,
  usahaBankCount,
  usahaCashSaldo,
  usahaCashCount,
  assets,
  targets,
  debts,
  receivables,
  isLoading,
  hideTotalWealth,
  onToggleHideTotalWealth,
  onNavigateTab,
  onOpenBackup,
  isDemoMode,
  onOpenDeleteAccount,
  onExitDemo,
}: HomePanelProps) {
  const [pdfStatus, setPdfStatus] = useState<{
    text: string;
    type: '' | 'error' | 'success';
  }>({ text: '', type: '' });

  const summary = useMemo(() => {
    const keluargaSaldo = bankSaldo + cashSaldo;
    const asetPokok = assets.reduce((sum, item) => sum + item.nilaiPokok, 0);
    const asetImbalHasil = assets.reduce((sum, item) => sum + getSignedImbalHasil(item), 0);
    const asetImbalCount = assets.filter((item) => getSignedImbalHasil(item) !== 0).length;
    const asetTotal = asetPokok + asetImbalHasil;
    const totalKekayaan = keluargaSaldo + usahaSaldo + asetTotal;

    const targetKebutuhan = targets.reduce((sum, t) => sum + t.kebutuhanDana, 0);
    const targetPencapaian = targets.reduce((sum, t) => sum + t.pencapaianSaatIni, 0);
    const targetKekurangan = targets.reduce(
      (sum, t) => sum + Math.max(0, t.kebutuhanDana - t.pencapaianSaatIni),
      0,
    );
    const targetPct =
      targetKebutuhan > 0
        ? Math.min(100, Math.round((targetPencapaian / targetKebutuhan) * 100))
        : 0;

    const unpaidDebts = debts.filter((d) => d.status === 'belum_lunas');
    const debtMonthlyTotal = unpaidDebts.reduce((sum, d) => sum + d.angsuranPerBulan, 0);

    const unpaidReceivables = receivables.filter((r) => r.status === 'belum_lunas');
    const receivableUnpaidTotal = unpaidReceivables.reduce((sum, r) => sum + r.jumlah, 0);

    return {
      keluargaSaldo,
      asetPokok,
      asetImbalHasil,
      asetImbalCount,
      asetTotal,
      totalKekayaan,
      targetKebutuhan,
      targetPencapaian,
      targetKekurangan,
      targetPct,
      unpaidDebtCount: unpaidDebts.length,
      debtMonthlyTotal,
      unpaidReceivableCount: unpaidReceivables.length,
      receivableUnpaidTotal,
    };
  }, [bankSaldo, cashSaldo, usahaSaldo, assets, targets, debts, receivables]);

  const maskAmount = (value: number) =>
    hideTotalWealth ? 'Rp ••••••••' : formatRupiah(value);

  const maskCompact = (value: number) =>
    hideTotalWealth ? '••••' : formatRupiah(value);

  const maskSignedAmount = (value: number) =>
    hideTotalWealth ? 'Rp ••••••••' : formatSignedRupiah(value);

  const maskSignedCompact = (value: number) =>
    hideTotalWealth ? '••••' : formatSignedRupiah(value);

  const handleDownloadOverallPdf = () => {
    try {
      const fileName = generateOverallRecapPdf({
        bankSaldo,
        bankCount,
        cashSaldo,
        cashCount,
        usahaSaldo,
        usahaCount,
        usahaBankSaldo,
        usahaBankCount,
        usahaCashSaldo,
        usahaCashCount,
        assets,
        targets,
        debts,
        receivables,
      });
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
      {/* Hero: Total Keseluruhan Kekayaan (hideable) */}
      <section
        aria-label="Total Keseluruhan Kekayaan"
        className="bg-[#58111e] border border-[#430c16] border-t-2 border-t-[#c9a86a] rounded-[10px] px-5 sm:px-6 py-5 sm:py-6 text-white flex flex-col gap-3.5"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-1.5 min-w-0">
            <span className="text-[13px] font-medium text-[#ead8b6]">
              Total Keseluruhan Kekayaan
            </span>
            {isLoading ? (
              <div className="h-10 w-60 max-w-full rounded-md bg-white/15 animate-pulse" />
            ) : (
              <div
                aria-live="polite"
                className={`font-mono tabular-nums text-[clamp(28px,4vw,40px)] font-semibold tracking-tight leading-tight break-words ${
                  !hideTotalWealth && summary.totalKekayaan < 0
                    ? 'text-[#fecaca]'
                    : 'text-white'
                }`}
              >
                {maskAmount(summary.totalKekayaan)}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onToggleHideTotalWealth}
            aria-pressed={hideTotalWealth}
            aria-label={
              hideTotalWealth
                ? 'Tampilkan total kekayaan'
                : 'Sembunyikan total kekayaan'
            }
            title={hideTotalWealth ? 'Tampilkan nominal' : 'Sembunyikan nominal'}
            className="h-9 px-2.5 sm:px-3 rounded-lg border border-[#c9a86a]/45 bg-white/10 text-[#f6ead3] text-[12.5px] font-medium hover:bg-white/20 hover:border-[#c9a86a] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#c9a86a]/50"
          >
            {hideTotalWealth ? (
              <>
                <Eye className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Tampilkan</span>
              </>
            ) : (
              <>
                <EyeOff className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Sembunyikan</span>
              </>
            )}
          </button>
        </div>

        {!isLoading && (
          <div className="pt-3 border-t border-white/15 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12.5px] text-[#f0e4e6]">
            <span>
              Bank{' '}
              <span className="font-mono tabular-nums text-white font-medium">
                {maskCompact(bankSaldo)}
              </span>
            </span>
            <span aria-hidden="true" className="text-[#c9a86a]/70">
              ·
            </span>
            <span>
              Cash{' '}
              <span className="font-mono tabular-nums text-white font-medium">
                {maskCompact(cashSaldo)}
              </span>
            </span>
            <span aria-hidden="true" className="text-[#c9a86a]/70">
              ·
            </span>
            <span>
              Usaha{' '}
              <span className="font-mono tabular-nums text-white font-medium">
                {maskCompact(usahaSaldo)}
              </span>
            </span>
            <span aria-hidden="true" className="text-[#c9a86a]/70">
              ·
            </span>
            <span>
              Aset{' '}
              <span className="font-mono tabular-nums text-white font-medium">
                {maskCompact(summary.asetTotal)}
              </span>
            </span>
            {summary.receivableUnpaidTotal > 0 && (
              <>
                <span aria-hidden="true" className="text-[#c9a86a]/70">
                  ·
                </span>
                <span className="text-[#ead8b6]">
                  Piutang belum lunas{' '}
                  <span className="font-mono tabular-nums font-medium">
                    {maskCompact(summary.receivableUnpaidTotal)}
                  </span>{' '}
                  (terpisah)
                </span>
              </>
            )}
          </div>
        )}
      </section>

      {/* Quick-jump ringkasan per bagian */}
      <section aria-label="Ringkasan per Bagian" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
        <button
          type="button"
          onClick={() => onNavigateTab('kasKeluarga')}
          className="text-left bg-white border border-[#e7dfd8] rounded-[10px] px-5 py-4.5 hover:border-[#c9a86a] transition-colors flex flex-col gap-2 cursor-pointer group focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#6b1122]/20"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-[#7a6c6d]">Kas Keluarga</span>
            <ChevronRight
              className="w-4 h-4 text-[#a7999a] group-hover:text-[#58111e] transition-colors"
              aria-hidden="true"
            />
          </div>
          {isLoading ? (
            <div className="skeleton-bar h-7 w-40 rounded-md" />
          ) : (
            <div
              className={`font-mono tabular-nums text-[22px] font-semibold tracking-tight leading-snug ${
                !hideTotalWealth && summary.keluargaSaldo < 0
                  ? 'text-[#c81e1e]'
                  : 'text-[#1f1718]'
              }`}
            >
              {maskAmount(summary.keluargaSaldo)}
            </div>
          )}
          <div className="text-[12.5px] text-[#7a6c6d] flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span>
              Bank <span className="font-mono tabular-nums text-[#3a2f30]">{maskCompact(bankSaldo)}</span>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Cash <span className="font-mono tabular-nums text-[#3a2f30]">{maskCompact(cashSaldo)}</span>
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('kasUsaha')}
          className="text-left bg-white border border-[#e7dfd8] rounded-[10px] px-5 py-4.5 hover:border-[#c9a86a] transition-colors flex flex-col gap-2 cursor-pointer group focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#6b1122]/20"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-[#7a6c6d]">Kas Usaha</span>
            <ChevronRight
              className="w-4 h-4 text-[#a7999a] group-hover:text-[#58111e] transition-colors"
              aria-hidden="true"
            />
          </div>
          {isLoading ? (
            <div className="skeleton-bar h-7 w-40 rounded-md" />
          ) : (
            <div
              className={`font-mono tabular-nums text-[22px] font-semibold tracking-tight leading-snug ${
                !hideTotalWealth && usahaSaldo < 0 ? 'text-[#c81e1e]' : 'text-[#1f1718]'
              }`}
            >
              {maskAmount(usahaSaldo)}
            </div>
          )}
          <div className="text-[12.5px] text-[#7a6c6d] flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span>
              Bank <span className="font-mono tabular-nums text-[#3a2f30]">{maskCompact(usahaBankSaldo)}</span>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Cash <span className="font-mono tabular-nums text-[#3a2f30]">{maskCompact(usahaCashSaldo)}</span>
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('neracaAset')}
          className="text-left bg-white border border-[#e7dfd8] rounded-[10px] px-5 py-4.5 hover:border-[#c9a86a] transition-colors flex flex-col gap-2 cursor-pointer group focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#6b1122]/20"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-[#7a6c6d]">Neraca Aset</span>
            <ChevronRight
              className="w-4 h-4 text-[#a7999a] group-hover:text-[#58111e] transition-colors"
              aria-hidden="true"
            />
          </div>
          {isLoading ? (
            <div className="skeleton-bar h-7 w-40 rounded-md" />
          ) : (
            <div
              className={`font-mono tabular-nums text-[22px] font-semibold tracking-tight leading-snug ${
                !hideTotalWealth && summary.asetTotal < 0 ? 'text-[#c81e1e]' : 'text-[#1f1718]'
              }`}
            >
              {maskAmount(summary.asetTotal)}
            </div>
          )}
          <div className="text-[12.5px] text-[#7a6c6d] flex flex-wrap items-center gap-x-2 gap-y-0.5">
            {isLoading ? (
              <span>Memuat...</span>
            ) : (
              <>
                <span>
                  Modal{' '}
                  <span className="font-mono tabular-nums text-[#3a2f30]">
                    {maskCompact(summary.asetPokok)}
                  </span>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Imbal{' '}
                  <span
                    className={`font-mono tabular-nums ${
                      hideTotalWealth
                        ? 'text-[#3a2f30]'
                        : summary.asetImbalHasil > 0
                          ? 'text-[#15803d]'
                          : summary.asetImbalHasil < 0
                            ? 'text-[#c81e1e]'
                            : 'text-[#3a2f30]'
                    }`}
                  >
                    {maskSignedCompact(summary.asetImbalHasil)}
                  </span>
                </span>
              </>
            )}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('target')}
          className="text-left bg-white border border-[#e7dfd8] rounded-[10px] px-5 py-4.5 hover:border-[#c9a86a] transition-colors flex flex-col gap-2 cursor-pointer group focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#6b1122]/20"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-[#7a6c6d]">Target Dana</span>
            <ChevronRight
              className="w-4 h-4 text-[#a7999a] group-hover:text-[#58111e] transition-colors"
              aria-hidden="true"
            />
          </div>
          {isLoading ? (
            <div className="skeleton-bar h-7 w-40 rounded-md" />
          ) : (
            <div className="font-mono tabular-nums text-[22px] font-semibold tracking-tight leading-snug text-[#1f1718]">
              {maskAmount(summary.targetPencapaian)}
            </div>
          )}
          <div className="flex flex-col gap-1.5">
            <div className="h-1.5 w-full rounded-full bg-[#efe7e1] overflow-hidden">
              <div
                className="h-full bg-[#58111e] rounded-full transition-all"
                style={{ width: `${summary.targetPct}%` }}
              />
            </div>
            <span className="text-[12.5px] text-[#7a6c6d] tabular-nums">
              {isLoading
                ? 'Memuat...'
                : targets.length === 0
                  ? 'Belum ada target'
                  : `${summary.targetPct}% dari ${maskCompact(summary.targetKebutuhan)} (${targets.length} target)`}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('utang')}
          className="text-left bg-white border border-[#e7dfd8] rounded-[10px] px-5 py-4.5 hover:border-[#c9a86a] transition-colors flex flex-col gap-2 cursor-pointer group focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#6b1122]/20"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-[#7a6c6d]">Utang (Angsuran/Bln)</span>
            <ChevronRight
              className="w-4 h-4 text-[#a7999a] group-hover:text-[#58111e] transition-colors"
              aria-hidden="true"
            />
          </div>
          {isLoading ? (
            <div className="skeleton-bar h-7 w-40 rounded-md" />
          ) : (
            <div
              className={`font-mono tabular-nums text-[22px] font-semibold tracking-tight leading-snug ${
                !hideTotalWealth && summary.debtMonthlyTotal > 0
                  ? 'text-[#c81e1e]'
                  : 'text-[#1f1718]'
              }`}
            >
              {maskAmount(summary.debtMonthlyTotal)}
            </div>
          )}
          <span className="text-[12.5px] text-[#7a6c6d] tabular-nums">
            {isLoading
              ? 'Memuat...'
              : `${summary.unpaidDebtCount} belum lunas dari ${debts.length} utang`}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('piutang')}
          className="text-left bg-white border border-[#e7dfd8] rounded-[10px] px-5 py-4.5 hover:border-[#c9a86a] transition-colors flex flex-col gap-2 cursor-pointer group focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#6b1122]/20"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-[#7a6c6d]">Piutang Belum Lunas</span>
            <ChevronRight
              className="w-4 h-4 text-[#a7999a] group-hover:text-[#58111e] transition-colors"
              aria-hidden="true"
            />
          </div>
          {isLoading ? (
            <div className="skeleton-bar h-7 w-40 rounded-md" />
          ) : (
            <div className="font-mono tabular-nums text-[22px] font-semibold tracking-tight leading-snug text-[#1f1718]">
              {maskAmount(summary.receivableUnpaidTotal)}
            </div>
          )}
          <span className="text-[12.5px] text-[#7a6c6d] tabular-nums">
            {isLoading
              ? 'Memuat...'
              : `${summary.unpaidReceivableCount} belum lunas dari ${receivables.length} piutang`}
          </span>
        </button>
      </section>

      {/* Bottom: Rekap Keseluruhan & Export PDF / Backup */}
      <section
        id="rekapKeseluruhan"
        aria-labelledby="rekapKeseluruhanHeading"
        className="bg-white border border-[#e7dfd8] rounded-[10px] scroll-mt-24"
      >
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#e7dfd8] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <h2
              id="rekapKeseluruhanHeading"
              className="text-[15px] font-semibold tracking-tight text-[#1f1718]"
            >
              Rekap Keseluruhan
            </h2>
            <p className="text-[13px] text-[#7a6c6d] leading-snug">
              Gabungan seluruh saldo kas, nilai investasi (modal &amp; imbal hasil bersih aset), target, utang, dan piutang Anda.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadOverallPdf}
            disabled={isLoading}
            className="h-11 sm:h-10 px-4.5 w-full sm:w-auto rounded-lg border border-[#6b1122] bg-white text-[#6b1122] text-sm font-semibold hover:bg-[#faf1f3] hover:border-[#4f0c19] hover:text-[#4f0c19] disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#c9a86a]/50"
          >
            <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Download PDF Rekap</span>
          </button>
        </div>

        <div className="p-4 sm:px-6 sm:py-5 flex flex-col gap-4">
          <div className="overflow-x-auto border border-[#e7dfd8] rounded-lg">
            <table className="w-full text-left border-collapse min-w-[440px]">
              <thead>
                <tr className="bg-[#f4eee9] border-b border-[#e7dfd8] text-[12.5px] font-semibold text-[#5c4f50]">
                  <th className="py-2.5 px-3.5">Pos Keuangan</th>
                  <th className="py-2.5 px-3.5">Keterangan</th>
                  <th className="py-2.5 px-3.5 text-right">Nominal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eee6df] text-[13.5px] text-[#1f1718]">
                <tr>
                  <td className="py-2.5 px-3.5 font-medium">Saldo Bank Keluarga</td>
                  <td className="py-2.5 px-3.5 text-[#7a6c6d] tabular-nums">{bankCount} transaksi</td>
                  <td className="py-2.5 px-3.5 text-right font-mono tabular-nums font-medium">
                    {maskAmount(bankSaldo)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3.5 font-medium">Saldo Cash Keluarga</td>
                  <td className="py-2.5 px-3.5 text-[#7a6c6d] tabular-nums">{cashCount} transaksi</td>
                  <td className="py-2.5 px-3.5 text-right font-mono tabular-nums font-medium">
                    {maskAmount(cashSaldo)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3.5 font-medium">Saldo Bank Usaha</td>
                  <td className="py-2.5 px-3.5 text-[#7a6c6d] tabular-nums">{usahaBankCount} transaksi</td>
                  <td className="py-2.5 px-3.5 text-right font-mono tabular-nums font-medium">
                    {maskAmount(usahaBankSaldo)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3.5 font-medium">Saldo Cash Usaha</td>
                  <td className="py-2.5 px-3.5 text-[#7a6c6d] tabular-nums">{usahaCashCount} transaksi</td>
                  <td className="py-2.5 px-3.5 text-right font-mono tabular-nums font-medium">
                    {maskAmount(usahaCashSaldo)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3.5 font-medium">Neraca Aset (Nilai Pokok)</td>
                  <td className="py-2.5 px-3.5 text-[#7a6c6d] tabular-nums">{assets.length} aset</td>
                  <td className="py-2.5 px-3.5 text-right font-mono tabular-nums font-medium">
                    {maskAmount(summary.asetPokok)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3.5 font-medium">Imbal Hasil Bersih Aset</td>
                  <td className="py-2.5 px-3.5 text-[#7a6c6d] tabular-nums">
                    {summary.asetImbalCount} aset berimbal hasil
                  </td>
                  <td
                    className={`py-2.5 px-3.5 text-right font-mono tabular-nums font-medium ${
                      hideTotalWealth
                        ? ''
                        : summary.asetImbalHasil > 0
                          ? 'text-[#15803d]'
                          : summary.asetImbalHasil < 0
                            ? 'text-[#c81e1e]'
                            : ''
                    }`}
                  >
                    {maskSignedAmount(summary.asetImbalHasil)}
                  </td>
                </tr>
                <tr className="bg-[#faf5ef] font-semibold text-[#58111e]">
                  <td className="py-2.5 px-3.5">Total Keseluruhan Kekayaan</td>
                  <td className="py-2.5 px-3.5 text-[12.5px] font-normal text-[#7a6c6d]">
                    Bank + Cash + Usaha + Modal &amp; Imbal Hasil Bersih Aset
                  </td>
                  <td className="py-2.5 px-3.5 text-right font-mono tabular-nums">
                    {maskAmount(summary.totalKekayaan)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3.5 font-medium text-[#5c4f50]">Kekurangan Target</td>
                  <td className="py-2.5 px-3.5 text-[#7a6c6d] tabular-nums">
                    {targets.length} target · tercapai {maskCompact(summary.targetPencapaian)}
                  </td>
                  <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-[#5c4f50]">
                    {maskAmount(summary.targetKekurangan)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3.5 font-medium text-[#5c4f50]">Utang (Angsuran/Bulan)</td>
                  <td className="py-2.5 px-3.5 text-[#7a6c6d] tabular-nums">
                    {summary.unpaidDebtCount} belum lunas (terpisah)
                  </td>
                  <td
                    className={`py-2.5 px-3.5 text-right font-mono tabular-nums ${
                      !hideTotalWealth && summary.debtMonthlyTotal > 0
                        ? 'text-[#c81e1e] font-medium'
                        : 'text-[#5c4f50]'
                    }`}
                  >
                    {maskAmount(summary.debtMonthlyTotal)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3.5 font-medium text-[#5c4f50]">Piutang Belum Lunas</td>
                  <td className="py-2.5 px-3.5 text-[#7a6c6d] tabular-nums">
                    {summary.unpaidReceivableCount} belum lunas (terpisah)
                  </td>
                  <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-[#5c4f50]">
                    {maskAmount(summary.receivableUnpaidTotal)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <p className="text-[12.5px] text-[#7a6c6d] leading-relaxed">
            Utang tidak dikurangkan dari total kekayaan karena yang dicatat hanya angsuran per bulan.
            Piutang yang belum lunas ditampilkan terpisah agar tidak mencampur dana yang belum kembali.
          </p>

          {pdfStatus.text && (
            <p
              role="status"
              aria-live="polite"
              className={`text-[13.5px] ${
                pdfStatus.type === 'error'
                  ? 'text-[#c81e1e] font-medium'
                  : 'text-[#15803d] font-medium'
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

          <div className="pt-4 border-t border-[#e7dfd8] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <h3 className="text-[13.5px] font-semibold text-[#1f1718]">
                {isDemoMode ? 'Mode Demo & Data Lokal' : 'Privasi & Hapus Akun'}
              </h3>
              <p className="text-[13px] text-[#7a6c6d] leading-snug">
                {isDemoMode
                  ? 'Keluar dari mode tamu dan hapus seluruh data contoh yang tersimpan di browser ini.'
                  : 'Hapus permanen akun Google Anda di aplikasi ini beserta seluruh data di cloud.'}{' '}
                <a
                  href="/Buku-Kas-SImple/privacy.html"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 underline text-[#58111e] hover:text-[#4f0c19]"
                >
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Kebijakan Privasi</span>
                </a>
              </p>
            </div>
            <button
              type="button"
              onClick={isDemoMode ? onExitDemo : onOpenDeleteAccount}
              className="h-11 sm:h-10 px-4 w-full sm:w-auto rounded-lg bg-[#c81e1e] text-white text-sm font-semibold hover:bg-[#a61818] inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#c81e1e]/35"
            >
              <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {isDemoMode ? 'Keluar & Hapus Data Demo' : 'Hapus Akun & Semua Data'}
              </span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
