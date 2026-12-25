export type SheetKey = 'kasKeluarga' | 'kasUsaha';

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
  masuk: number;
  keluar: number;
}

export interface SheetMetadata {
  key: SheetKey;
  label: string;
  saldoLabel: string;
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

export const SHEET_META: Record<SheetKey, SheetMetadata> = {
  kasKeluarga: {
    key: 'kasKeluarga',
    label: 'Kas Keluarga',
    saldoLabel: 'Saldo Keluarga',
    masukLabel: 'Uang Keluarga Masuk',
    keluarLabel: 'Uang Keluarga Keluar',
    placeholder: 'Contoh: Belanja dapur atau bayar listrik rumah',
    pdfTitle: 'Rekap Kas Keluarga',
    pdfSlug: 'kas-keluarga',
  },
  kasUsaha: {
    key: 'kasUsaha',
    label: 'Kas Usaha',
    saldoLabel: 'Saldo Usaha',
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
    color: '#0f766e',
    soft: '#f0fdfa',
    ring: 'rgba(15, 118, 110, 0.18)',
  },
  {
    key: 'invests',
    label: 'Invests',
    tag: '[Invests]',
    pctField: 'investsPct',
    defaultPct: 20,
    color: '#2563eb',
    soft: '#eff6ff',
    ring: 'rgba(37, 99, 235, 0.18)',
  },
  {
    key: 'wants',
    label: 'Wants',
    tag: '[Wants]',
    pctField: 'wantsPct',
    defaultPct: 30,
    color: '#d97706',
    soft: '#fffbeb',
    ring: 'rgba(217, 119, 6, 0.2)',
  },
  {
    key: 'needs',
    label: 'Needs',
    tag: '[Needs]',
    pctField: 'needsPct',
    defaultPct: 40,
    color: '#334155',
    soft: '#f1f5f9',
    ring: 'rgba(51, 65, 85, 0.18)',
  },
];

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
    masuk: number;
    keluar: number;
  }>;
}
