import {
  AllocationCategoryKey,
  AllocationRatios,
  AssetInput,
  AssetRecord,
  BackupPayloadV1,
  DEFAULT_ALLOCATION,
  MAX_AMOUNT,
  MAX_ASSET_LOCATION_LEN,
  MAX_ASSET_TYPE_LEN,
  MAX_DESCRIPTION_LEN,
  MAX_TARGET_NAME_LEN,
  SheetKey,
  TargetInput,
  TargetRecord,
  TransactionRecord,
  WalletKey,
} from '../types/cashbook';
import {
  applyCategoryPrefix,
  getTodayLocalISO,
  isAllocationCategory,
  isValidAllocationRatios,
  isValidCalendarDate,
  isWalletKey,
  parseCategoryFromText,
} from './format';

export interface ParsedBackupPreview {
  valid: boolean;
  error: string;
  payload: BackupPayloadV1 | null;
  totalRowsInFile: number;
  validCount: number;
  skippedCount: number;
  kasKeluargaCount: number;
  kasUsahaCount: number;
  hasAssetsSection: boolean;
  assetValidCount: number;
  assetSkippedCount: number;
  hasTargetsSection: boolean;
  targetValidCount: number;
  targetSkippedCount: number;
  skippedReasons: string[];
}

export function buildBackupPayload(
  transactions: TransactionRecord[],
  allocation: AllocationRatios,
  assets: AssetRecord[] = [],
  targets: TargetRecord[] = [],
): BackupPayloadV1 {
  return {
    app: 'buku-kas-usaha-keluarga',
    version: 1,
    exportedAt: new Date().toISOString(),
    allocation: {
      donatesPct: allocation.donatesPct,
      investsPct: allocation.investsPct,
      wantsPct: allocation.wantsPct,
      needsPct: allocation.needsPct,
    },
    transactions: transactions.map((tx) => ({
      sheet: tx.sheet,
      tanggal: tx.tanggal,
      keterangan: tx.keterangan,
      category: tx.sheet === 'kasUsaha' ? null : tx.category,
      wallet:
        tx.sheet === 'kasUsaha' ? null : isWalletKey(tx.wallet) ? tx.wallet : 'bank',
      masuk: tx.masuk,
      keluar: tx.keluar,
    })),
    assets: assets.map((asset) => ({
      jenisAset: asset.jenisAset,
      lokasiProduk: asset.lokasiProduk,
      nilaiPokok: asset.nilaiPokok,
      tanggalBeli: asset.tanggalBeli,
      tanggalJatuhTempo: asset.tanggalJatuhTempo || null,
    })),
    targets: targets.map((target) => ({
      namaTarget: target.namaTarget,
      kebutuhanDana: target.kebutuhanDana,
      pencapaianSaatIni: target.pencapaianSaatIni,
      targetWaktu: target.targetWaktu || null,
    })),
  };
}

export function downloadBackupFile(
  transactions: TransactionRecord[],
  allocation: AllocationRatios,
  assets: AssetRecord[] = [],
  targets: TargetRecord[] = [],
): string {
  const payload = buildBackupPayload(transactions, allocation, assets, targets);
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const fileName = `backup-buku-kas-${getTodayLocalISO()}.json`;

  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  return fileName;
}

export function parseBackupJson(rawText: string): ParsedBackupPreview {
  const emptyFail = (error: string): ParsedBackupPreview => ({
    valid: false,
    error,
    payload: null,
    totalRowsInFile: 0,
    validCount: 0,
    skippedCount: 0,
    kasKeluargaCount: 0,
    kasUsahaCount: 0,
    hasAssetsSection: false,
    assetValidCount: 0,
    assetSkippedCount: 0,
    hasTargetsSection: false,
    targetValidCount: 0,
    targetSkippedCount: 0,
    skippedReasons: [],
  });

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return emptyFail('File cadangan tidak valid atau rusak. Pastikan file berasal dari aplikasi ini.');
  }

  if (!parsed || typeof parsed !== 'object') {
    return emptyFail('Format isi file cadangan tidak dikenali.');
  }

  const obj = parsed as Record<string, unknown>;
  const rawTxList = obj.transactions;
  if (!Array.isArray(rawTxList)) {
    return emptyFail('File cadangan tidak memiliki daftar transaksi yang valid.');
  }

  let allocation: AllocationRatios = { ...DEFAULT_ALLOCATION };
  if (obj.allocation && typeof obj.allocation === 'object') {
    const allocObj = obj.allocation as Record<string, unknown>;
    const candidate: AllocationRatios = {
      donatesPct: Math.round(Number(allocObj.donatesPct)),
      investsPct: Math.round(Number(allocObj.investsPct)),
      wantsPct: Math.round(Number(allocObj.wantsPct)),
      needsPct: Math.round(Number(allocObj.needsPct)),
    };
    if (isValidAllocationRatios(candidate)) {
      allocation = candidate;
    }
  }

  const validTransactions: BackupPayloadV1['transactions'] = [];
  const skippedReasons: string[] = [];
  let kasKeluargaCount = 0;
  let kasUsahaCount = 0;

  for (let i = 0; i < rawTxList.length; i += 1) {
    const item = rawTxList[i];
    const rowLabel = `Baris ${i + 1}`;
    if (!item || typeof item !== 'object') {
      skippedReasons.push(`${rowLabel}: format data tidak sesuai.`);
      continue;
    }
    const row = item as Record<string, unknown>;
    const sheetVal = row.sheet;
    if (sheetVal !== 'kasKeluarga' && sheetVal !== 'kasUsaha') {
      skippedReasons.push(`${rowLabel}: jenis buku kas tidak dikenal.`);
      continue;
    }
    const sheet: SheetKey = sheetVal;
    const tanggal = String(row.tanggal || '').trim();
    if (!isValidCalendarDate(tanggal)) {
      skippedReasons.push(`${rowLabel}: tanggal tidak valid (${tanggal || 'kosong'}).`);
      continue;
    }

    const masukNum = Math.round(Number(row.masuk) || 0);
    const keluarNum = Math.round(Number(row.keluar) || 0);
    if (
      !Number.isFinite(masukNum) ||
      !Number.isFinite(keluarNum) ||
      masukNum < 0 ||
      keluarNum < 0 ||
      masukNum > MAX_AMOUNT ||
      keluarNum > MAX_AMOUNT ||
      (masukNum === 0 && keluarNum === 0)
    ) {
      skippedReasons.push(`${rowLabel}: nominal tidak valid.`);
      continue;
    }

    let keterangan = String(row.keterangan || '').trim().slice(0, MAX_DESCRIPTION_LEN);
    if (!keterangan) {
      skippedReasons.push(`${rowLabel}: keterangan kosong.`);
      continue;
    }

    let category: AllocationCategoryKey | null = null;
    let wallet: WalletKey | null = null;
    if (sheet === 'kasKeluarga') {
      wallet = row.wallet === 'cash' ? 'cash' : 'bank';
      const explicitCat = isAllocationCategory(row.category) ? row.category : null;
      const textCat = parseCategoryFromText(keterangan);
      category = explicitCat || textCat || null;
      if (keluarNum > 0 && !category) {
        skippedReasons.push(
          `${rowLabel}: pengeluaran Kas Keluarga tidak memiliki kategori (Donates/Invests/Wants/Needs).`,
        );
        continue;
      }
      if (category) {
        keterangan = applyCategoryPrefix(keterangan, category).slice(0, MAX_DESCRIPTION_LEN);
      }
      kasKeluargaCount += 1;
    } else {
      kasUsahaCount += 1;
    }

    validTransactions.push({
      sheet,
      tanggal,
      keterangan,
      category,
      wallet,
      masuk: masukNum,
      keluar: keluarNum,
    });
  }

  // Optional assets section (backward compatible with older backups)
  const hasAssetsSection = Array.isArray(obj.assets);
  const validAssets: AssetInput[] = [];
  let assetSkippedCount = 0;

  if (hasAssetsSection) {
    const rawAssets = obj.assets as unknown[];
    for (let i = 0; i < rawAssets.length; i += 1) {
      const item = rawAssets[i];
      const rowLabel = `Aset ${i + 1}`;
      if (!item || typeof item !== 'object') {
        assetSkippedCount += 1;
        skippedReasons.push(`${rowLabel}: format data aset tidak sesuai.`);
        continue;
      }
      const row = item as Record<string, unknown>;
      const jenisAset = String(row.jenisAset || '').trim().slice(0, MAX_ASSET_TYPE_LEN);
      if (!jenisAset) {
        assetSkippedCount += 1;
        skippedReasons.push(`${rowLabel}: jenis aset kosong.`);
        continue;
      }
      const lokasiProduk = String(row.lokasiProduk || '').trim().slice(0, MAX_ASSET_LOCATION_LEN);
      if (!lokasiProduk) {
        assetSkippedCount += 1;
        skippedReasons.push(`${rowLabel}: lokasi / produk kosong.`);
        continue;
      }
      const nilaiPokok = Math.round(Number(row.nilaiPokok) || 0);
      if (!Number.isFinite(nilaiPokok) || nilaiPokok < 0 || nilaiPokok > MAX_AMOUNT) {
        assetSkippedCount += 1;
        skippedReasons.push(`${rowLabel}: nilai pokok tidak valid.`);
        continue;
      }
      const tanggalBeli = String(row.tanggalBeli || '').trim();
      if (!isValidCalendarDate(tanggalBeli)) {
        assetSkippedCount += 1;
        skippedReasons.push(`${rowLabel}: tanggal beli tidak valid.`);
        continue;
      }
      const rawDue = row.tanggalJatuhTempo ? String(row.tanggalJatuhTempo).trim() : '';
      let tanggalJatuhTempo: string | null = null;
      if (rawDue) {
        if (!isValidCalendarDate(rawDue)) {
          assetSkippedCount += 1;
          skippedReasons.push(`${rowLabel}: tanggal jatuh tempo tidak valid.`);
          continue;
        }
        tanggalJatuhTempo = rawDue;
      }

      validAssets.push({
        jenisAset,
        lokasiProduk,
        nilaiPokok,
        tanggalBeli,
        tanggalJatuhTempo,
      });
    }
  }

  // Optional targets section (backward compatible with older backups)
  const hasTargetsSection = Array.isArray(obj.targets);
  const validTargets: TargetInput[] = [];
  let targetSkippedCount = 0;

  if (hasTargetsSection) {
    const rawTargets = obj.targets as unknown[];
    for (let i = 0; i < rawTargets.length; i += 1) {
      const item = rawTargets[i];
      const rowLabel = `Target ${i + 1}`;
      if (!item || typeof item !== 'object') {
        targetSkippedCount += 1;
        skippedReasons.push(`${rowLabel}: format data target tidak sesuai.`);
        continue;
      }
      const row = item as Record<string, unknown>;
      const namaTarget = String(row.namaTarget || '').trim().slice(0, MAX_TARGET_NAME_LEN);
      if (!namaTarget) {
        targetSkippedCount += 1;
        skippedReasons.push(`${rowLabel}: nama target kosong.`);
        continue;
      }
      const kebutuhanDana = Math.round(Number(row.kebutuhanDana) || 0);
      const pencapaianSaatIni = Math.round(Number(row.pencapaianSaatIni) || 0);
      if (
        !Number.isFinite(kebutuhanDana) ||
        !Number.isFinite(pencapaianSaatIni) ||
        kebutuhanDana < 0 ||
        pencapaianSaatIni < 0 ||
        kebutuhanDana > MAX_AMOUNT ||
        pencapaianSaatIni > MAX_AMOUNT
      ) {
        targetSkippedCount += 1;
        skippedReasons.push(`${rowLabel}: nominal target tidak valid.`);
        continue;
      }
      const rawDate = row.targetWaktu ? String(row.targetWaktu).trim() : '';
      let targetWaktu: string | null = null;
      if (rawDate) {
        if (!isValidCalendarDate(rawDate)) {
          targetSkippedCount += 1;
          skippedReasons.push(`${rowLabel}: target waktu tidak valid.`);
          continue;
        }
        targetWaktu = rawDate;
      }

      validTargets.push({
        namaTarget,
        kebutuhanDana,
        pencapaianSaatIni,
        targetWaktu,
      });
    }
  }

  const payload: BackupPayloadV1 = {
    app: 'buku-kas-usaha-keluarga',
    version: 1,
    exportedAt:
      typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
    allocation,
    transactions: validTransactions,
    ...(hasAssetsSection ? { assets: validAssets } : {}),
    ...(hasTargetsSection ? { targets: validTargets } : {}),
  };

  return {
    valid: true,
    error: '',
    payload,
    totalRowsInFile: rawTxList.length,
    validCount: validTransactions.length,
    skippedCount: rawTxList.length - validTransactions.length,
    kasKeluargaCount,
    kasUsahaCount,
    hasAssetsSection,
    assetValidCount: validAssets.length,
    assetSkippedCount,
    hasTargetsSection,
    targetValidCount: validTargets.length,
    targetSkippedCount,
    skippedReasons: skippedReasons.slice(0, 8),
  };
}
