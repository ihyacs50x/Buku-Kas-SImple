import {
  ALLOC_CATEGORIES,
  ASSET_RETURN_PERIOD_LABELS,
  AllocationCategoryKey,
  AllocationCategoryMeta,
  AllocationRatios,
  AssetRecord,
  AssetReturnPeriod,
  AssetReturnType,
  DATE_PATTERN,
  SheetKey,
  TransactionRecord,
  TransactionWithBalance,
  VALID_ASSET_RETURN_PERIODS,
  VALID_CATEGORIES,
  VALID_WALLETS,
  WalletKey,
  WalletTransferRecord,
} from '../types/cashbook';

const idrFormatter = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 0,
});

const pctFormatter = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 1,
});

const returnPctFormatter = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 2,
});

const dateFormatter = new Intl.DateTimeFormat('id-ID', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

const ALLOC_TAG_RE = /^\s*\[(donates|invests|wants|needs)\]\s*/i;

export function formatRupiah(amount: number): string {
  const n = Math.round(Number(amount) || 0);
  if (n < 0) {
    return `-Rp ${idrFormatter.format(Math.abs(n))}`;
  }
  return `Rp ${idrFormatter.format(n)}`;
}

export function formatMoneyDigits(raw: string): string {
  const digits = raw.replace(/[^0-9]/g, '');
  if (!digits) return '';
  const num = Number(digits);
  if (!Number.isFinite(num)) return '';
  return idrFormatter.format(num);
}

export function parseMoneyDigits(formatted: string): number {
  const digits = formatted.replace(/[^0-9]/g, '');
  if (!digits) return 0;
  const num = Number(digits);
  return Number.isFinite(num) ? Math.min(num, 999999999999) : 0;
}

export function formatPct(value: number): string {
  const n = Number(value) || 0;
  return `${pctFormatter.format(n)}%`;
}

export function formatReturnPct(value: number): string {
  const n = Number(value) || 0;
  return `${returnPctFormatter.format(n)}%`;
}

export function formatReturnPctInput(value: number): string {
  const n = Math.round((Number(value) || 0) * 100) / 100;
  if (n <= 0) return '';
  return String(n).replace('.', ',');
}

export function sanitizeReturnPctText(raw: string): string {
  const cleaned = raw.replace(/[^0-9.,]/g, '').replace(/\./g, ',');
  const firstComma = cleaned.indexOf(',');
  if (firstComma === -1) return cleaned.slice(0, 4);
  const intPart = cleaned.slice(0, firstComma).slice(0, 4);
  const decPart = cleaned.slice(firstComma + 1).replace(/,/g, '').slice(0, 2);
  return `${intPart},${decPart}`;
}

export function parseReturnPct(raw: string | number | undefined | null): number {
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw < 0) return 0;
    return Math.min(Math.round(raw * 100) / 100, 1000);
  }
  const text = String(raw || '').trim().replace(/\s+/g, '').replace(',', '.');
  if (!text) return 0;
  const num = Number(text);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.min(Math.round(num * 100) / 100, 1000);
}

export function normalizeAssetReturnType(value: unknown): AssetReturnType {
  return value === 'rugi' ? 'rugi' : 'untung';
}

export function normalizeAssetReturnPeriod(value: unknown): AssetReturnPeriod {
  if (
    typeof value === 'string' &&
    (VALID_ASSET_RETURN_PERIODS as readonly string[]).includes(value)
  ) {
    return value as AssetReturnPeriod;
  }
  return 'total';
}

export function getAssetPeriodLabel(value: unknown): string {
  return ASSET_RETURN_PERIOD_LABELS[normalizeAssetReturnPeriod(value)];
}

export function getSignedImbalHasil(
  asset: Pick<AssetRecord, 'imbalHasil'> & { imbalHasilTipe?: AssetReturnType | string | null },
): number {
  const amount = Math.max(0, Math.round(Number(asset.imbalHasil) || 0));
  if (amount === 0) return 0;
  return normalizeAssetReturnType(asset.imbalHasilTipe) === 'rugi' ? -amount : amount;
}

export function getNilaiInvestasi(
  asset: Pick<AssetRecord, 'nilaiPokok' | 'imbalHasil'> & {
    imbalHasilTipe?: AssetReturnType | string | null;
  },
): number {
  return (Math.round(Number(asset.nilaiPokok) || 0)) + getSignedImbalHasil(asset);
}

export function formatSignedRupiah(amount: number): string {
  const n = Math.round(Number(amount) || 0);
  if (n > 0) return `+${formatRupiah(n)}`;
  if (n < 0) return `-${formatRupiah(Math.abs(n))}`;
  return formatRupiah(0);
}

export function getTodayLocalISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getMonthStartLocalISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}-01`;
}

export function formatDateDisplay(raw: string): string {
  const text = String(raw || '').trim();
  if (!text) return '—';
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (match) {
    const dt = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    if (!Number.isNaN(dt.getTime())) {
      return dateFormatter.format(dt);
    }
  }
  return text;
}

export function isValidCalendarDate(ymd: string): boolean {
  if (!DATE_PATTERN.test(ymd)) return false;
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export function isAllocationCategory(value: unknown): value is AllocationCategoryKey {
  return (
    typeof value === 'string' &&
    (VALID_CATEGORIES as readonly string[]).includes(value)
  );
}

export function getCategoryMeta(
  key: AllocationCategoryKey | null | undefined,
): AllocationCategoryMeta | null {
  if (!key) return null;
  return ALLOC_CATEGORIES.find((cat) => cat.key === key) || null;
}

export function parseCategoryFromText(text: string): AllocationCategoryKey | null {
  const match = String(text || '').match(ALLOC_TAG_RE);
  if (!match) return null;
  const lowered = match[1].toLowerCase();
  return isAllocationCategory(lowered) ? lowered : null;
}

export function stripCategoryPrefix(text: string): string {
  return String(text || '').replace(ALLOC_TAG_RE, '');
}

export function applyCategoryPrefix(
  text: string,
  category: AllocationCategoryKey | null,
): string {
  const clean = stripCategoryPrefix(text);
  if (!category) return clean;
  const meta = getCategoryMeta(category);
  if (!meta) return clean;
  return `${meta.tag} ${clean}`;
}

export function isValidAllocationRatios(ratios: AllocationRatios): boolean {
  const vals = [
    ratios.donatesPct,
    ratios.investsPct,
    ratios.wantsPct,
    ratios.needsPct,
  ];
  if (vals.some((v) => !Number.isInteger(v) || v < 0 || v > 100)) return false;
  return vals[0] + vals[1] + vals[2] + vals[3] === 100;
}

export function sortAndComputeBalances(
  rows: TransactionRecord[],
): TransactionWithBalance[] {
  const sorted = [...rows].sort((a, b) => {
    if (a.tanggal !== b.tanggal) {
      return a.tanggal < b.tanggal ? -1 : 1;
    }
    if (a.createdAtMs !== b.createdAtMs) {
      return a.createdAtMs - b.createdAtMs;
    }
    return a.id.localeCompare(b.id);
  });

  let running = 0;
  return sorted.map((row) => {
    running += row.masuk - row.keluar;
    return {
      ...row,
      saldo: running,
    };
  });
}

export function getRowCategory(row: TransactionRecord): AllocationCategoryKey | null {
  if (row.sheet !== 'kasKeluarga') return null;
  if (row.category && isAllocationCategory(row.category)) return row.category;
  return parseCategoryFromText(row.keterangan);
}

export function isWalletKey(value: unknown): value is WalletKey {
  return typeof value === 'string' && (VALID_WALLETS as readonly string[]).includes(value);
}

export function getRowWallet(
  row: Pick<TransactionRecord, 'sheet' | 'wallet'>,
): WalletKey {
  return isWalletKey(row.wallet) ? row.wallet : 'bank';
}

export function getWalletLabel(
  wallet: WalletKey,
  sheet: SheetKey = 'kasKeluarga',
): string {
  const suffix = sheet === 'kasUsaha' ? 'Usaha' : 'Keluarga';
  return wallet === 'cash' ? `Saldo Cash ${suffix}` : `Saldo Bank ${suffix}`;
}

export function getWalletShortLabel(wallet: WalletKey): string {
  return wallet === 'cash' ? 'Cash' : 'Bank';
}

export function computeWalletBalances(
  rows: TransactionRecord[],
  transfers: WalletTransferRecord[] = [],
  sheet: SheetKey = 'kasKeluarga',
): {
  bankSaldo: number;
  bankCount: number;
  cashSaldo: number;
  cashCount: number;
} {
  let bankSaldo = 0;
  let bankCount = 0;
  let cashSaldo = 0;
  let cashCount = 0;

  for (const row of rows) {
    if (row.sheet !== sheet) continue;
    const delta = row.masuk - row.keluar;
    if (getRowWallet(row) === 'cash') {
      cashSaldo += delta;
      cashCount += 1;
    } else {
      bankSaldo += delta;
      bankCount += 1;
    }
  }

  for (const tr of transfers) {
    const trSheet: SheetKey = tr.sheet === 'kasUsaha' ? 'kasUsaha' : 'kasKeluarga';
    if (trSheet !== sheet) continue;
    const amount = Number(tr.amount) || 0;
    if (amount <= 0 || tr.fromWallet === tr.toWallet) continue;
    if (tr.fromWallet === 'bank' && tr.toWallet === 'cash') {
      bankSaldo -= amount;
      cashSaldo += amount;
    } else if (tr.fromWallet === 'cash' && tr.toWallet === 'bank') {
      cashSaldo -= amount;
      bankSaldo += amount;
    }
  }

  return { bankSaldo, bankCount, cashSaldo, cashCount };
}

export function getDaysUntilDate(ymd: string): number | null {
  if (!isValidCalendarDate(ymd)) return null;
  const [y, m, d] = ymd.split('-').map(Number);
  const target = new Date(y, m - 1, d);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}
