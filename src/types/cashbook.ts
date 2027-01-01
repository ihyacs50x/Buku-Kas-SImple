export type SheetKey = 'kasKeluarga' | 'kasUsaha';

export type WalletKey = 'bank' | 'cash';

export type AllocationCategoryKey = 'donates' | 'invests' | 'wants' | 'needs';

export interface AllocationRatios {
  donatesPct: number;
  investsPct: number;
  wantsPct: number;
  needsPct: number;
}

export interface TransactionRecord {
  id: string;
  ownerId: string;
  sheet: SheetKey;
  tanggal: string; // YYYY-MM-DD
  keterangan: string;
  category: AllocationCategoryKey | null;
  wallet: WalletKey | null;
  masuk: number;
  keluar: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface TransactionWithBalance extends TransactionRecord {
  saldo: number;
}

export interface TransactionInput {
  sheet: SheetKey;
  tanggal: string;
  keterangan: string;
  category: AllocationCategoryKey | null;
  wallet: WalletKey | null;
  masuk: number;
  keluar: number;
}

export interface SheetMetadata {
  key: SheetKey;
  label: string;
  saldoLabel: string;
  saldoBankLabel?: string;
  saldoCashLabel?: string;
  masukLabel: string;
  keluarLabel: string;
  placeholder: string;
  pdfTitle: string;
  pdfSlug: string;
}

export interface AllocationCategoryMeta {
  key: AllocationCategoryKey;
  label: string;
  tag: string;
  pctField: keyof AllocationRatios;
  defaultPct: number;
  color: string;
  soft: string;
  ring: string;
}

// Validation constants synced verbatim with firebase-blueprint.json
export const MAX_UID_LEN = 128;
export const MAX_DISPLAY_NAME_LEN = 120;
export const MAX_PHOTO_URL_LEN = 500;
export const MAX_DESCRIPTION_LEN = 240;
export const MAX_AMOUNT = 999999999999;
export const MAX_RETURN_PCT = 1000;
export const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const ID_PATTERN = /^[a-zA-Z0-9_\-]+$/;

export const DEFAULT_ALLOCATION: AllocationRatios = {
  donatesPct: 10,
  investsPct: 20,
  wantsPct: 30,
  needsPct: 40,
};

export const VALID_CATEGORIES: readonly AllocationCategoryKey[] = [
  'donates',
  'invests',
  'wants',
  'needs',
];

export const VALID_WALLETS: readonly WalletKey[] = ['bank', 'cash'];

export const WALLET_OPTIONS: ReadonlyArray<{
  key: WalletKey;
  label: string;
  shortLabel: string;
}> = [
  { key: 'bank', label: 'Saldo Bank Keluarga', shortLabel: 'Bank' },
  { key: 'cash', label: 'Saldo Cash Keluarga', shortLabel: 'Cash' },
];

export const SHEET_META: Record<SheetKey, SheetMetadata> = {
  kasKeluarga: {
    key: 'kasKeluarga',
    label: 'Kas Keluarga',
    saldoLabel: 'Total Saldo',
    saldoBankLabel: 'Saldo Bank Keluarga',
    saldoCashLabel: 'Saldo Cash Keluarga',
    masukLabel: 'Uang Keluarga Masuk',
    keluarLabel: 'Uang Keluarga Keluar',
    placeholder: 'Contoh: Belanja dapur atau bayar listrik rumah',
    pdfTitle: 'Rekap Kas Keluarga',
    pdfSlug: 'kas-keluarga',
  },
  kasUsaha: {
    key: 'kasUsaha',
    label: 'Kas Usaha',
    saldoLabel: 'Total Saldo Usaha',
    saldoBankLabel: 'Saldo Bank Usaha',
    saldoCashLabel: 'Saldo Cash Usaha',
    masukLabel: 'Uang Usaha Masuk',
    keluarLabel: 'Uang Usaha Keluar',
    placeholder: 'Contoh: Penjualan produk atau beli bahan baku',
    pdfTitle: 'Rekap Kas Usaha',
    pdfSlug: 'kas-usaha',
  },
};

export const ALLOC_CATEGORIES: readonly AllocationCategoryMeta[] = [
  {
    key: 'donates',
    label: 'Donates',
    tag: '[Donates]',
    pctField: 'donatesPct',
    defaultPct: 10,
    color: '#6b1122',
    soft: '#faf1f3',
    ring: 'rgba(107, 17, 34, 0.18)',
  },
  {
    key: 'invests',
    label: 'Invests',
    tag: '[Invests]',
    pctField: 'investsPct',
    defaultPct: 20,
    color: '#1e40af',
    soft: '#eff6ff',
    ring: 'rgba(30, 64, 175, 0.18)',
  },
  {
    key: 'wants',
    label: 'Wants',
    tag: '[Wants]',
    pctField: 'wantsPct',
    defaultPct: 30,
    color: '#a16207',
    soft: '#fbf6ec',
    ring: 'rgba(161, 98, 7, 0.2)',
  },
  {
    key: 'needs',
    label: 'Needs',
    tag: '[Needs]',
    pctField: 'needsPct',
    defaultPct: 40,
    color: '#44403c',
    soft: '#f5f5f4',
    ring: 'rgba(68, 64, 60, 0.18)',
  },
];

export type WorkspaceTabKey =
  | 'home'
  | SheetKey
  | 'neracaAset'
  | 'target'
  | 'utang'
  | 'piutang';

export type SettlementStatus = 'belum_lunas' | 'lunas';

export const VALID_SETTLEMENT_STATUSES: readonly SettlementStatus[] = [
  'belum_lunas',
  'lunas',
];

export const SETTLEMENT_STATUS_LABELS: Record<SettlementStatus, string> = {
  belum_lunas: 'Belum Lunas',
  lunas: 'Lunas',
};

export type AssetReturnType = 'untung' | 'rugi';

export type AssetReturnPeriod = 'total' | 'bulanan' | 'triwulan' | 'semester' | 'tahunan';

export const VALID_ASSET_RETURN_TYPES: readonly AssetReturnType[] = ['untung', 'rugi'];

export const VALID_ASSET_RETURN_PERIODS: readonly AssetReturnPeriod[] = [
  'total',
  'bulanan',
  'triwulan',
  'semester',
  'tahunan',
];

export const ASSET_RETURN_PERIOD_LABELS: Record<AssetReturnPeriod, string> = {
  total: 'Total',
  bulanan: 'Per Bulan',
  triwulan: 'Per 3 Bulan',
  semester: 'Per 6 Bulan',
  tahunan: 'Per Tahun',
};

export const ASSET_RETURN_PERIOD_OPTIONS: ReadonlyArray<{
  key: AssetReturnPeriod;
  label: string;
}> = VALID_ASSET_RETURN_PERIODS.map((key) => ({
  key,
  label: ASSET_RETURN_PERIOD_LABELS[key],
}));

export interface AssetRecord {
  id: string;
  ownerId: string;
  jenisAset: string;
  lokasiProduk: string;
  nilaiPokok: number;
  imbalHasil: number;
  imbalHasilPct: number;
  imbalHasilTipe: AssetReturnType;
  imbalHasilPeriode: AssetReturnPeriod;
  tanggalBeli: string; // YYYY-MM-DD
  tanggalJatuhTempo: string | null; // YYYY-MM-DD | null
  createdAtMs: number;
  updatedAtMs: number;
}

export interface AssetInput {
  jenisAset: string;
  lokasiProduk: string;
  nilaiPokok: number;
  imbalHasil?: number;
  imbalHasilPct?: number;
  imbalHasilTipe?: AssetReturnType;
  imbalHasilPeriode?: AssetReturnPeriod;
  tanggalBeli: string;
  tanggalJatuhTempo: string | null;
}

export interface TargetRecord {
  id: string;
  ownerId: string;
  namaTarget: string;
  kebutuhanDana: number;
  pencapaianSaatIni: number;
  targetWaktu: string | null; // YYYY-MM-DD | null
  createdAtMs: number;
  updatedAtMs: number;
}

export interface TargetInput {
  namaTarget: string;
  kebutuhanDana: number;
  pencapaianSaatIni: number;
  targetWaktu: string | null;
}

export interface DebtRecord {
  id: string;
  ownerId: string;
  namaUtang: string;
  angsuranPerBulan: number;
  tanggalJatuhTempo: string; // YYYY-MM-DD
  status: SettlementStatus;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface DebtInput {
  namaUtang: string;
  angsuranPerBulan: number;
  tanggalJatuhTempo: string;
  status: SettlementStatus;
}

export interface ReceivableRecord {
  id: string;
  ownerId: string;
  tanggalPinjam: string; // YYYY-MM-DD
  namaPeminjam: string;
  keperluan: string;
  jumlah: number;
  rencanaBayar: string;
  status: SettlementStatus;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ReceivableInput {
  tanggalPinjam: string;
  namaPeminjam: string;
  keperluan: string;
  jumlah: number;
  rencanaBayar: string;
  status: SettlementStatus;
}

export interface WalletTransferRecord {
  id: string;
  ownerId: string;
  sheet: SheetKey;
  tanggal: string; // YYYY-MM-DD
  fromWallet: WalletKey;
  toWallet: WalletKey;
  amount: number;
  keterangan: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface WalletTransferInput {
  sheet?: SheetKey;
  tanggal: string;
  fromWallet: WalletKey;
  toWallet: WalletKey;
  amount: number;
  keterangan: string;
}

export const MAX_ASSET_TYPE_LEN = 80;
export const MAX_ASSET_LOCATION_LEN = 160;
export const MAX_TARGET_NAME_LEN = 120;
export const MAX_DEBT_NAME_LEN = 120;
export const MAX_RECEIVABLE_NAME_LEN = 120;
export const MAX_RECEIVABLE_PURPOSE_LEN = 200;
export const MAX_RECEIVABLE_PLAN_LEN = 120;
export const MAX_TRANSFER_NOTE_LEN = 160;

export const CATEGORY_ERROR_TEXT =
  'Pilih jenis pengeluaran (Donates, Invests, Wants, atau Needs) untuk Uang Keluarga Keluar.';
export const DEFAULT_FORM_HINT =
  'Kosongkan nominal yang tidak terpakai (otomatis bernilai 0).';

export interface BackupPayloadV1 {
  app: 'buku-kas-usaha-keluarga';
  version: 1;
  exportedAt: string;
  allocation: AllocationRatios;
  transactions: Array<{
    sheet: SheetKey;
    tanggal: string;
    keterangan: string;
    category: AllocationCategoryKey | null;
    wallet: WalletKey | null;
    masuk: number;
    keluar: number;
  }>;
  assets?: AssetInput[];
  targets?: TargetInput[];
  debts?: DebtInput[];
  receivables?: ReceivableInput[];
  walletTransfers?: WalletTransferInput[];
}
