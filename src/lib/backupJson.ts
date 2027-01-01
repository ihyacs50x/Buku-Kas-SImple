import {
  AllocationCategoryKey,
  AllocationRatios,
  AssetInput,
  AssetRecord,
  BackupPayloadV1,
  DebtInput,
  DebtRecord,
  DEFAULT_ALLOCATION,
  MAX_AMOUNT,
  MAX_ASSET_LOCATION_LEN,
  MAX_ASSET_TYPE_LEN,
  MAX_DEBT_NAME_LEN,
  MAX_DESCRIPTION_LEN,
  MAX_RECEIVABLE_NAME_LEN,
  MAX_RECEIVABLE_PLAN_LEN,
  MAX_RECEIVABLE_PURPOSE_LEN,
  MAX_RETURN_PCT,
  MAX_TARGET_NAME_LEN,
  MAX_TRANSFER_NOTE_LEN,
  ReceivableInput,
  ReceivableRecord,
  SettlementStatus,
  SheetKey,
  TargetInput,
  TargetRecord,
  TransactionRecord,
  WalletKey,
  WalletTransferInput,
  WalletTransferRecord,
} from '../types/cashbook';
import {
  applyCategoryPrefix,
  getTodayLocalISO,
  isAllocationCategory,
  isValidAllocationRatios,
  isValidCalendarDate,
  isWalletKey,
  normalizeAssetReturnPeriod,
  normalizeAssetReturnType,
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
  hasDebtsSection: boolean;
  debtValidCount: number;
  debtSkippedCount: number;
  hasReceivablesSection: boolean;
  receivableValidCount: number;
  receivableSkippedCount: number;
  hasTransfersSection: boolean;
  transferValidCount: number;
  transferSkippedCount: number;
  skippedReasons: string[];
}

function parseSettlementStatus(val: unknown): SettlementStatus | null {
  if (val === 'belum_lunas' || val === 'lunas') return val;
  return null;
}

export function buildBackupPayload(
  transactions: TransactionRecord[],
  allocation: AllocationRatios,
  assets: AssetRecord[] = [],
  targets: TargetRecord[] = [],
  debts: DebtRecord[] = [],
  receivables: ReceivableRecord[] = [],
  walletTransfers: WalletTransferRecord[] = [],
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
      wallet: isWalletKey(tx.wallet) ? tx.wallet : 'bank',
      masuk: tx.masuk,
      keluar: tx.keluar,
    })),
    assets: assets.map((asset) => ({
      jenisAset: asset.jenisAset,
      lokasiProduk: asset.lokasiProduk,
      nilaiPokok: asset.nilaiPokok,
      imbalHasil: Math.max(0, Math.round(Number(asset.imbalHasil) || 0)),
      imbalHasilPct: Math.max(
        0,
        Math.min(MAX_RETURN_PCT, Math.round((Number(asset.imbalHasilPct) || 0) * 100) / 100),
      ),
      imbalHasilTipe: normalizeAssetReturnType(asset.imbalHasilTipe),
      imbalHasilPeriode: normalizeAssetReturnPeriod(asset.imbalHasilPeriode),
      tanggalBeli: asset.tanggalBeli,
      tanggalJatuhTempo: asset.tanggalJatuhTempo || null,
    })),
    targets: targets.map((target) => ({
      namaTarget: target.namaTarget,
      kebutuhanDana: target.kebutuhanDana,
      pencapaianSaatIni: target.pencapaianSaatIni,
      targetWaktu: target.targetWaktu || null,
    })),
    debts: debts.map((debt) => ({
      namaUtang: debt.namaUtang,
      angsuranPerBulan: debt.angsuranPerBulan,
      tanggalJatuhTempo: debt.tanggalJatuhTempo,
      status: debt.status,
    })),
    receivables: receivables.map((rec) => ({
      tanggalPinjam: rec.tanggalPinjam,
      namaPeminjam: rec.namaPeminjam,
      keperluan: rec.keperluan,
      jumlah: rec.jumlah,
      rencanaBayar: rec.rencanaBayar || '',
      status: rec.status,
    })),
    walletTransfers: walletTransfers.map((tr) => ({
      sheet: tr.sheet === 'kasUsaha' ? 'kasUsaha' : 'kasKeluarga',
      tanggal: tr.tanggal,
      fromWallet: tr.fromWallet,
      toWallet: tr.toWallet,
      amount: tr.amount,
      keterangan: tr.keterangan || '',
    })),
  };
}

export function downloadBackupFile(
  transactions: TransactionRecord[],
  allocation: AllocationRatios,
  assets: AssetRecord[] = [],
  targets: TargetRecord[] = [],
  debts: DebtRecord[] = [],
  receivables: ReceivableRecord[] = [],
  walletTransfers: WalletTransferRecord[] = [],
): string {
  const payload = buildBackupPayload(
    transactions,
    allocation,
    assets,
    targets,
    debts,
    receivables,
    walletTransfers,
  );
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
    hasDebtsSection: false,
    debtValidCount: 0,
    debtSkippedCount: 0,
    hasReceivablesSection: false,
    receivableValidCount: 0,
    receivableSkippedCount: 0,
    hasTransfersSection: false,
    transferValidCount: 0,
    transferSkippedCount: 0,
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
      wallet = row.wallet === 'cash' ? 'cash' : 'bank';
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
      const rawImbal = row.imbalHasil === undefined || row.imbalHasil === null ? 0 : Number(row.imbalHasil);
      const imbalHasil = Number.isFinite(rawImbal) ? Math.round(rawImbal) : 0;
      if (!Number.isFinite(imbalHasil) || imbalHasil < 0 || imbalHasil > MAX_AMOUNT) {
        assetSkippedCount += 1;
        skippedReasons.push(`${rowLabel}: nilai imbal hasil tidak valid.`);
        continue;
      }
      const rawPct = row.imbalHasilPct === undefined || row.imbalHasilPct === null ? 0 : Number(row.imbalHasilPct);
      const imbalHasilPct = Number.isFinite(rawPct) ? Math.round(rawPct * 100) / 100 : 0;
      if (!Number.isFinite(imbalHasilPct) || imbalHasilPct < 0 || imbalHasilPct > MAX_RETURN_PCT) {
        assetSkippedCount += 1;
        skippedReasons.push(`${rowLabel}: persentase imbal hasil tidak valid.`);
        continue;
      }
      const imbalHasilTipe = normalizeAssetReturnType(row.imbalHasilTipe);
      const imbalHasilPeriode = normalizeAssetReturnPeriod(row.imbalHasilPeriode);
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
        imbalHasil,
        imbalHasilPct,
        imbalHasilTipe,
        imbalHasilPeriode,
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

  // Optional debts section (backward compatible with older backups)
  const hasDebtsSection = Array.isArray(obj.debts);
  const validDebts: DebtInput[] = [];
  let debtSkippedCount = 0;

  if (hasDebtsSection) {
    const rawDebts = obj.debts as unknown[];
    for (let i = 0; i < rawDebts.length; i += 1) {
      const item = rawDebts[i];
      const rowLabel = `Utang ${i + 1}`;
      if (!item || typeof item !== 'object') {
        debtSkippedCount += 1;
        skippedReasons.push(`${rowLabel}: format data utang tidak sesuai.`);
        continue;
      }
      const row = item as Record<string, unknown>;
      const namaUtang = String(row.namaUtang || '').trim().slice(0, MAX_DEBT_NAME_LEN);
      if (!namaUtang) {
        debtSkippedCount += 1;
        skippedReasons.push(`${rowLabel}: nama utang / pemberi pinjaman kosong.`);
        continue;
      }
      const angsuranPerBulan = Math.round(Number(row.angsuranPerBulan) || 0);
      if (
        !Number.isFinite(angsuranPerBulan) ||
        angsuranPerBulan < 0 ||
        angsuranPerBulan > MAX_AMOUNT
      ) {
        debtSkippedCount += 1;
        skippedReasons.push(`${rowLabel}: nominal angsuran tidak valid.`);
        continue;
      }
      const tanggalJatuhTempo = String(row.tanggalJatuhTempo || '').trim();
      if (!isValidCalendarDate(tanggalJatuhTempo)) {
        debtSkippedCount += 1;
        skippedReasons.push(`${rowLabel}: tanggal jatuh tempo tidak valid.`);
        continue;
      }
      const status = parseSettlementStatus(row.status);
      if (!status) {
        debtSkippedCount += 1;
        skippedReasons.push(`${rowLabel}: status utang tidak dikenal.`);
        continue;
      }

      validDebts.push({
        namaUtang,
        angsuranPerBulan,
        tanggalJatuhTempo,
        status,
      });
    }
  }

  // Optional receivables section (backward compatible with older backups)
  const hasReceivablesSection = Array.isArray(obj.receivables);
  const validReceivables: ReceivableInput[] = [];
  let receivableSkippedCount = 0;

  if (hasReceivablesSection) {
    const rawReceivables = obj.receivables as unknown[];
    for (let i = 0; i < rawReceivables.length; i += 1) {
      const item = rawReceivables[i];
      const rowLabel = `Piutang ${i + 1}`;
      if (!item || typeof item !== 'object') {
        receivableSkippedCount += 1;
        skippedReasons.push(`${rowLabel}: format data piutang tidak sesuai.`);
        continue;
      }
      const row = item as Record<string, unknown>;
      const tanggalPinjam = String(row.tanggalPinjam || '').trim();
      if (!isValidCalendarDate(tanggalPinjam)) {
        receivableSkippedCount += 1;
        skippedReasons.push(`${rowLabel}: tanggal pinjam tidak valid.`);
        continue;
      }
      const namaPeminjam = String(row.namaPeminjam || '')
        .trim()
        .slice(0, MAX_RECEIVABLE_NAME_LEN);
      if (!namaPeminjam) {
        receivableSkippedCount += 1;
        skippedReasons.push(`${rowLabel}: nama peminjam kosong.`);
        continue;
      }
      const keperluan = String(row.keperluan || '')
        .trim()
        .slice(0, MAX_RECEIVABLE_PURPOSE_LEN);
      if (!keperluan) {
        receivableSkippedCount += 1;
        skippedReasons.push(`${rowLabel}: keperluan kosong.`);
        continue;
      }
      const jumlah = Math.round(Number(row.jumlah) || 0);
      if (!Number.isFinite(jumlah) || jumlah < 0 || jumlah > MAX_AMOUNT) {
        receivableSkippedCount += 1;
        skippedReasons.push(`${rowLabel}: jumlah piutang tidak valid.`);
        continue;
      }
      const rencanaBayar = String(row.rencanaBayar || '')
        .trim()
        .slice(0, MAX_RECEIVABLE_PLAN_LEN);
      const status = parseSettlementStatus(row.status);
      if (!status) {
        receivableSkippedCount += 1;
        skippedReasons.push(`${rowLabel}: status piutang tidak dikenal.`);
        continue;
      }

      validReceivables.push({
        tanggalPinjam,
        namaPeminjam,
        keperluan,
        jumlah,
        rencanaBayar,
        status,
      });
    }
  }

  // Optional walletTransfers section (backward compatible with older backups)
  const hasTransfersSection = Array.isArray(obj.walletTransfers);
  const validTransfers: WalletTransferInput[] = [];
  let transferSkippedCount = 0;

  if (hasTransfersSection) {
    const rawTransfers = obj.walletTransfers as unknown[];
    for (let i = 0; i < rawTransfers.length; i += 1) {
      const item = rawTransfers[i];
      const rowLabel = `Pindah Saldo ${i + 1}`;
      if (!item || typeof item !== 'object') {
        transferSkippedCount += 1;
        skippedReasons.push(`${rowLabel}: format data tidak sesuai.`);
        continue;
      }
      const row = item as Record<string, unknown>;
      const tanggal = String(row.tanggal || '').trim();
      if (!isValidCalendarDate(tanggal)) {
        transferSkippedCount += 1;
        skippedReasons.push(`${rowLabel}: tanggal tidak valid.`);
        continue;
      }
      const fromWallet = row.fromWallet;
      const toWallet = row.toWallet;
      if (
        (fromWallet !== 'bank' && fromWallet !== 'cash') ||
        (toWallet !== 'bank' && toWallet !== 'cash') ||
        fromWallet === toWallet
      ) {
        transferSkippedCount += 1;
        skippedReasons.push(`${rowLabel}: arah pemindahan saldo tidak valid.`);
        continue;
      }
      const amount = Math.round(Number(row.amount) || 0);
      if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_AMOUNT) {
        transferSkippedCount += 1;
        skippedReasons.push(`${rowLabel}: nominal tidak valid.`);
        continue;
      }
      const keterangan = String(row.keterangan || '')
        .trim()
        .slice(0, MAX_TRANSFER_NOTE_LEN);

      const sheet: SheetKey = row.sheet === 'kasUsaha' ? 'kasUsaha' : 'kasKeluarga';

      validTransfers.push({
        sheet,
        tanggal,
        fromWallet,
        toWallet,
        amount,
        keterangan,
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
    ...(hasDebtsSection ? { debts: validDebts } : {}),
    ...(hasReceivablesSection ? { receivables: validReceivables } : {}),
    ...(hasTransfersSection ? { walletTransfers: validTransfers } : {}),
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
    hasDebtsSection,
    debtValidCount: validDebts.length,
    debtSkippedCount,
    hasReceivablesSection,
    receivableValidCount: validReceivables.length,
    receivableSkippedCount,
    hasTransfersSection,
    transferValidCount: validTransfers.length,
    transferSkippedCount,
    skippedReasons: skippedReasons.slice(0, 8),
  };
}
