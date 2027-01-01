import {
  AllocationRatios,
  AssetInput,
  AssetRecord,
  BackupPayloadV1,
  DebtInput,
  DebtRecord,
  DEFAULT_ALLOCATION,
  ReceivableInput,
  ReceivableRecord,
  SettlementStatus,
  TargetInput,
  TargetRecord,
  TransactionInput,
  TransactionRecord,
  WalletTransferInput,
  WalletTransferRecord,
} from '../types/cashbook';
import {
  getTodayLocalISO,
  isValidAllocationRatios,
  normalizeAssetReturnPeriod,
  normalizeAssetReturnType,
} from './format';
import {
  normalizeSettlementStatus,
  validateAndSanitizeAsset,
  validateAndSanitizeDebt,
  validateAndSanitizeReceivable,
  validateAndSanitizeTarget,
  validateAndSanitizeTransaction,
  validateAndSanitizeWalletTransfer,
} from './cashbookService';

export const DEMO_MODE_KEY = 'buku_kas_demo_mode';
export const DEMO_DATA_KEY = 'buku_kas_demo_data_v1';
export const DEMO_UID = 'demo-user';

export interface DemoStore {
  allocation: AllocationRatios;
  transactions: TransactionRecord[];
  assets: AssetRecord[];
  targets: TargetRecord[];
  debts: DebtRecord[];
  receivables: ReceivableRecord[];
  walletTransfers: WalletTransferRecord[];
}

function generateId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function offsetDateISO(baseISO: string, daysDelta: number): string {
  const [y, m, d] = baseISO.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + daysDelta);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function createSeedDemoStore(): DemoStore {
  const today = getTodayLocalISO();
  const now = Date.now();

  const transactions: TransactionRecord[] = [
    {
      id: 'demo-tx-1',
      ownerId: DEMO_UID,
      sheet: 'kasKeluarga',
      tanggal: offsetDateISO(today, -12),
      keterangan: 'Gaji Bulanan',
      category: null,
      wallet: 'bank',
      masuk: 8500000,
      keluar: 0,
      createdAtMs: now - 12 * 86400000,
      updatedAtMs: now - 12 * 86400000,
    },
    {
      id: 'demo-tx-2',
      ownerId: DEMO_UID,
      sheet: 'kasKeluarga',
      tanggal: offsetDateISO(today, -10),
      keterangan: 'Pendapatan Sampingan',
      category: null,
      wallet: 'cash',
      masuk: 1500000,
      keluar: 0,
      createdAtMs: now - 10 * 86400000,
      updatedAtMs: now - 10 * 86400000,
    },
    {
      id: 'demo-tx-3',
      ownerId: DEMO_UID,
      sheet: 'kasKeluarga',
      tanggal: offsetDateISO(today, -8),
      keterangan: '[Needs] Belanja dapur & kebutuhan rumah',
      category: 'needs',
      wallet: 'bank',
      masuk: 0,
      keluar: 1850000,
      createdAtMs: now - 8 * 86400000,
      updatedAtMs: now - 8 * 86400000,
    },
    {
      id: 'demo-tx-4',
      ownerId: DEMO_UID,
      sheet: 'kasKeluarga',
      tanggal: offsetDateISO(today, -6),
      keterangan: '[Donates] Sedekah & infak keluarga',
      category: 'donates',
      wallet: 'cash',
      masuk: 0,
      keluar: 350000,
      createdAtMs: now - 6 * 86400000,
      updatedAtMs: now - 6 * 86400000,
    },
    {
      id: 'demo-tx-5',
      ownerId: DEMO_UID,
      sheet: 'kasKeluarga',
      tanggal: offsetDateISO(today, -4),
      keterangan: '[Invests] Tabungan emas & reksadana',
      category: 'invests',
      wallet: 'bank',
      masuk: 0,
      keluar: 1000000,
      createdAtMs: now - 4 * 86400000,
      updatedAtMs: now - 4 * 86400000,
    },
    {
      id: 'demo-tx-6',
      ownerId: DEMO_UID,
      sheet: 'kasKeluarga',
      tanggal: offsetDateISO(today, -2),
      keterangan: '[Wants] Makan malam keluarga akhir pekan',
      category: 'wants',
      wallet: 'cash',
      masuk: 0,
      keluar: 420000,
      createdAtMs: now - 2 * 86400000,
      updatedAtMs: now - 2 * 86400000,
    },
    {
      id: 'demo-tx-7',
      ownerId: DEMO_UID,
      sheet: 'kasUsaha',
      tanggal: offsetDateISO(today, -9),
      keterangan: 'Penjualan produk paket A',
      category: null,
      wallet: 'bank',
      masuk: 4200000,
      keluar: 0,
      createdAtMs: now - 9 * 86400000,
      updatedAtMs: now - 9 * 86400000,
    },
    {
      id: 'demo-tx-8',
      ownerId: DEMO_UID,
      sheet: 'kasUsaha',
      tanggal: offsetDateISO(today, -5),
      keterangan: 'Pembelian bahan baku & kemasan',
      category: null,
      wallet: 'cash',
      masuk: 0,
      keluar: 1350000,
      createdAtMs: now - 5 * 86400000,
      updatedAtMs: now - 5 * 86400000,
    },
    {
      id: 'demo-tx-9',
      ownerId: DEMO_UID,
      sheet: 'kasUsaha',
      tanggal: offsetDateISO(today, -1),
      keterangan: 'Pesanan grosir pelanggan tetap',
      category: null,
      wallet: 'bank',
      masuk: 2100000,
      keluar: 0,
      createdAtMs: now - 1 * 86400000,
      updatedAtMs: now - 1 * 86400000,
    },
  ];

  const assets: AssetRecord[] = [
    {
      id: 'demo-asset-1',
      ownerId: DEMO_UID,
      jenisAset: 'Emas Batangan',
      lokasiProduk: 'Logam Mulia Antam 10 gr (Brankas Rumah)',
      nilaiPokok: 14500000,
      imbalHasil: 1450000,
      imbalHasilPct: 10,
      imbalHasilTipe: 'untung',
      imbalHasilPeriode: 'total',
      tanggalBeli: offsetDateISO(today, -180),
      tanggalJatuhTempo: null,
      createdAtMs: now - 180 * 86400000,
      updatedAtMs: now - 180 * 86400000,
    },
    {
      id: 'demo-asset-2',
      ownerId: DEMO_UID,
      jenisAset: 'Deposito',
      lokasiProduk: 'Deposito Syariah 12 Bulan',
      nilaiPokok: 10000000,
      imbalHasil: 500000,
      imbalHasilPct: 5,
      imbalHasilTipe: 'untung',
      imbalHasilPeriode: 'tahunan',
      tanggalBeli: offsetDateISO(today, -90),
      tanggalJatuhTempo: offsetDateISO(today, 275),
      createdAtMs: now - 90 * 86400000,
      updatedAtMs: now - 90 * 86400000,
    },
  ];

  const targets: TargetRecord[] = [
    {
      id: 'demo-target-1',
      ownerId: DEMO_UID,
      namaTarget: 'Dana Darurat Keluarga',
      kebutuhanDana: 30000000,
      pencapaianSaatIni: 16500000,
      targetWaktu: offsetDateISO(today, 300),
      createdAtMs: now - 30 * 86400000,
      updatedAtMs: now - 30 * 86400000,
    },
    {
      id: 'demo-target-2',
      ownerId: DEMO_UID,
      namaTarget: 'Dana Pendidikan Anak',
      kebutuhanDana: 20000000,
      pencapaianSaatIni: 6000000,
      targetWaktu: offsetDateISO(today, 540),
      createdAtMs: now - 20 * 86400000,
      updatedAtMs: now - 20 * 86400000,
    },
  ];

  const debts: DebtRecord[] = [
    {
      id: 'demo-debt-1',
      ownerId: DEMO_UID,
      namaUtang: 'Cicilan Motor (Leasing)',
      angsuranPerBulan: 950000,
      tanggalJatuhTempo: offsetDateISO(today, 14),
      status: 'belum_lunas',
      createdAtMs: now - 15 * 86400000,
      updatedAtMs: now - 15 * 86400000,
    },
    {
      id: 'demo-debt-2',
      ownerId: DEMO_UID,
      namaUtang: 'Arisan Keluarga',
      angsuranPerBulan: 300000,
      tanggalJatuhTempo: offsetDateISO(today, -3),
      status: 'lunas',
      createdAtMs: now - 25 * 86400000,
      updatedAtMs: now - 3 * 86400000,
    },
  ];

  const receivables: ReceivableRecord[] = [
    {
      id: 'demo-rec-1',
      ownerId: DEMO_UID,
      tanggalPinjam: offsetDateISO(today, -7),
      namaPeminjam: 'Budi (Rekan Kerja)',
      keperluan: 'Talangan kebutuhan acara kantor',
      jumlah: 500000,
      rencanaBayar: 'Akhir bulan ini',
      status: 'belum_lunas',
      createdAtMs: now - 7 * 86400000,
      updatedAtMs: now - 7 * 86400000,
    },
  ];

  return {
    allocation: { ...DEFAULT_ALLOCATION },
    transactions,
    assets,
    targets,
    debts,
    receivables,
    walletTransfers: [],
  };
}

export function isDemoModeActive(): boolean {
  try {
    return window.localStorage.getItem(DEMO_MODE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setDemoModeActive(active: boolean): void {
  try {
    if (active) {
      window.localStorage.setItem(DEMO_MODE_KEY, '1');
    } else {
      window.localStorage.removeItem(DEMO_MODE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function loadDemoStore(): DemoStore {
  try {
    const raw = window.localStorage.getItem(DEMO_DATA_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DemoStore>;
      if (parsed && Array.isArray(parsed.transactions)) {
        return {
          allocation:
            parsed.allocation && isValidAllocationRatios(parsed.allocation)
              ? parsed.allocation
              : { ...DEFAULT_ALLOCATION },
          transactions: parsed.transactions,
          assets: Array.isArray(parsed.assets)
            ? parsed.assets.map((asset) => ({
                ...asset,
                imbalHasil: Number(asset.imbalHasil) || 0,
                imbalHasilPct: Number(asset.imbalHasilPct) || 0,
                imbalHasilTipe: normalizeAssetReturnType(asset.imbalHasilTipe),
                imbalHasilPeriode: normalizeAssetReturnPeriod(asset.imbalHasilPeriode),
              }))
            : [],
          targets: Array.isArray(parsed.targets) ? parsed.targets : [],
          debts: Array.isArray(parsed.debts) ? parsed.debts : [],
          receivables: Array.isArray(parsed.receivables) ? parsed.receivables : [],
          walletTransfers: Array.isArray(parsed.walletTransfers)
            ? parsed.walletTransfers.map((tr) => ({
                ...tr,
                sheet: tr.sheet === 'kasUsaha' ? 'kasUsaha' : 'kasKeluarga',
              }))
            : [],
        };
      }
    }
  } catch {
    // fall through to seed
  }
  const seed = createSeedDemoStore();
  saveDemoStore(seed);
  return seed;
}

export function saveDemoStore(store: DemoStore): void {
  try {
    window.localStorage.setItem(DEMO_DATA_KEY, JSON.stringify(store));
  } catch {
    // ignore quota errors
  }
}

export function clearDemoStore(): void {
  try {
    window.localStorage.removeItem(DEMO_DATA_KEY);
    window.localStorage.removeItem(DEMO_MODE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function demoCreateTransactions(
  store: DemoStore,
  inputs: TransactionInput[],
): DemoStore {
  const now = Date.now();
  const created: TransactionRecord[] = inputs.map((input, idx) => {
    const clean = validateAndSanitizeTransaction(input);
    return {
      id: generateId('demo-tx'),
      ownerId: DEMO_UID,
      sheet: clean.sheet,
      tanggal: clean.tanggal,
      keterangan: clean.keterangan,
      category: clean.category,
      wallet: clean.wallet,
      masuk: clean.masuk,
      keluar: clean.keluar,
      createdAtMs: now + idx,
      updatedAtMs: now + idx,
    };
  });
  const next = { ...store, transactions: [...store.transactions, ...created] };
  saveDemoStore(next);
  return next;
}

export function demoUpdateTransaction(
  store: DemoStore,
  txId: string,
  input: TransactionInput,
): DemoStore {
  const clean = validateAndSanitizeTransaction(input);
  const now = Date.now();
  const next = {
    ...store,
    transactions: store.transactions.map((t) =>
      t.id === txId
        ? {
            ...t,
            sheet: clean.sheet,
            tanggal: clean.tanggal,
            keterangan: clean.keterangan,
            category: clean.category,
            wallet: clean.wallet,
            masuk: clean.masuk,
            keluar: clean.keluar,
            updatedAtMs: now,
          }
        : t,
    ),
  };
  saveDemoStore(next);
  return next;
}

export function demoDeleteTransaction(store: DemoStore, txId: string): DemoStore {
  const next = {
    ...store,
    transactions: store.transactions.filter((t) => t.id !== txId),
  };
  saveDemoStore(next);
  return next;
}

export function demoSaveAllocation(store: DemoStore, ratios: AllocationRatios): DemoStore {
  const normalized: AllocationRatios = {
    donatesPct: Math.round(Number(ratios.donatesPct) || 0),
    investsPct: Math.round(Number(ratios.investsPct) || 0),
    wantsPct: Math.round(Number(ratios.wantsPct) || 0),
    needsPct: Math.round(Number(ratios.needsPct) || 0),
  };
  if (!isValidAllocationRatios(normalized)) {
    throw new Error('Total persentase keempat kategori harus tepat 100% (bilangan bulat 0-100).');
  }
  const next = { ...store, allocation: normalized };
  saveDemoStore(next);
  return next;
}

export function demoCreateAsset(store: DemoStore, input: AssetInput): DemoStore {
  const clean = validateAndSanitizeAsset(input);
  const now = Date.now();
  const record: AssetRecord = {
    id: generateId('demo-asset'),
    ownerId: DEMO_UID,
    ...clean,
    createdAtMs: now,
    updatedAtMs: now,
  };
  const next = { ...store, assets: [...store.assets, record] };
  saveDemoStore(next);
  return next;
}

export function demoUpdateAsset(
  store: DemoStore,
  assetId: string,
  input: AssetInput,
): DemoStore {
  const clean = validateAndSanitizeAsset(input);
  const now = Date.now();
  const next = {
    ...store,
    assets: store.assets.map((a) =>
      a.id === assetId ? { ...a, ...clean, updatedAtMs: now } : a,
    ),
  };
  saveDemoStore(next);
  return next;
}

export function demoDeleteAsset(store: DemoStore, assetId: string): DemoStore {
  const next = { ...store, assets: store.assets.filter((a) => a.id !== assetId) };
  saveDemoStore(next);
  return next;
}

export function demoCreateTarget(store: DemoStore, input: TargetInput): DemoStore {
  const clean = validateAndSanitizeTarget(input);
  const now = Date.now();
  const record: TargetRecord = {
    id: generateId('demo-target'),
    ownerId: DEMO_UID,
    ...clean,
    createdAtMs: now,
    updatedAtMs: now,
  };
  const next = { ...store, targets: [...store.targets, record] };
  saveDemoStore(next);
  return next;
}

export function demoUpdateTarget(
  store: DemoStore,
  targetId: string,
  input: TargetInput,
): DemoStore {
  const clean = validateAndSanitizeTarget(input);
  const now = Date.now();
  const next = {
    ...store,
    targets: store.targets.map((t) =>
      t.id === targetId ? { ...t, ...clean, updatedAtMs: now } : t,
    ),
  };
  saveDemoStore(next);
  return next;
}

export function demoDeleteTarget(store: DemoStore, targetId: string): DemoStore {
  const next = { ...store, targets: store.targets.filter((t) => t.id !== targetId) };
  saveDemoStore(next);
  return next;
}

export function demoCreateDebt(store: DemoStore, input: DebtInput): DemoStore {
  const clean = validateAndSanitizeDebt(input);
  const now = Date.now();
  const record: DebtRecord = {
    id: generateId('demo-debt'),
    ownerId: DEMO_UID,
    ...clean,
    createdAtMs: now,
    updatedAtMs: now,
  };
  const next = { ...store, debts: [...store.debts, record] };
  saveDemoStore(next);
  return next;
}

export function demoUpdateDebt(
  store: DemoStore,
  debtId: string,
  input: DebtInput,
): DemoStore {
  const clean = validateAndSanitizeDebt(input);
  const now = Date.now();
  const next = {
    ...store,
    debts: store.debts.map((d) =>
      d.id === debtId ? { ...d, ...clean, updatedAtMs: now } : d,
    ),
  };
  saveDemoStore(next);
  return next;
}

export function demoToggleDebtStatus(
  store: DemoStore,
  debtId: string,
  status: SettlementStatus,
): DemoStore {
  const cleanStatus = normalizeSettlementStatus(status);
  const now = Date.now();
  const next = {
    ...store,
    debts: store.debts.map((d) =>
      d.id === debtId ? { ...d, status: cleanStatus, updatedAtMs: now } : d,
    ),
  };
  saveDemoStore(next);
  return next;
}

export function demoDeleteDebt(store: DemoStore, debtId: string): DemoStore {
  const next = { ...store, debts: store.debts.filter((d) => d.id !== debtId) };
  saveDemoStore(next);
  return next;
}

export function demoCreateReceivable(
  store: DemoStore,
  input: ReceivableInput,
): DemoStore {
  const clean = validateAndSanitizeReceivable(input);
  const now = Date.now();
  const record: ReceivableRecord = {
    id: generateId('demo-rec'),
    ownerId: DEMO_UID,
    ...clean,
    createdAtMs: now,
    updatedAtMs: now,
  };
  const next = { ...store, receivables: [...store.receivables, record] };
  saveDemoStore(next);
  return next;
}

export function demoUpdateReceivable(
  store: DemoStore,
  receivableId: string,
  input: ReceivableInput,
): DemoStore {
  const clean = validateAndSanitizeReceivable(input);
  const now = Date.now();
  const next = {
    ...store,
    receivables: store.receivables.map((r) =>
      r.id === receivableId ? { ...r, ...clean, updatedAtMs: now } : r,
    ),
  };
  saveDemoStore(next);
  return next;
}

export function demoToggleReceivableStatus(
  store: DemoStore,
  receivableId: string,
  status: SettlementStatus,
): DemoStore {
  const cleanStatus = normalizeSettlementStatus(status);
  const now = Date.now();
  const next = {
    ...store,
    receivables: store.receivables.map((r) =>
      r.id === receivableId ? { ...r, status: cleanStatus, updatedAtMs: now } : r,
    ),
  };
  saveDemoStore(next);
  return next;
}

export function demoDeleteReceivable(store: DemoStore, receivableId: string): DemoStore {
  const next = {
    ...store,
    receivables: store.receivables.filter((r) => r.id !== receivableId),
  };
  saveDemoStore(next);
  return next;
}

export function demoCreateWalletTransfer(
  store: DemoStore,
  input: WalletTransferInput,
): DemoStore {
  const clean = validateAndSanitizeWalletTransfer(input);
  const now = Date.now();
  const record: WalletTransferRecord = {
    id: generateId('demo-tr'),
    ownerId: DEMO_UID,
    ...clean,
    createdAtMs: now,
    updatedAtMs: now,
  };
  const next = { ...store, walletTransfers: [...store.walletTransfers, record] };
  saveDemoStore(next);
  return next;
}

export function demoDeleteWalletTransfer(
  store: DemoStore,
  transferId: string,
): DemoStore {
  const next = {
    ...store,
    walletTransfers: store.walletTransfers.filter((tr) => tr.id !== transferId),
  };
  saveDemoStore(next);
  return next;
}

export function demoImportBackup(
  store: DemoStore,
  backup: BackupPayloadV1,
  mode: 'merge' | 'replace',
): {
  nextStore: DemoStore;
  result: {
    imported: number;
    deleted: number;
    importedAssets: number;
    deletedAssets: number;
    importedTargets: number;
    deletedTargets: number;
    importedDebts: number;
    deletedDebts: number;
    importedReceivables: number;
    deletedReceivables: number;
    importedTransfers: number;
    deletedTransfers: number;
  };
} {
  const now = Date.now();
  const hasAssets = Array.isArray(backup.assets);
  const hasTargets = Array.isArray(backup.targets);
  const hasDebts = Array.isArray(backup.debts);
  const hasReceivables = Array.isArray(backup.receivables);
  const hasTransfers = Array.isArray(backup.walletTransfers);

  const incomingTx: TransactionRecord[] = backup.transactions.map((raw, idx) => {
    const clean = validateAndSanitizeTransaction(raw);
    return {
      id: generateId('demo-tx'),
      ownerId: DEMO_UID,
      ...clean,
      createdAtMs: now + idx,
      updatedAtMs: now + idx,
    };
  });

  const incomingAssets: AssetRecord[] =
    hasAssets && backup.assets
      ? backup.assets.map((raw, idx) => ({
          id: generateId('demo-asset'),
          ownerId: DEMO_UID,
          ...validateAndSanitizeAsset(raw),
          createdAtMs: now + idx,
          updatedAtMs: now + idx,
        }))
      : [];

  const incomingTargets: TargetRecord[] =
    hasTargets && backup.targets
      ? backup.targets.map((raw, idx) => ({
          id: generateId('demo-target'),
          ownerId: DEMO_UID,
          ...validateAndSanitizeTarget(raw),
          createdAtMs: now + idx,
          updatedAtMs: now + idx,
        }))
      : [];

  const incomingDebts: DebtRecord[] =
    hasDebts && backup.debts
      ? backup.debts.map((raw, idx) => ({
          id: generateId('demo-debt'),
          ownerId: DEMO_UID,
          ...validateAndSanitizeDebt(raw),
          createdAtMs: now + idx,
          updatedAtMs: now + idx,
        }))
      : [];

  const incomingReceivables: ReceivableRecord[] =
    hasReceivables && backup.receivables
      ? backup.receivables.map((raw, idx) => ({
          id: generateId('demo-rec'),
          ownerId: DEMO_UID,
          ...validateAndSanitizeReceivable(raw),
          createdAtMs: now + idx,
          updatedAtMs: now + idx,
        }))
      : [];

  const incomingTransfers: WalletTransferRecord[] =
    hasTransfers && backup.walletTransfers
      ? backup.walletTransfers.map((raw, idx) => ({
          id: generateId('demo-tr'),
          ownerId: DEMO_UID,
          ...validateAndSanitizeWalletTransfer(raw),
          createdAtMs: now + idx,
          updatedAtMs: now + idx,
        }))
      : [];

  const nextStore: DemoStore = {
    allocation: isValidAllocationRatios(backup.allocation)
      ? backup.allocation
      : store.allocation,
    transactions:
      mode === 'replace' ? incomingTx : [...store.transactions, ...incomingTx],
    assets:
      mode === 'replace' && hasAssets
        ? incomingAssets
        : [...store.assets, ...incomingAssets],
    targets:
      mode === 'replace' && hasTargets
        ? incomingTargets
        : [...store.targets, ...incomingTargets],
    debts:
      mode === 'replace' && hasDebts
        ? incomingDebts
        : [...store.debts, ...incomingDebts],
    receivables:
      mode === 'replace' && hasReceivables
        ? incomingReceivables
        : [...store.receivables, ...incomingReceivables],
    walletTransfers:
      mode === 'replace' && hasTransfers
        ? incomingTransfers
        : [...store.walletTransfers, ...incomingTransfers],
  };

  saveDemoStore(nextStore);

  return {
    nextStore,
    result: {
      imported: incomingTx.length,
      deleted: mode === 'replace' ? store.transactions.length : 0,
      importedAssets: incomingAssets.length,
      deletedAssets: mode === 'replace' && hasAssets ? store.assets.length : 0,
      importedTargets: incomingTargets.length,
      deletedTargets: mode === 'replace' && hasTargets ? store.targets.length : 0,
      importedDebts: incomingDebts.length,
      deletedDebts: mode === 'replace' && hasDebts ? store.debts.length : 0,
      importedReceivables: incomingReceivables.length,
      deletedReceivables:
        mode === 'replace' && hasReceivables ? store.receivables.length : 0,
      importedTransfers: incomingTransfers.length,
      deletedTransfers:
        mode === 'replace' && hasTransfers ? store.walletTransfers.length : 0,
    },
  };
}
