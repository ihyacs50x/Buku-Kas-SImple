import {
  AllocationCategoryKey,
  AllocationRatios,
  BackupPayloadV1,
  DEFAULT_ALLOCATION,
  MAX_AMOUNT,
  MAX_DESCRIPTION_LEN,
  SheetKey,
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
  skippedReasons: string[];
}

export function buildBackupPayload(
  transactions: TransactionRecord[],
  allocation: AllocationRatios,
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
  };
}

export function downloadBackupFile(
  transactions: TransactionRecord[],
  allocation: AllocationRatios,
): string {
  const payload = buildBackupPayload(transactions, allocation);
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

  return {
    valid: true,
    error: '',
    payload: {
      app: 'buku-kas-usaha-keluarga',
      version: 1,
      exportedAt:
        typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
      allocation,
      transactions: validTransactions,
    },
    totalRowsInFile: rawTxList.length,
    validCount: validTransactions.length,
    skippedCount: rawTxList.length - validTransactions.length,
    kasKeluargaCount,
    kasUsahaCount,
    skippedReasons: skippedReasons.slice(0, 8),
  };
}
