import { User } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  AllocationCategoryKey,
  AllocationRatios,
  AssetInput,
  BackupPayloadV1,
  DebtInput,
  MAX_AMOUNT,
  MAX_ASSET_LOCATION_LEN,
  MAX_ASSET_TYPE_LEN,
  MAX_DEBT_NAME_LEN,
  MAX_DESCRIPTION_LEN,
  MAX_DISPLAY_NAME_LEN,
  MAX_PHOTO_URL_LEN,
  MAX_RECEIVABLE_NAME_LEN,
  MAX_RECEIVABLE_PLAN_LEN,
  MAX_RECEIVABLE_PURPOSE_LEN,
  MAX_RETURN_PCT,
  MAX_TARGET_NAME_LEN,
  MAX_TRANSFER_NOTE_LEN,
  ReceivableInput,
  SettlementStatus,
  TargetInput,
  TransactionInput,
  WalletKey,
  WalletTransferInput,
} from '../types/cashbook';
import {
  applyCategoryPrefix,
  isAllocationCategory,
  isValidAllocationRatios,
  isValidCalendarDate,
  isWalletKey,
  normalizeAssetReturnPeriod,
  normalizeAssetReturnType,
  parseCategoryFromText,
} from './format';
import { db, handleFirestoreError, OperationType } from './firebase';

function sanitizeString(value: string, maxLen: number): string {
  return String(value || '').trim().slice(0, maxLen);
}

function sanitizeAmount(value: number): number {
  const n = Math.round(Number(value) || 0);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(n, MAX_AMOUNT);
}

export function validateAndSanitizeTransaction(input: TransactionInput): {
  sheet: 'kasKeluarga' | 'kasUsaha';
  tanggal: string;
  keterangan: string;
  category: AllocationCategoryKey | null;
  wallet: WalletKey | null;
  masuk: number;
  keluar: number;
} {
  const sheet = input.sheet === 'kasUsaha' ? 'kasUsaha' : 'kasKeluarga';
  const tanggal = String(input.tanggal || '').trim();
  if (!isValidCalendarDate(tanggal)) {
    throw new Error('Format tanggal tidak valid. Gunakan format YYYY-MM-DD.');
  }

  const masuk = sanitizeAmount(input.masuk);
  const keluar = sanitizeAmount(input.keluar);
  if (masuk === 0 && keluar === 0) {
    throw new Error('Isi minimal salah satu nominal (uang masuk atau uang keluar).');
  }

  let category: AllocationCategoryKey | null = null;
  let wallet: WalletKey | null = null;
  let rawKet = sanitizeString(input.keterangan, MAX_DESCRIPTION_LEN);

  wallet = isWalletKey(input.wallet) ? input.wallet : 'bank';

  if (sheet === 'kasKeluarga') {
    const explicitCat =
      input.category && isAllocationCategory(input.category) ? input.category : null;
    const textCat = parseCategoryFromText(rawKet);
    category = explicitCat || textCat || null;

    if (keluar > 0 && !category) {
      throw new Error(
        'Pilih jenis pengeluaran (Donates, Invests, Wants, atau Needs) untuk Uang Keluarga Keluar.',
      );
    }

    if (category) {
      rawKet = sanitizeString(applyCategoryPrefix(rawKet, category), MAX_DESCRIPTION_LEN);
    }
  } else {
    category = null;
  }

  if (!rawKet) {
    throw new Error('Keterangan wajib diisi.');
  }

  return {
    sheet,
    tanggal,
    keterangan: rawKet,
    category,
    wallet,
    masuk,
    keluar,
  };
}

export async function ensureUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const displayName = sanitizeString(user.displayName || '', MAX_DISPLAY_NAME_LEN);
  const photoURL = sanitizeString(user.photoURL || '', MAX_PHOTO_URL_LEN);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName,
        photoURL,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return;
    }

    const existing = snap.data();
    if (existing.displayName !== displayName || existing.photoURL !== photoURL) {
      await updateDoc(ref, {
        displayName,
        photoURL,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveAllocationSettings(
  uid: string,
  ratios: AllocationRatios,
): Promise<void> {
  const normalized: AllocationRatios = {
    donatesPct: Math.round(Number(ratios.donatesPct) || 0),
    investsPct: Math.round(Number(ratios.investsPct) || 0),
    wantsPct: Math.round(Number(ratios.wantsPct) || 0),
    needsPct: Math.round(Number(ratios.needsPct) || 0),
  };

  if (!isValidAllocationRatios(normalized)) {
    throw new Error('Total persentase keempat kategori harus tepat 100% (bilangan bulat 0-100).');
  }

  const path = `users/${uid}/settings/allocation`;
  const ref = doc(db, 'users', uid, 'settings', 'allocation');

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        donatesPct: normalized.donatesPct,
        investsPct: normalized.investsPct,
        wantsPct: normalized.wantsPct,
        needsPct: normalized.needsPct,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        donatesPct: normalized.donatesPct,
        investsPct: normalized.investsPct,
        wantsPct: normalized.wantsPct,
        needsPct: normalized.needsPct,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createTransaction(
  uid: string,
  input: TransactionInput,
): Promise<string> {
  const clean = validateAndSanitizeTransaction(input);
  const path = `users/${uid}/transactions`;

  try {
    const docRef = await addDoc(collection(db, 'users', uid, 'transactions'), {
      ownerId: uid,
      sheet: clean.sheet,
      tanggal: clean.tanggal,
      keterangan: clean.keterangan,
      category: clean.category,
      wallet: clean.wallet,
      masuk: clean.masuk,
      keluar: clean.keluar,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createTransactionsBatch(
  uid: string,
  inputs: TransactionInput[],
): Promise<string[]> {
  if (inputs.length === 0) return [];
  if (inputs.length === 1) {
    const id = await createTransaction(uid, inputs[0]);
    return [id];
  }

  const path = `users/${uid}/transactions`;
  const txCol = collection(db, 'users', uid, 'transactions');

  try {
    const batch = writeBatch(db);
    const ids: string[] = [];

    for (const input of inputs) {
      const clean = validateAndSanitizeTransaction(input);
      const newRef = doc(txCol);
      ids.push(newRef.id);
      batch.set(newRef, {
        ownerId: uid,
        sheet: clean.sheet,
        tanggal: clean.tanggal,
        keterangan: clean.keterangan,
        category: clean.category,
        wallet: clean.wallet,
        masuk: clean.masuk,
        keluar: clean.keluar,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return ids;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTransaction(
  uid: string,
  txId: string,
  input: TransactionInput,
): Promise<void> {
  const clean = validateAndSanitizeTransaction(input);
  const path = `users/${uid}/transactions/${txId}`;

  try {
    await updateDoc(doc(db, 'users', uid, 'transactions', txId), {
      sheet: clean.sheet,
      tanggal: clean.tanggal,
      keterangan: clean.keterangan,
      category: clean.category,
      wallet: clean.wallet,
      masuk: clean.masuk,
      keluar: clean.keluar,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTransaction(uid: string, txId: string): Promise<void> {
  const path = `users/${uid}/transactions/${txId}`;

  try {
    await deleteDoc(doc(db, 'users', uid, 'transactions', txId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function sanitizeReturnPctValue(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.min(Math.round(num * 100) / 100, MAX_RETURN_PCT);
}

export function validateAndSanitizeAsset(input: AssetInput): Required<AssetInput> {
  const jenisAset = sanitizeString(input.jenisAset, MAX_ASSET_TYPE_LEN);
  if (!jenisAset) {
    throw new Error('Jenis aset wajib diisi.');
  }

  const lokasiProduk = sanitizeString(input.lokasiProduk, MAX_ASSET_LOCATION_LEN);
  if (!lokasiProduk) {
    throw new Error('Lokasi / Produk wajib diisi.');
  }

  const nilaiPokok = sanitizeAmount(input.nilaiPokok);
  const imbalHasil = sanitizeAmount(input.imbalHasil ?? 0);
  const imbalHasilPct = sanitizeReturnPctValue(input.imbalHasilPct ?? 0);
  const imbalHasilTipe = normalizeAssetReturnType(input.imbalHasilTipe);
  const imbalHasilPeriode = normalizeAssetReturnPeriod(input.imbalHasilPeriode);
  const tanggalBeli = String(input.tanggalBeli || '').trim();
  if (!isValidCalendarDate(tanggalBeli)) {
    throw new Error('Format tanggal beli tidak valid.');
  }

  const rawDue = input.tanggalJatuhTempo ? String(input.tanggalJatuhTempo).trim() : '';
  let tanggalJatuhTempo: string | null = null;
  if (rawDue) {
    if (!isValidCalendarDate(rawDue)) {
      throw new Error('Format tanggal jatuh tempo tidak valid.');
    }
    tanggalJatuhTempo = rawDue;
  }

  return {
    jenisAset,
    lokasiProduk,
    nilaiPokok,
    imbalHasil,
    imbalHasilPct,
    imbalHasilTipe,
    imbalHasilPeriode,
    tanggalBeli,
    tanggalJatuhTempo,
  };
}

export async function createAsset(uid: string, input: AssetInput): Promise<string> {
  const clean = validateAndSanitizeAsset(input);
  const path = `users/${uid}/assets`;

  try {
    const docRef = await addDoc(collection(db, 'users', uid, 'assets'), {
      ownerId: uid,
      jenisAset: clean.jenisAset,
      lokasiProduk: clean.lokasiProduk,
      nilaiPokok: clean.nilaiPokok,
      imbalHasil: clean.imbalHasil,
      imbalHasilPct: clean.imbalHasilPct,
      imbalHasilTipe: clean.imbalHasilTipe,
      imbalHasilPeriode: clean.imbalHasilPeriode,
      tanggalBeli: clean.tanggalBeli,
      tanggalJatuhTempo: clean.tanggalJatuhTempo,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAsset(
  uid: string,
  assetId: string,
  input: AssetInput,
): Promise<void> {
  const clean = validateAndSanitizeAsset(input);
  const path = `users/${uid}/assets/${assetId}`;

  try {
    await updateDoc(doc(db, 'users', uid, 'assets', assetId), {
      jenisAset: clean.jenisAset,
      lokasiProduk: clean.lokasiProduk,
      nilaiPokok: clean.nilaiPokok,
      imbalHasil: clean.imbalHasil,
      imbalHasilPct: clean.imbalHasilPct,
      imbalHasilTipe: clean.imbalHasilTipe,
      imbalHasilPeriode: clean.imbalHasilPeriode,
      tanggalBeli: clean.tanggalBeli,
      tanggalJatuhTempo: clean.tanggalJatuhTempo,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAsset(uid: string, assetId: string): Promise<void> {
  const path = `users/${uid}/assets/${assetId}`;

  try {
    await deleteDoc(doc(db, 'users', uid, 'assets', assetId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function validateAndSanitizeTarget(input: TargetInput): TargetInput {
  const namaTarget = sanitizeString(input.namaTarget, MAX_TARGET_NAME_LEN);
  if (!namaTarget) {
    throw new Error('Nama target wajib diisi.');
  }

  const kebutuhanDana = sanitizeAmount(input.kebutuhanDana);
  const pencapaianSaatIni = sanitizeAmount(input.pencapaianSaatIni);

  const rawDate = input.targetWaktu ? String(input.targetWaktu).trim() : '';
  let targetWaktu: string | null = null;
  if (rawDate) {
    if (!isValidCalendarDate(rawDate)) {
      throw new Error('Format target waktu tidak valid.');
    }
    targetWaktu = rawDate;
  }

  return {
    namaTarget,
    kebutuhanDana,
    pencapaianSaatIni,
    targetWaktu,
  };
}

export async function createTarget(uid: string, input: TargetInput): Promise<string> {
  const clean = validateAndSanitizeTarget(input);
  const path = `users/${uid}/targets`;

  try {
    const docRef = await addDoc(collection(db, 'users', uid, 'targets'), {
      ownerId: uid,
      namaTarget: clean.namaTarget,
      kebutuhanDana: clean.kebutuhanDana,
      pencapaianSaatIni: clean.pencapaianSaatIni,
      targetWaktu: clean.targetWaktu,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTarget(
  uid: string,
  targetId: string,
  input: TargetInput,
): Promise<void> {
  const clean = validateAndSanitizeTarget(input);
  const path = `users/${uid}/targets/${targetId}`;

  try {
    await updateDoc(doc(db, 'users', uid, 'targets', targetId), {
      namaTarget: clean.namaTarget,
      kebutuhanDana: clean.kebutuhanDana,
      pencapaianSaatIni: clean.pencapaianSaatIni,
      targetWaktu: clean.targetWaktu,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTarget(uid: string, targetId: string): Promise<void> {
  const path = `users/${uid}/targets/${targetId}`;

  try {
    await deleteDoc(doc(db, 'users', uid, 'targets', targetId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function normalizeSettlementStatus(val: unknown): SettlementStatus {
  return val === 'lunas' ? 'lunas' : 'belum_lunas';
}

export function validateAndSanitizeDebt(input: DebtInput): DebtInput {
  const namaUtang = sanitizeString(input.namaUtang, MAX_DEBT_NAME_LEN);
  if (!namaUtang) {
    throw new Error('Nama utang / pemberi pinjaman wajib diisi.');
  }

  const angsuranPerBulan = sanitizeAmount(input.angsuranPerBulan);
  const tanggalJatuhTempo = String(input.tanggalJatuhTempo || '').trim();
  if (!isValidCalendarDate(tanggalJatuhTempo)) {
    throw new Error('Format tanggal jatuh tempo tidak valid.');
  }

  const status = normalizeSettlementStatus(input.status);

  return {
    namaUtang,
    angsuranPerBulan,
    tanggalJatuhTempo,
    status,
  };
}

export async function createDebt(uid: string, input: DebtInput): Promise<string> {
  const clean = validateAndSanitizeDebt(input);
  const path = `users/${uid}/debts`;

  try {
    const docRef = await addDoc(collection(db, 'users', uid, 'debts'), {
      ownerId: uid,
      namaUtang: clean.namaUtang,
      angsuranPerBulan: clean.angsuranPerBulan,
      tanggalJatuhTempo: clean.tanggalJatuhTempo,
      status: clean.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateDebt(
  uid: string,
  debtId: string,
  input: DebtInput,
): Promise<void> {
  const clean = validateAndSanitizeDebt(input);
  const path = `users/${uid}/debts/${debtId}`;

  try {
    await updateDoc(doc(db, 'users', uid, 'debts', debtId), {
      namaUtang: clean.namaUtang,
      angsuranPerBulan: clean.angsuranPerBulan,
      tanggalJatuhTempo: clean.tanggalJatuhTempo,
      status: clean.status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateDebtStatus(
  uid: string,
  debtId: string,
  status: SettlementStatus,
): Promise<void> {
  const cleanStatus = normalizeSettlementStatus(status);
  const path = `users/${uid}/debts/${debtId}`;

  try {
    await updateDoc(doc(db, 'users', uid, 'debts', debtId), {
      status: cleanStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteDebt(uid: string, debtId: string): Promise<void> {
  const path = `users/${uid}/debts/${debtId}`;

  try {
    await deleteDoc(doc(db, 'users', uid, 'debts', debtId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function validateAndSanitizeReceivable(input: ReceivableInput): ReceivableInput {
  const tanggalPinjam = String(input.tanggalPinjam || '').trim();
  if (!isValidCalendarDate(tanggalPinjam)) {
    throw new Error('Format tanggal pinjam tidak valid.');
  }

  const namaPeminjam = sanitizeString(input.namaPeminjam, MAX_RECEIVABLE_NAME_LEN);
  if (!namaPeminjam) {
    throw new Error('Nama peminjam wajib diisi.');
  }

  const keperluan = sanitizeString(input.keperluan, MAX_RECEIVABLE_PURPOSE_LEN);
  if (!keperluan) {
    throw new Error('Keperluan pinjaman wajib diisi.');
  }

  const jumlah = sanitizeAmount(input.jumlah);
  const rencanaBayar = sanitizeString(input.rencanaBayar, MAX_RECEIVABLE_PLAN_LEN);
  const status = normalizeSettlementStatus(input.status);

  return {
    tanggalPinjam,
    namaPeminjam,
    keperluan,
    jumlah,
    rencanaBayar,
    status,
  };
}

export async function createReceivable(
  uid: string,
  input: ReceivableInput,
): Promise<string> {
  const clean = validateAndSanitizeReceivable(input);
  const path = `users/${uid}/receivables`;

  try {
    const docRef = await addDoc(collection(db, 'users', uid, 'receivables'), {
      ownerId: uid,
      tanggalPinjam: clean.tanggalPinjam,
      namaPeminjam: clean.namaPeminjam,
      keperluan: clean.keperluan,
      jumlah: clean.jumlah,
      rencanaBayar: clean.rencanaBayar,
      status: clean.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateReceivable(
  uid: string,
  receivableId: string,
  input: ReceivableInput,
): Promise<void> {
  const clean = validateAndSanitizeReceivable(input);
  const path = `users/${uid}/receivables/${receivableId}`;

  try {
    await updateDoc(doc(db, 'users', uid, 'receivables', receivableId), {
      tanggalPinjam: clean.tanggalPinjam,
      namaPeminjam: clean.namaPeminjam,
      keperluan: clean.keperluan,
      jumlah: clean.jumlah,
      rencanaBayar: clean.rencanaBayar,
      status: clean.status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateReceivableStatus(
  uid: string,
  receivableId: string,
  status: SettlementStatus,
): Promise<void> {
  const cleanStatus = normalizeSettlementStatus(status);
  const path = `users/${uid}/receivables/${receivableId}`;

  try {
    await updateDoc(doc(db, 'users', uid, 'receivables', receivableId), {
      status: cleanStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteReceivable(
  uid: string,
  receivableId: string,
): Promise<void> {
  const path = `users/${uid}/receivables/${receivableId}`;

  try {
    await deleteDoc(doc(db, 'users', uid, 'receivables', receivableId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function validateAndSanitizeWalletTransfer(
  input: WalletTransferInput,
): WalletTransferInput & { sheet: 'kasKeluarga' | 'kasUsaha' } {
  const sheet: 'kasKeluarga' | 'kasUsaha' =
    input.sheet === 'kasUsaha' ? 'kasUsaha' : 'kasKeluarga';
  const tanggal = String(input.tanggal || '').trim();
  if (!isValidCalendarDate(tanggal)) {
    throw new Error('Format tanggal pindah saldo tidak valid.');
  }

  const fromWallet: WalletKey = input.fromWallet === 'cash' ? 'cash' : 'bank';
  const toWallet: WalletKey = input.toWallet === 'cash' ? 'cash' : 'bank';
  if (fromWallet === toWallet) {
    throw new Error('Sumber dan tujuan saldo tidak boleh sama.');
  }

  const amount = sanitizeAmount(input.amount);
  if (amount <= 0) {
    throw new Error('Nominal pemindahan saldo harus lebih dari Rp 0.');
  }

  const keterangan = sanitizeString(input.keterangan, MAX_TRANSFER_NOTE_LEN);

  return {
    sheet,
    tanggal,
    fromWallet,
    toWallet,
    amount,
    keterangan,
  };
}

export async function createWalletTransfer(
  uid: string,
  input: WalletTransferInput,
): Promise<string> {
  const clean = validateAndSanitizeWalletTransfer(input);
  const path = `users/${uid}/walletTransfers`;

  try {
    const docRef = await addDoc(collection(db, 'users', uid, 'walletTransfers'), {
      ownerId: uid,
      sheet: clean.sheet,
      tanggal: clean.tanggal,
      fromWallet: clean.fromWallet,
      toWallet: clean.toWallet,
      amount: clean.amount,
      keterangan: clean.keterangan,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteWalletTransfer(
  uid: string,
  transferId: string,
): Promise<void> {
  const path = `users/${uid}/walletTransfers/${transferId}`;

  try {
    await deleteDoc(doc(db, 'users', uid, 'walletTransfers', transferId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

const BATCH_LIMIT = 400;

export async function importBackupBatch(
  uid: string,
  backup: BackupPayloadV1,
  mode: 'merge' | 'replace',
): Promise<{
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
}> {
  const colPath = `users/${uid}/transactions`;
  const txCol = collection(db, 'users', uid, 'transactions');
  const assetCol = collection(db, 'users', uid, 'assets');
  const targetCol = collection(db, 'users', uid, 'targets');
  const debtCol = collection(db, 'users', uid, 'debts');
  const receivableCol = collection(db, 'users', uid, 'receivables');
  const transferCol = collection(db, 'users', uid, 'walletTransfers');
  const hasAssetsSection = Array.isArray(backup.assets);
  const hasTargetsSection = Array.isArray(backup.targets);
  const hasDebtsSection = Array.isArray(backup.debts);
  const hasReceivablesSection = Array.isArray(backup.receivables);
  const hasTransfersSection = Array.isArray(backup.walletTransfers);

  let deleted = 0;
  let deletedAssets = 0;
  let deletedTargets = 0;
  let deletedDebts = 0;
  let deletedReceivables = 0;
  let deletedTransfers = 0;

  try {
    if (mode === 'replace') {
      const existingQuery = query(txCol, where('ownerId', '==', uid), limit(2000));
      const existingSnap = await getDocs(existingQuery);
      const refsToDelete = existingSnap.docs.map((d) => d.ref);

      for (let i = 0; i < refsToDelete.length; i += BATCH_LIMIT) {
        const batch = writeBatch(db);
        const chunk = refsToDelete.slice(i, i + BATCH_LIMIT);
        for (const r of chunk) {
          batch.delete(r);
        }
        await batch.commit();
        deleted += chunk.length;
      }

      // Only replace assets if backup file actually includes an assets section (legacy-safe)
      if (hasAssetsSection) {
        const existingAssetsQuery = query(assetCol, where('ownerId', '==', uid), limit(2000));
        const existingAssetsSnap = await getDocs(existingAssetsQuery);
        const assetRefsToDelete = existingAssetsSnap.docs.map((d) => d.ref);

        for (let i = 0; i < assetRefsToDelete.length; i += BATCH_LIMIT) {
          const batch = writeBatch(db);
          const chunk = assetRefsToDelete.slice(i, i + BATCH_LIMIT);
          for (const r of chunk) {
            batch.delete(r);
          }
          await batch.commit();
          deletedAssets += chunk.length;
        }
      }

      // Only replace targets if backup file actually includes a targets section (legacy-safe)
      if (hasTargetsSection) {
        const existingTargetsQuery = query(targetCol, where('ownerId', '==', uid), limit(2000));
        const existingTargetsSnap = await getDocs(existingTargetsQuery);
        const targetRefsToDelete = existingTargetsSnap.docs.map((d) => d.ref);

        for (let i = 0; i < targetRefsToDelete.length; i += BATCH_LIMIT) {
          const batch = writeBatch(db);
          const chunk = targetRefsToDelete.slice(i, i + BATCH_LIMIT);
          for (const r of chunk) {
            batch.delete(r);
          }
          await batch.commit();
          deletedTargets += chunk.length;
        }
      }

      // Only replace debts if backup file actually includes a debts section (legacy-safe)
      if (hasDebtsSection) {
        const existingDebtsQuery = query(debtCol, where('ownerId', '==', uid), limit(2000));
        const existingDebtsSnap = await getDocs(existingDebtsQuery);
        const debtRefsToDelete = existingDebtsSnap.docs.map((d) => d.ref);

        for (let i = 0; i < debtRefsToDelete.length; i += BATCH_LIMIT) {
          const batch = writeBatch(db);
          const chunk = debtRefsToDelete.slice(i, i + BATCH_LIMIT);
          for (const r of chunk) {
            batch.delete(r);
          }
          await batch.commit();
          deletedDebts += chunk.length;
        }
      }

      // Only replace receivables if backup file actually includes a receivables section (legacy-safe)
      if (hasReceivablesSection) {
        const existingRecQuery = query(receivableCol, where('ownerId', '==', uid), limit(2000));
        const existingRecSnap = await getDocs(existingRecQuery);
        const recRefsToDelete = existingRecSnap.docs.map((d) => d.ref);

        for (let i = 0; i < recRefsToDelete.length; i += BATCH_LIMIT) {
          const batch = writeBatch(db);
          const chunk = recRefsToDelete.slice(i, i + BATCH_LIMIT);
          for (const r of chunk) {
            batch.delete(r);
          }
          await batch.commit();
          deletedReceivables += chunk.length;
        }
      }

      // Only replace walletTransfers if backup file includes that section (legacy-safe)
      if (hasTransfersSection) {
        const existingTrQuery = query(transferCol, where('ownerId', '==', uid), limit(2000));
        const existingTrSnap = await getDocs(existingTrQuery);
        const trRefsToDelete = existingTrSnap.docs.map((d) => d.ref);

        for (let i = 0; i < trRefsToDelete.length; i += BATCH_LIMIT) {
          const batch = writeBatch(db);
          const chunk = trRefsToDelete.slice(i, i + BATCH_LIMIT);
          for (const r of chunk) {
            batch.delete(r);
          }
          await batch.commit();
          deletedTransfers += chunk.length;
        }
      }
    }

    let imported = 0;
    for (let i = 0; i < backup.transactions.length; i += BATCH_LIMIT) {
      const batch = writeBatch(db);
      const chunk = backup.transactions.slice(i, i + BATCH_LIMIT);
      for (const rawTx of chunk) {
        const clean = validateAndSanitizeTransaction(rawTx);
        const newRef = doc(txCol);
        batch.set(newRef, {
          ownerId: uid,
          sheet: clean.sheet,
          tanggal: clean.tanggal,
          keterangan: clean.keterangan,
          category: clean.category,
          wallet: clean.wallet,
          masuk: clean.masuk,
          keluar: clean.keluar,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      imported += chunk.length;
    }

    let importedAssets = 0;
    if (hasAssetsSection && backup.assets) {
      for (let i = 0; i < backup.assets.length; i += BATCH_LIMIT) {
        const batch = writeBatch(db);
        const chunk = backup.assets.slice(i, i + BATCH_LIMIT);
        for (const rawAsset of chunk) {
          const clean = validateAndSanitizeAsset(rawAsset);
          const newRef = doc(assetCol);
          batch.set(newRef, {
            ownerId: uid,
            jenisAset: clean.jenisAset,
            lokasiProduk: clean.lokasiProduk,
            nilaiPokok: clean.nilaiPokok,
            imbalHasil: clean.imbalHasil,
            imbalHasilPct: clean.imbalHasilPct,
            imbalHasilTipe: clean.imbalHasilTipe,
            imbalHasilPeriode: clean.imbalHasilPeriode,
            tanggalBeli: clean.tanggalBeli,
            tanggalJatuhTempo: clean.tanggalJatuhTempo,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
        importedAssets += chunk.length;
      }
    }

    let importedTargets = 0;
    if (hasTargetsSection && backup.targets) {
      for (let i = 0; i < backup.targets.length; i += BATCH_LIMIT) {
        const batch = writeBatch(db);
        const chunk = backup.targets.slice(i, i + BATCH_LIMIT);
        for (const rawTarget of chunk) {
          const clean = validateAndSanitizeTarget(rawTarget);
          const newRef = doc(targetCol);
          batch.set(newRef, {
            ownerId: uid,
            namaTarget: clean.namaTarget,
            kebutuhanDana: clean.kebutuhanDana,
            pencapaianSaatIni: clean.pencapaianSaatIni,
            targetWaktu: clean.targetWaktu,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
        importedTargets += chunk.length;
      }
    }

    let importedDebts = 0;
    if (hasDebtsSection && backup.debts) {
      for (let i = 0; i < backup.debts.length; i += BATCH_LIMIT) {
        const batch = writeBatch(db);
        const chunk = backup.debts.slice(i, i + BATCH_LIMIT);
        for (const rawDebt of chunk) {
          const clean = validateAndSanitizeDebt(rawDebt);
          const newRef = doc(debtCol);
          batch.set(newRef, {
            ownerId: uid,
            namaUtang: clean.namaUtang,
            angsuranPerBulan: clean.angsuranPerBulan,
            tanggalJatuhTempo: clean.tanggalJatuhTempo,
            status: clean.status,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
        importedDebts += chunk.length;
      }
    }

    let importedReceivables = 0;
    if (hasReceivablesSection && backup.receivables) {
      for (let i = 0; i < backup.receivables.length; i += BATCH_LIMIT) {
        const batch = writeBatch(db);
        const chunk = backup.receivables.slice(i, i + BATCH_LIMIT);
        for (const rawRec of chunk) {
          const clean = validateAndSanitizeReceivable(rawRec);
          const newRef = doc(receivableCol);
          batch.set(newRef, {
            ownerId: uid,
            tanggalPinjam: clean.tanggalPinjam,
            namaPeminjam: clean.namaPeminjam,
            keperluan: clean.keperluan,
            jumlah: clean.jumlah,
            rencanaBayar: clean.rencanaBayar,
            status: clean.status,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
        importedReceivables += chunk.length;
      }
    }

    let importedTransfers = 0;
    if (hasTransfersSection && backup.walletTransfers) {
      for (let i = 0; i < backup.walletTransfers.length; i += BATCH_LIMIT) {
        const batch = writeBatch(db);
        const chunk = backup.walletTransfers.slice(i, i + BATCH_LIMIT);
        for (const rawTr of chunk) {
          const clean = validateAndSanitizeWalletTransfer(rawTr);
          const newRef = doc(transferCol);
          batch.set(newRef, {
            ownerId: uid,
            sheet: clean.sheet,
            tanggal: clean.tanggal,
            fromWallet: clean.fromWallet,
            toWallet: clean.toWallet,
            amount: clean.amount,
            keterangan: clean.keterangan,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
        importedTransfers += chunk.length;
      }
    }

    if (isValidAllocationRatios(backup.allocation)) {
      await saveAllocationSettings(uid, backup.allocation);
    }

    return {
      imported,
      deleted,
      importedAssets,
      deletedAssets,
      importedTargets,
      deletedTargets,
      importedDebts,
      deletedDebts,
      importedReceivables,
      deletedReceivables,
      importedTransfers,
      deletedTransfers,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, colPath);
  }
}

async function deleteSubcollectionDocs(uid: string, subcollectionName: string): Promise<number> {
  const colRef = collection(db, 'users', uid, subcollectionName);
  let totalDeleted = 0;

  // Loop in bounded batches so even large accounts are completely cleared
  for (let pass = 0; pass < 10; pass += 1) {
    const snap = await getDocs(query(colRef, where('ownerId', '==', uid), limit(BATCH_LIMIT)));
    if (snap.empty) break;

    const batch = writeBatch(db);
    for (const d of snap.docs) {
      batch.delete(d.ref);
    }
    await batch.commit();
    totalDeleted += snap.size;

    if (snap.size < BATCH_LIMIT) break;
  }

  return totalDeleted;
}

export async function deleteAllUserData(uid: string): Promise<void> {
  const userPath = `users/${uid}`;
  try {
    const subcollections = [
      'transactions',
      'assets',
      'targets',
      'debts',
      'receivables',
      'walletTransfers',
    ];
    for (const name of subcollections) {
      await deleteSubcollectionDocs(uid, name);
    }

    const allocRef = doc(db, 'users', uid, 'settings', 'allocation');
    const allocSnap = await getDoc(allocRef);
    if (allocSnap.exists()) {
      await deleteDoc(allocRef);
    }

    const profileRef = doc(db, 'users', uid);
    const profileSnap = await getDoc(profileRef);
    if (profileSnap.exists()) {
      await deleteDoc(profileRef);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, userPath);
  }
}

