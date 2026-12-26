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
  MAX_AMOUNT,
  MAX_ASSET_LOCATION_LEN,
  MAX_ASSET_TYPE_LEN,
  MAX_DESCRIPTION_LEN,
  MAX_DISPLAY_NAME_LEN,
  MAX_PHOTO_URL_LEN,
  MAX_TARGET_NAME_LEN,
  TargetInput,
  TransactionInput,
  WalletKey,
} from '../types/cashbook';
import {
  applyCategoryPrefix,
  isAllocationCategory,
  isValidAllocationRatios,
  isValidCalendarDate,
  isWalletKey,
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

  if (sheet === 'kasKeluarga') {
    wallet = isWalletKey(input.wallet) ? input.wallet : 'bank';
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
    wallet = null;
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

export function validateAndSanitizeAsset(input: AssetInput): AssetInput {
  const jenisAset = sanitizeString(input.jenisAset, MAX_ASSET_TYPE_LEN);
  if (!jenisAset) {
    throw new Error('Jenis aset wajib diisi.');
  }

  const lokasiProduk = sanitizeString(input.lokasiProduk, MAX_ASSET_LOCATION_LEN);
  if (!lokasiProduk) {
    throw new Error('Lokasi / Produk wajib diisi.');
  }

  const nilaiPokok = sanitizeAmount(input.nilaiPokok);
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
}> {
  const colPath = `users/${uid}/transactions`;
  const txCol = collection(db, 'users', uid, 'transactions');
  const assetCol = collection(db, 'users', uid, 'assets');
  const targetCol = collection(db, 'users', uid, 'targets');
  const hasAssetsSection = Array.isArray(backup.assets);
  const hasTargetsSection = Array.isArray(backup.targets);

  let deleted = 0;
  let deletedAssets = 0;
  let deletedTargets = 0;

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

    if (isValidAllocationRatios(backup.allocation)) {
      await saveAllocationSettings(uid, backup.allocation);
    }

    return { imported, deleted, importedAssets, deletedAssets, importedTargets, deletedTargets };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, colPath);
  }
}
