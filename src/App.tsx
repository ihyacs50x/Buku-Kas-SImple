import { useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  Timestamp,
  where,
} from 'firebase/firestore';
import { Eye, EyeOff, LogOut } from 'lucide-react';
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
  SHEET_META,
  SheetKey,
  TargetInput,
  TargetRecord,
  TransactionInput,
  TransactionRecord,
  TransactionWithBalance,
  WorkspaceTabKey,
} from './types/cashbook';
import {
  auth,
  db,
  getFriendlyFirestoreMessage,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testConnection,
} from './lib/firebase';
import {
  createAsset,
  createDebt,
  createReceivable,
  createTarget,
  createTransactionsBatch,
  deleteAsset,
  deleteDebt,
  deleteReceivable,
  deleteTarget,
  deleteTransaction,
  ensureUserProfile,
  importBackupBatch,
  normalizeSettlementStatus,
  saveAllocationSettings,
  updateAsset,
  updateDebt,
  updateDebtStatus,
  updateReceivable,
  updateReceivableStatus,
  updateTarget,
  updateTransaction,
} from './lib/cashbookService';
import {
  computeWalletBalances,
  formatRupiah,
  isAllocationCategory,
  isValidAllocationRatios,
  isWalletKey,
  sortAndComputeBalances,
} from './lib/format';
import { LoginView } from './components/LoginView';
import { EntryForm } from './components/EntryForm';
import { TransactionTable } from './components/TransactionTable';
import { RecapPdfPanel } from './components/RecapPdfPanel';
import { AllocationModal } from './components/AllocationModal';
import { TransactionModal } from './components/TransactionModal';
import { DeleteConfirmModal } from './components/DeleteConfirmModal';
import { BackupModal } from './components/BackupModal';
import { AssetPanel } from './components/AssetPanel';
import { AssetEditModal } from './components/AssetEditModal';
import { AssetDeleteConfirmModal } from './components/AssetDeleteConfirmModal';
import { TargetPanel } from './components/TargetPanel';
import { TargetEditModal } from './components/TargetEditModal';
import { TargetDeleteConfirmModal } from './components/TargetDeleteConfirmModal';
import { DebtPanel } from './components/DebtPanel';
import { DebtEditModal } from './components/DebtEditModal';
import { DebtDeleteConfirmModal } from './components/DebtDeleteConfirmModal';
import { ReceivablePanel } from './components/ReceivablePanel';
import { ReceivableEditModal } from './components/ReceivableEditModal';
import { ReceivableDeleteConfirmModal } from './components/ReceivableDeleteConfirmModal';
import { PWAInstallButton } from './components/PWAInstallButton';

const TRANSACTIONS_LIMIT = 1500;
const ASSETS_LIMIT = 1000;
const TARGETS_LIMIT = 500;
const DEBTS_LIMIT = 500;
const RECEIVABLES_LIMIT = 500;

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  return 0;
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profileReady, setProfileReady] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState('');

  const [activeTab, setActiveTab] = useState<WorkspaceTabKey>('kasKeluarga');
  const activeSheet: SheetKey = activeTab === 'kasUsaha' ? 'kasUsaha' : 'kasKeluarga';
  const tabRefs = useRef<Record<WorkspaceTabKey, HTMLButtonElement | null>>({
    kasKeluarga: null,
    kasUsaha: null,
    neracaAset: null,
    target: null,
    utang: null,
    piutang: null,
  });
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [assets, setAssets] = useState<AssetRecord[]>([]);
  const [targets, setTargets] = useState<TargetRecord[]>([]);
  const [debts, setDebts] = useState<DebtRecord[]>([]);
  const [receivables, setReceivables] = useState<ReceivableRecord[]>([]);
  const [allocation, setAllocation] = useState<AllocationRatios>(DEFAULT_ALLOCATION);
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [isLoadingAssets, setIsLoadingAssets] = useState(false);
  const [isLoadingTargets, setIsLoadingTargets] = useState(false);
  const [isLoadingDebts, setIsLoadingDebts] = useState(false);
  const [isLoadingReceivables, setIsLoadingReceivables] = useState(false);
  const [syncError, setSyncError] = useState('');
  const [hideTotalWealth, setHideTotalWealth] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('buku_kas_hide_total_wealth') === '1';
    } catch {
      return false;
    }
  });

  const toggleHideTotalWealth = () => {
    setHideTotalWealth((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('buku_kas_hide_total_wealth', next ? '1' : '0');
      } catch {
        // Ignore storage errors in restricted contexts
      }
      return next;
    });
  };

  const [showAllocationModal, setShowAllocationModal] = useState(false);
  const [showBackupModal, setShowBackupModal] = useState(false);
  const [editingTx, setEditingTx] = useState<TransactionWithBalance | null>(null);
  const [deletingTx, setDeletingTx] = useState<TransactionWithBalance | null>(null);
  const [editingAsset, setEditingAsset] = useState<AssetRecord | null>(null);
  const [deletingAsset, setDeletingAsset] = useState<AssetRecord | null>(null);
  const [editingTarget, setEditingTarget] = useState<TargetRecord | null>(null);
  const [deletingTarget, setDeletingTarget] = useState<TargetRecord | null>(null);
  const [editingDebt, setEditingDebt] = useState<DebtRecord | null>(null);
  const [deletingDebt, setDeletingDebt] = useState<DebtRecord | null>(null);
  const [editingReceivable, setEditingReceivable] = useState<ReceivableRecord | null>(null);
  const [deletingReceivable, setDeletingReceivable] = useState<ReceivableRecord | null>(null);
  const [toast, setToast] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToast({ text, type });
  };

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    void testConnection();
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setProfileReady(false);
        setTransactions([]);
        setAssets([]);
        setTargets([]);
        setDebts([]);
        setReceivables([]);
        setAllocation(DEFAULT_ALLOCATION);
        setSyncError('');
      }
    });
    return unsubscribe;
  }, []);

  const uid = user?.uid ?? null;

  useEffect(() => {
    if (!authReady || !user) return;
    let cancelled = false;
    setProfileReady(false);
    setSyncError('');

    ensureUserProfile(user)
      .then(() => {
        if (!cancelled) setProfileReady(true);
      })
      .catch((err) => {
        if (!cancelled) {
          setSyncError(getFriendlyFirestoreMessage(err));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  useEffect(() => {
    if (!authReady || !uid || !profileReady) return;
    setIsLoadingData(true);
    setIsLoadingAssets(true);
    setIsLoadingTargets(true);
    setIsLoadingDebts(true);
    setIsLoadingReceivables(true);
    setSyncError('');

    const txPath = `users/${uid}/transactions`;
    const txQuery = query(
      collection(db, 'users', uid, 'transactions'),
      where('ownerId', '==', uid),
      limit(TRANSACTIONS_LIMIT),
    );

    const unsubTx = onSnapshot(
      txQuery,
      (snapshot) => {
        const list: TransactionRecord[] = [];
        for (const docSnap of snapshot.docs) {
          const d = docSnap.data();
          const sheet: SheetKey = d.sheet === 'kasUsaha' ? 'kasUsaha' : 'kasKeluarga';
          list.push({
            id: docSnap.id,
            ownerId: String(d.ownerId || uid),
            sheet,
            tanggal: String(d.tanggal || ''),
            keterangan: String(d.keterangan || ''),
            category:
              sheet === 'kasKeluarga' && isAllocationCategory(d.category)
                ? d.category
                : null,
            wallet:
              sheet === 'kasKeluarga'
                ? isWalletKey(d.wallet)
                  ? d.wallet
                  : 'bank'
                : null,
            masuk: Number(d.masuk) || 0,
            keluar: Number(d.keluar) || 0,
            createdAtMs: toMillis(d.createdAt),
            updatedAtMs: toMillis(d.updatedAt),
          });
        }
        setTransactions(list);
        setIsLoadingData(false);
      },
      (error) => {
        setIsLoadingData(false);
        setSyncError(getFriendlyFirestoreMessage(error));
        try {
          handleFirestoreError(error, OperationType.LIST, txPath);
        } catch {
          // already logged cleanly
        }
      },
    );

    const allocPath = `users/${uid}/settings/allocation`;
    const allocRef = doc(db, 'users', uid, 'settings', 'allocation');
    const unsubAlloc = onSnapshot(
      allocRef,
      (snap) => {
        if (!snap.exists()) {
          setAllocation(DEFAULT_ALLOCATION);
          return;
        }
        const d = snap.data();
        const next: AllocationRatios = {
          donatesPct: Math.round(Number(d.donatesPct) || 0),
          investsPct: Math.round(Number(d.investsPct) || 0),
          wantsPct: Math.round(Number(d.wantsPct) || 0),
          needsPct: Math.round(Number(d.needsPct) || 0),
        };
        if (isValidAllocationRatios(next)) {
          setAllocation(next);
        }
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.GET, allocPath);
        } catch {
          // already logged cleanly
        }
      },
    );

    const assetPath = `users/${uid}/assets`;
    const assetQuery = query(
      collection(db, 'users', uid, 'assets'),
      where('ownerId', '==', uid),
      limit(ASSETS_LIMIT),
    );
    const unsubAssets = onSnapshot(
      assetQuery,
      (snapshot) => {
        const list: AssetRecord[] = [];
        for (const docSnap of snapshot.docs) {
          const d = docSnap.data();
          list.push({
            id: docSnap.id,
            ownerId: String(d.ownerId || uid),
            jenisAset: String(d.jenisAset || ''),
            lokasiProduk: String(d.lokasiProduk || ''),
            nilaiPokok: Number(d.nilaiPokok) || 0,
            tanggalBeli: String(d.tanggalBeli || ''),
            tanggalJatuhTempo:
              typeof d.tanggalJatuhTempo === 'string' && d.tanggalJatuhTempo.trim()
                ? d.tanggalJatuhTempo.trim()
                : null,
            createdAtMs: toMillis(d.createdAt),
            updatedAtMs: toMillis(d.updatedAt),
          });
        }
        setAssets(list);
        setIsLoadingAssets(false);
      },
      (error) => {
        setIsLoadingAssets(false);
        setSyncError(getFriendlyFirestoreMessage(error));
        try {
          handleFirestoreError(error, OperationType.LIST, assetPath);
        } catch {
          // already logged cleanly
        }
      },
    );

    const targetPath = `users/${uid}/targets`;
    const targetQuery = query(
      collection(db, 'users', uid, 'targets'),
      where('ownerId', '==', uid),
      limit(TARGETS_LIMIT),
    );
    const unsubTargets = onSnapshot(
      targetQuery,
      (snapshot) => {
        const list: TargetRecord[] = [];
        for (const docSnap of snapshot.docs) {
          const d = docSnap.data();
          list.push({
            id: docSnap.id,
            ownerId: String(d.ownerId || uid),
            namaTarget: String(d.namaTarget || ''),
            kebutuhanDana: Number(d.kebutuhanDana) || 0,
            pencapaianSaatIni: Number(d.pencapaianSaatIni) || 0,
            targetWaktu:
              typeof d.targetWaktu === 'string' && d.targetWaktu.trim()
                ? d.targetWaktu.trim()
                : null,
            createdAtMs: toMillis(d.createdAt),
            updatedAtMs: toMillis(d.updatedAt),
          });
        }
        setTargets(list);
        setIsLoadingTargets(false);
      },
      (error) => {
        setIsLoadingTargets(false);
        setSyncError(getFriendlyFirestoreMessage(error));
        try {
          handleFirestoreError(error, OperationType.LIST, targetPath);
        } catch {
          // already logged cleanly
        }
      },
    );

    const debtPath = `users/${uid}/debts`;
    const debtQuery = query(
      collection(db, 'users', uid, 'debts'),
      where('ownerId', '==', uid),
      limit(DEBTS_LIMIT),
    );
    const unsubDebts = onSnapshot(
      debtQuery,
      (snapshot) => {
        const list: DebtRecord[] = [];
        for (const docSnap of snapshot.docs) {
          const d = docSnap.data();
          list.push({
            id: docSnap.id,
            ownerId: String(d.ownerId || uid),
            namaUtang: String(d.namaUtang || ''),
            angsuranPerBulan: Number(d.angsuranPerBulan) || 0,
            tanggalJatuhTempo: String(d.tanggalJatuhTempo || ''),
            status: normalizeSettlementStatus(d.status),
            createdAtMs: toMillis(d.createdAt),
            updatedAtMs: toMillis(d.updatedAt),
          });
        }
        setDebts(list);
        setIsLoadingDebts(false);
      },
      (error) => {
        setIsLoadingDebts(false);
        setSyncError(getFriendlyFirestoreMessage(error));
        try {
          handleFirestoreError(error, OperationType.LIST, debtPath);
        } catch {
          // already logged cleanly
        }
      },
    );

    const receivablePath = `users/${uid}/receivables`;
    const receivableQuery = query(
      collection(db, 'users', uid, 'receivables'),
      where('ownerId', '==', uid),
      limit(RECEIVABLES_LIMIT),
    );
    const unsubReceivables = onSnapshot(
      receivableQuery,
      (snapshot) => {
        const list: ReceivableRecord[] = [];
        for (const docSnap of snapshot.docs) {
          const d = docSnap.data();
          list.push({
            id: docSnap.id,
            ownerId: String(d.ownerId || uid),
            tanggalPinjam: String(d.tanggalPinjam || ''),
            namaPeminjam: String(d.namaPeminjam || ''),
            keperluan: String(d.keperluan || ''),
            jumlah: Number(d.jumlah) || 0,
            rencanaBayar: String(d.rencanaBayar || ''),
            status: normalizeSettlementStatus(d.status),
            createdAtMs: toMillis(d.createdAt),
            updatedAtMs: toMillis(d.updatedAt),
          });
        }
        setReceivables(list);
        setIsLoadingReceivables(false);
      },
      (error) => {
        setIsLoadingReceivables(false);
        setSyncError(getFriendlyFirestoreMessage(error));
        try {
          handleFirestoreError(error, OperationType.LIST, receivablePath);
        } catch {
          // already logged cleanly
        }
      },
    );

    return () => {
      unsubTx();
      unsubAlloc();
      unsubAssets();
      unsubTargets();
      unsubDebts();
      unsubReceivables();
    };
  }, [authReady, uid, profileReady]);

  const handleSignIn = async () => {
    if (isSigningIn) return;
    setIsSigningIn(true);
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code: unknown }).code)
          : '';
      console.error('Firebase Auth sign-in error:', code, err);
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError('');
      } else if (code === 'auth/popup-blocked') {
        setAuthError(
          'Jendela login diblokir oleh browser. Izinkan pop-up untuk situs ini lalu coba lagi.',
        );
      } else if (code === 'auth/unauthorized-domain') {
        const host = window.location.hostname || 'domain ini';
        setAuthError(
          `Domain "${host}" belum diizinkan di Firebase Authentication. Tambahkan "${host}" ke Authorized domains di Firebase Console (Authentication → Settings → Authorized domains).`,
        );
      } else if (code === 'auth/operation-not-allowed') {
        setAuthError(
          'Metode login Google belum diaktifkan di Firebase Console (Authentication → Sign-in method).',
        );
      } else if (code === 'auth/network-request-failed') {
        setAuthError(
          'Koneksi jaringan gagal saat menghubungi layanan login Google. Periksa internet atau ekstensi pemblokir lalu coba lagi.',
        );
      } else if (code === 'auth/api-key-not-valid.-please-pass-a-valid-api-key.') {
        setAuthError(
          'Kunci API Firebase tidak valid atau dibatasi domainnya di Google Cloud Console.',
        );
      } else {
        setAuthError(
          code
            ? `Gagal masuk dengan akun Google (${code}). Silakan coba kembali.`
            : 'Gagal masuk dengan akun Google. Silakan coba kembali.',
        );
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const kasKeluargaRaw = useMemo(
    () => transactions.filter((t) => t.sheet === 'kasKeluarga'),
    [transactions],
  );
  const kasUsahaRaw = useMemo(
    () => transactions.filter((t) => t.sheet === 'kasUsaha'),
    [transactions],
  );

  const activeRows = useMemo(
    () => sortAndComputeBalances(activeSheet === 'kasKeluarga' ? kasKeluargaRaw : kasUsahaRaw),
    [activeSheet, kasKeluargaRaw, kasUsahaRaw],
  );

  const walletBalances = useMemo(
    () => computeWalletBalances(kasKeluargaRaw),
    [kasKeluargaRaw],
  );

  const wealthSummary = useMemo(() => {
    const usahaSaldo = kasUsahaRaw.reduce((sum, tx) => sum + (tx.masuk - tx.keluar), 0);
    const asetTotal = assets.reduce((sum, item) => sum + item.nilaiPokok, 0);
    const piutangBelumLunas = receivables.reduce(
      (sum, item) => (item.status === 'belum_lunas' ? sum + item.jumlah : sum),
      0,
    );
    const totalKekayaan =
      walletBalances.bankSaldo + walletBalances.cashSaldo + usahaSaldo + asetTotal;

    return {
      bankSaldo: walletBalances.bankSaldo,
      cashSaldo: walletBalances.cashSaldo,
      usahaSaldo,
      asetTotal,
      piutangBelumLunas,
      totalKekayaan,
    };
  }, [kasUsahaRaw, assets, receivables, walletBalances]);

  const meta = SHEET_META[activeSheet];
  const currentSaldo = activeRows.length > 0 ? activeRows[activeRows.length - 1].saldo : 0;

  const handleSaveTransactions = async (inputs: TransactionInput[]) => {
    if (!uid) throw new Error('Sesi login tidak ditemukan.');
    if (!profileReady) throw new Error('Profil akun masih disiapkan. Silakan coba sesaat lagi.');
    if (inputs.length === 0) return;
    try {
      await createTransactionsBatch(uid, inputs);
      const targetLabel = SHEET_META[inputs[0].sheet].label;
      showToast(
        inputs.length > 1
          ? `2 catatan berhasil disimpan ke ${targetLabel}.`
          : `Catatan berhasil disimpan ke ${targetLabel}.`,
      );
    } catch (err) {
      throw new Error(getFriendlyFirestoreMessage(err));
    }
  };

  const handleUpdateTransaction = async (txId: string, input: TransactionInput) => {
    if (!uid) throw new Error('Sesi login tidak ditemukan.');
    if (!profileReady) throw new Error('Profil akun masih disiapkan. Silakan coba sesaat lagi.');
    try {
      await updateTransaction(uid, txId, input);
      showToast('Perubahan transaksi berhasil disimpan.');
    } catch (err) {
      throw new Error(getFriendlyFirestoreMessage(err));
    }
  };

  const handleDeleteTransaction = async (tx: TransactionWithBalance) => {
    if (!uid) throw new Error('Sesi login tidak ditemukan.');
    try {
      await deleteTransaction(uid, tx.id);
      showToast('Transaksi berhasil dihapus.');
    } catch (err) {
      throw new Error(getFriendlyFirestoreMessage(err));
    }
  };

  const handleSaveAllocation = async (next: AllocationRatios) => {
    if (!uid) throw new Error('Sesi login tidak ditemukan.');
    if (!profileReady) throw new Error('Profil akun masih disiapkan. Silakan coba sesaat lagi.');
    try {
      await saveAllocationSettings(uid, next);
      showToast(
        `Persentase diperbarui ke ${next.donatesPct}/${next.investsPct}/${next.wantsPct}/${next.needsPct}.`,
      );
    } catch (err) {
      throw new Error(getFriendlyFirestoreMessage(err));
    }
  };

  const handleSaveAsset = async (input: AssetInput) => {
    if (!uid) throw new Error('Sesi login tidak ditemukan.');
    if (!profileReady) throw new Error('Profil akun masih disiapkan. Silakan coba sesaat lagi.');
    try {
      await createAsset(uid, input);
      showToast('Aset berhasil ditambahkan ke Neraca Aset.');
    } catch (err) {
      throw new Error(getFriendlyFirestoreMessage(err));
    }
  };

  const handleUpdateAsset = async (assetId: string, input: AssetInput) => {
    if (!uid) throw new Error('Sesi login tidak ditemukan.');
    if (!profileReady) throw new Error('Profil akun masih disiapkan. Silakan coba sesaat lagi.');
    try {
      await updateAsset(uid, assetId, input);
      showToast('Perubahan data aset berhasil disimpan.');
    } catch (err) {
      throw new Error(getFriendlyFirestoreMessage(err));
    }
  };

  const handleDeleteAsset = async (asset: AssetRecord) => {
    if (!uid) throw new Error('Sesi login tidak ditemukan.');
    try {
      await deleteAsset(uid, asset.id);
      showToast('Data aset berhasil dihapus.');
    } catch (err) {
      throw new Error(getFriendlyFirestoreMessage(err));
    }
  };

  const handleSaveTarget = async (input: TargetInput) => {
    if (!uid) throw new Error('Sesi login tidak ditemukan.');
    if (!profileReady) throw new Error('Profil akun masih disiapkan. Silakan coba sesaat lagi.');
    try {
      await createTarget(uid, input);
      showToast('Target berhasil ditambahkan.');
    } catch (err) {
      throw new Error(getFriendlyFirestoreMessage(err));
    }
  };

  const handleUpdateTarget = async (targetId: string, input: TargetInput) => {
    if (!uid) throw new Error('Sesi login tidak ditemukan.');
    if (!profileReady) throw new Error('Profil akun masih disiapkan. Silakan coba sesaat lagi.');
    try {
      await updateTarget(uid, targetId, input);
      showToast('Perubahan data target berhasil disimpan.');
    } catch (err) {
      throw new Error(getFriendlyFirestoreMessage(err));
    }
  };

  const handleDeleteTarget = async (target: TargetRecord) => {
    if (!uid) throw new Error('Sesi login tidak ditemukan.');
    try {
      await deleteTarget(uid, target.id);
      showToast('Data target berhasil dihapus.');
    } catch (err) {
      throw new Error(getFriendlyFirestoreMessage(err));
    }
  };

  const handleSaveDebt = async (input: DebtInput) => {
    if (!uid) throw new Error('Sesi login tidak ditemukan.');
    if (!profileReady) throw new Error('Profil akun masih disiapkan. Silakan coba sesaat lagi.');
    try {
      await createDebt(uid, input);
      showToast('Catatan utang berhasil ditambahkan.');
    } catch (err) {
      throw new Error(getFriendlyFirestoreMessage(err));
    }
  };

  const handleUpdateDebt = async (debtId: string, input: DebtInput) => {
    if (!uid) throw new Error('Sesi login tidak ditemukan.');
    if (!profileReady) throw new Error('Profil akun masih disiapkan. Silakan coba sesaat lagi.');
    try {
      await updateDebt(uid, debtId, input);
      showToast('Perubahan data utang berhasil disimpan.');
    } catch (err) {
      throw new Error(getFriendlyFirestoreMessage(err));
    }
  };

  const handleToggleDebtStatus = async (debt: DebtRecord, nextStatus: SettlementStatus) => {
    if (!uid) throw new Error('Sesi login tidak ditemukan.');
    if (!profileReady) throw new Error('Profil akun masih disiapkan. Silakan coba sesaat lagi.');
    try {
      await updateDebtStatus(uid, debt.id, nextStatus);
      showToast(
        nextStatus === 'lunas'
          ? `Utang "${debt.namaUtang}" ditandai Lunas.`
          : `Utang "${debt.namaUtang}" diubah menjadi Belum Lunas.`,
      );
    } catch (err) {
      throw new Error(getFriendlyFirestoreMessage(err));
    }
  };

  const handleDeleteDebt = async (debt: DebtRecord) => {
    if (!uid) throw new Error('Sesi login tidak ditemukan.');
    try {
      await deleteDebt(uid, debt.id);
      showToast('Data utang berhasil dihapus.');
    } catch (err) {
      throw new Error(getFriendlyFirestoreMessage(err));
    }
  };

  const handleSaveReceivable = async (input: ReceivableInput) => {
    if (!uid) throw new Error('Sesi login tidak ditemukan.');
    if (!profileReady) throw new Error('Profil akun masih disiapkan. Silakan coba sesaat lagi.');
    try {
      await createReceivable(uid, input);
      showToast('Catatan piutang berhasil ditambahkan.');
    } catch (err) {
      throw new Error(getFriendlyFirestoreMessage(err));
    }
  };

  const handleUpdateReceivable = async (receivableId: string, input: ReceivableInput) => {
    if (!uid) throw new Error('Sesi login tidak ditemukan.');
    if (!profileReady) throw new Error('Profil akun masih disiapkan. Silakan coba sesaat lagi.');
    try {
      await updateReceivable(uid, receivableId, input);
      showToast('Perubahan data piutang berhasil disimpan.');
    } catch (err) {
      throw new Error(getFriendlyFirestoreMessage(err));
    }
  };

  const handleToggleReceivableStatus = async (
    receivable: ReceivableRecord,
    nextStatus: SettlementStatus,
  ) => {
    if (!uid) throw new Error('Sesi login tidak ditemukan.');
    if (!profileReady) throw new Error('Profil akun masih disiapkan. Silakan coba sesaat lagi.');
    try {
      await updateReceivableStatus(uid, receivable.id, nextStatus);
      showToast(
        nextStatus === 'lunas'
          ? `Piutang "${receivable.namaPeminjam}" ditandai Lunas.`
          : `Piutang "${receivable.namaPeminjam}" diubah menjadi Belum Lunas.`,
      );
    } catch (err) {
      throw new Error(getFriendlyFirestoreMessage(err));
    }
  };

  const handleDeleteReceivable = async (receivable: ReceivableRecord) => {
    if (!uid) throw new Error('Sesi login tidak ditemukan.');
    try {
      await deleteReceivable(uid, receivable.id);
      showToast('Data piutang berhasil dihapus.');
    } catch (err) {
      throw new Error(getFriendlyFirestoreMessage(err));
    }
  };

  const handleImportBackup = async (
    payload: BackupPayloadV1,
    mode: 'merge' | 'replace',
  ) => {
    if (!uid) throw new Error('Sesi login tidak ditemukan.');
    if (!profileReady) throw new Error('Profil akun masih disiapkan. Silakan coba sesaat lagi.');
    try {
      const result = await importBackupBatch(uid, payload, mode);
      const extras: string[] = [];
      if (result.importedAssets > 0) extras.push(`${result.importedAssets} aset`);
      if (result.importedTargets > 0) extras.push(`${result.importedTargets} target`);
      if (result.importedDebts > 0) extras.push(`${result.importedDebts} utang`);
      if (result.importedReceivables > 0) extras.push(`${result.importedReceivables} piutang`);
      showToast(
        extras.length > 0
          ? `${result.imported} transaksi dan ${extras.join(', ')} berhasil diimpor.`
          : `${result.imported} transaksi berhasil diimpor.`,
      );
      return result;
    } catch (err) {
      throw new Error(getFriendlyFirestoreMessage(err));
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#faf7f5] flex items-center justify-center px-6">
        <div className="text-sm text-[#7a6c6d]">Memuat aplikasi...</div>
      </div>
    );
  }

  if (!user) {
    return (
      <LoginView
        onSignIn={handleSignIn}
        isSigningIn={isSigningIn}
        errorMessage={authError}
      />
    );
  }

  const displayName = user.displayName || user.email || 'Pengguna';

  return (
    <div className="min-h-screen flex flex-col bg-[#faf7f5] overflow-x-clip">
      {/* Maroon luxury top bar with subtle champagne gold hairline */}
      <header className="bg-[#58111e] border-b-2 border-[#c9a86a] shadow-xs">
        <div className="max-w-[1040px] mx-auto px-4 sm:px-6 py-3 sm:py-3.5 flex items-center justify-between gap-2.5 sm:gap-8">
          <h1 className="text-[15.5px] sm:text-lg font-bold tracking-tight text-white whitespace-nowrap min-w-0 truncate">
            Buku Kas Usaha &amp; Keluarga
          </h1>

          <div className="flex items-center gap-2 sm:gap-3.5 shrink-0 min-w-0">
            <span
              className="hidden md:inline text-sm text-[#f3e9df] truncate max-w-[240px]"
              title={displayName}
            >
              {displayName}
            </span>
            <PWAInstallButton />
            <button
              type="button"
              onClick={handleSignOut}
              className="h-9 px-3 sm:px-3.5 rounded-lg border border-white/30 bg-white/10 text-white text-[13px] font-medium hover:bg-white/20 hover:border-[#c9a86a] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#c9a86a]/50"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </header>

      {/* Sticky segmented tabs: Kas Keluarga | Kas Usaha | Neraca Aset | Target | Utang | Piutang */}
      <div className="sticky top-0 z-30 w-full bg-[#faf7f5]/95 backdrop-blur-sm border-b border-[#e7dfd8]">
        <div className="max-w-[1040px] mx-auto px-4 sm:px-6 py-2.5 sm:py-3">
          <nav
            role="tablist"
            aria-label="Pilih Buku Kas, Neraca Aset, Target, Utang, dan Piutang"
            className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-1 sm:gap-1.5 p-1 sm:p-1.5 bg-[#f2ebe5] border border-[#e7dfd8] rounded-[10px] shadow-xs"
          >
            {(
              [
                { key: 'kasKeluarga', id: 'tabKeluarga', label: 'Kas Keluarga' },
                { key: 'kasUsaha', id: 'tabUsaha', label: 'Kas Usaha' },
                { key: 'neracaAset', id: 'tabNeracaAset', label: 'Neraca Aset' },
                { key: 'target', id: 'tabTarget', label: 'Target' },
                { key: 'utang', id: 'tabUtang', label: 'Utang' },
                { key: 'piutang', id: 'tabPiutang', label: 'Piutang' },
              ] as const
            ).map((tab, idx, arr) => {
              const selected = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  ref={(el) => {
                    tabRefs.current[tab.key] = el;
                  }}
                  id={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls="workspacePanel"
                  onClick={() => setActiveTab(tab.key)}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                      e.preventDefault();
                      const dir = e.key === 'ArrowRight' ? 1 : -1;
                      const nextKey = arr[(idx + dir + arr.length) % arr.length].key;
                      setActiveTab(nextKey);
                      tabRefs.current[nextKey]?.focus();
                    }
                  }}
                  className={`h-11 sm:h-[42px] px-2 sm:px-3 rounded-[7px] border text-[13px] sm:text-sm font-semibold whitespace-nowrap inline-flex items-center justify-center cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#6b1122]/25 min-w-0 ${
                    selected
                      ? 'bg-white text-[#58111e] border-[#dfd4cb] shadow-xs'
                      : 'bg-transparent text-[#5c4f50] border-transparent hover:text-[#1f1718]'
                  }`}
                >
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      <main className="w-full max-w-[1040px] mx-auto px-4 sm:px-6 pt-4 sm:pt-5 pb-14 flex flex-col gap-5">
        {syncError && (
          <div
            role="alert"
            className="px-4 py-3 rounded-lg border border-[#fecaca] bg-[#fef2f2] text-[#991b1b] text-sm"
          >
            {syncError}
          </div>
        )}

        <div
          id="workspacePanel"
          role="tabpanel"
          aria-labelledby={
            activeTab === 'kasKeluarga'
              ? 'tabKeluarga'
              : activeTab === 'kasUsaha'
                ? 'tabUsaha'
                : activeTab === 'neracaAset'
                  ? 'tabNeracaAset'
                  : activeTab === 'target'
                    ? 'tabTarget'
                    : activeTab === 'utang'
                      ? 'tabUtang'
                      : 'tabPiutang'
          }
          className="flex flex-col gap-5"
        >
        {activeTab === 'neracaAset' ? (
          <AssetPanel
            assets={assets}
            isLoading={isLoadingAssets || (!profileReady && !syncError)}
            onSaveAsset={handleSaveAsset}
            onEditAsset={(asset) => setEditingAsset(asset)}
            onDeleteAsset={(asset) => setDeletingAsset(asset)}
            onOpenBackup={() => setShowBackupModal(true)}
          />
        ) : activeTab === 'target' ? (
          <TargetPanel
            targets={targets}
            isLoading={isLoadingTargets || (!profileReady && !syncError)}
            onSaveTarget={handleSaveTarget}
            onEditTarget={(target) => setEditingTarget(target)}
            onDeleteTarget={(target) => setDeletingTarget(target)}
            onOpenBackup={() => setShowBackupModal(true)}
          />
        ) : activeTab === 'utang' ? (
          <DebtPanel
            debts={debts}
            isLoading={isLoadingDebts || (!profileReady && !syncError)}
            onSaveDebt={handleSaveDebt}
            onToggleStatus={handleToggleDebtStatus}
            onEditDebt={(debt) => setEditingDebt(debt)}
            onDeleteDebt={(debt) => setDeletingDebt(debt)}
            onOpenBackup={() => setShowBackupModal(true)}
          />
        ) : activeTab === 'piutang' ? (
          <ReceivablePanel
            receivables={receivables}
            isLoading={isLoadingReceivables || (!profileReady && !syncError)}
            onSaveReceivable={handleSaveReceivable}
            onToggleStatus={handleToggleReceivableStatus}
            onEditReceivable={(receivable) => setEditingReceivable(receivable)}
            onDeleteReceivable={(receivable) => setDeletingReceivable(receivable)}
            onOpenBackup={() => setShowBackupModal(true)}
          />
        ) : (
          <>
        {/* Active Balance Panel */}
        {activeSheet === 'kasKeluarga' ? (
          <div className="flex flex-col gap-3.5 sm:gap-4">
            {/* Total Keseluruhan Kekayaan (hideable) */}
            <section
              aria-label="Total Keseluruhan Kekayaan"
              className="bg-[#58111e] border border-[#430c16] border-t-2 border-t-[#c9a86a] rounded-[10px] px-5 sm:px-6 py-4.5 sm:py-5 text-white flex flex-col gap-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex flex-col gap-1.5 min-w-0">
                  <span className="text-[13px] font-medium text-[#ead8b6]">
                    Total Keseluruhan Kekayaan
                  </span>
                  {isLoadingData || isLoadingAssets || (!profileReady && !syncError) ? (
                    <div className="h-9 w-56 max-w-full rounded-md bg-white/15 animate-pulse" />
                  ) : (
                    <div
                      aria-live="polite"
                      className={`font-mono tabular-nums text-[clamp(26px,3.6vw,36px)] font-semibold tracking-tight leading-tight break-words ${
                        !hideTotalWealth && wealthSummary.totalKekayaan < 0
                          ? 'text-[#fecaca]'
                          : 'text-white'
                      }`}
                    >
                      {hideTotalWealth
                        ? 'Rp ••••••••'
                        : formatRupiah(wealthSummary.totalKekayaan)}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={toggleHideTotalWealth}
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

              {!(isLoadingData || isLoadingAssets || (!profileReady && !syncError)) && (
                <div className="pt-2.5 border-t border-white/15 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-[#f0e4e6]">
                  <span>
                    Bank{' '}
                    <span className="font-mono tabular-nums text-white font-medium">
                      {hideTotalWealth ? '••••' : formatRupiah(wealthSummary.bankSaldo)}
                    </span>
                  </span>
                  <span aria-hidden="true" className="text-[#c9a86a]/70">
                    ·
                  </span>
                  <span>
                    Cash{' '}
                    <span className="font-mono tabular-nums text-white font-medium">
                      {hideTotalWealth ? '••••' : formatRupiah(wealthSummary.cashSaldo)}
                    </span>
                  </span>
                  <span aria-hidden="true" className="text-[#c9a86a]/70">
                    ·
                  </span>
                  <span>
                    Usaha{' '}
                    <span className="font-mono tabular-nums text-white font-medium">
                      {hideTotalWealth ? '••••' : formatRupiah(wealthSummary.usahaSaldo)}
                    </span>
                  </span>
                  <span aria-hidden="true" className="text-[#c9a86a]/70">
                    ·
                  </span>
                  <span>
                    Aset{' '}
                    <span className="font-mono tabular-nums text-white font-medium">
                      {hideTotalWealth ? '••••' : formatRupiah(wealthSummary.asetTotal)}
                    </span>
                  </span>
                  {wealthSummary.piutangBelumLunas > 0 && (
                    <>
                      <span aria-hidden="true" className="text-[#c9a86a]/70">
                        ·
                      </span>
                      <span className="text-[#ead8b6]">
                        Piutang belum lunas{' '}
                        <span className="font-mono tabular-nums font-medium">
                          {hideTotalWealth
                            ? '••••'
                            : formatRupiah(wealthSummary.piutangBelumLunas)}
                        </span>{' '}
                        (terpisah)
                      </span>
                    </>
                  )}
                </div>
              )}
            </section>

            <section
              aria-label="Ringkasan Saldo Keluarga"
              className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4"
            >
              <div className="bg-white border border-[#e7dfd8] rounded-[10px] px-5 sm:px-6 py-4.5 sm:py-5.5 flex items-end justify-between gap-4 flex-wrap">
                <div className="flex flex-col gap-1.5 min-w-0">
                  <span className="text-[13px] font-medium text-[#7a6c6d]">
                    Saldo Bank Keluarga
                  </span>
                  {isLoadingData || (!profileReady && !syncError) ? (
                    <div className="skeleton-bar h-9 w-44 max-w-full rounded-md" />
                  ) : (
                    <div
                      aria-live="polite"
                      className={`font-mono tabular-nums text-[clamp(24px,3vw,32px)] font-semibold tracking-tight leading-tight break-words ${
                        walletBalances.bankSaldo < 0 ? 'text-[#c81e1e]' : 'text-[#1f1718]'
                      }`}
                    >
                      {formatRupiah(walletBalances.bankSaldo)}
                    </div>
                  )}
                </div>
                <span className="text-[13px] text-[#7a6c6d] whitespace-nowrap tabular-nums">
                  {isLoadingData || (!profileReady && !syncError)
                    ? 'Memuat...'
                    : `${walletBalances.bankCount} transaksi`}
                </span>
              </div>

              <div className="bg-white border border-[#e7dfd8] rounded-[10px] px-5 sm:px-6 py-4.5 sm:py-5.5 flex items-end justify-between gap-4 flex-wrap">
                <div className="flex flex-col gap-1.5 min-w-0">
                  <span className="text-[13px] font-medium text-[#7a6c6d]">
                    Saldo Cash Keluarga
                  </span>
                  {isLoadingData || (!profileReady && !syncError) ? (
                    <div className="skeleton-bar h-9 w-44 max-w-full rounded-md" />
                  ) : (
                    <div
                      aria-live="polite"
                      className={`font-mono tabular-nums text-[clamp(24px,3vw,32px)] font-semibold tracking-tight leading-tight break-words ${
                        walletBalances.cashSaldo < 0 ? 'text-[#c81e1e]' : 'text-[#1f1718]'
                      }`}
                    >
                      {formatRupiah(walletBalances.cashSaldo)}
                    </div>
                  )}
                </div>
                <span className="text-[13px] text-[#7a6c6d] whitespace-nowrap tabular-nums">
                  {isLoadingData || (!profileReady && !syncError)
                    ? 'Memuat...'
                    : `${walletBalances.cashCount} transaksi`}
                </span>
              </div>
            </section>
          </div>
        ) : (
          <section
            aria-label="Ringkasan Saldo"
            className="bg-white border border-[#e7dfd8] rounded-[10px] px-5 sm:px-6 py-4.5 sm:py-5.5 flex items-end justify-between gap-4 flex-wrap"
          >
            <div className="flex flex-col gap-1.5 min-w-0">
              <span className="text-[13px] font-medium text-[#7a6c6d]">
                {meta.saldoLabel}
              </span>
              {isLoadingData || (!profileReady && !syncError) ? (
                <div className="skeleton-bar h-9 w-52 max-w-full rounded-md" />
              ) : (
                <div
                  aria-live="polite"
                  className={`font-mono tabular-nums text-[clamp(26px,3.2vw,34px)] font-semibold tracking-tight leading-tight break-words ${
                    currentSaldo < 0 ? 'text-[#c81e1e]' : 'text-[#1f1718]'
                  }`}
                >
                  {formatRupiah(currentSaldo)}
                </div>
              )}
            </div>
            <span className="text-[13px] text-[#7a6c6d] whitespace-nowrap tabular-nums">
              {isLoadingData || (!profileReady && !syncError)
                ? 'Memuat...'
                : `${activeRows.length} transaksi`}
            </span>
          </section>
        )}

        <EntryForm
          activeSheet={activeSheet}
          keluarRows={kasKeluargaRaw}
          allocation={allocation}
          onSaveTransactions={handleSaveTransactions}
          onOpenAllocationModal={() => setShowAllocationModal(true)}
        />

        <TransactionTable
          activeSheet={activeSheet}
          rows={activeRows}
          isLoading={isLoadingData || (!profileReady && !syncError)}
          onEdit={(tx) => setEditingTx(tx)}
          onDelete={(tx) => setDeletingTx(tx)}
        />

        <RecapPdfPanel
          activeSheet={activeSheet}
          rows={activeRows}
          onOpenBackup={() => setShowBackupModal(true)}
        />
          </>
        )}
        </div>
      </main>

      {/* Modals */}
      <AllocationModal
        open={showAllocationModal}
        current={allocation}
        onClose={() => setShowAllocationModal(false)}
        onSave={handleSaveAllocation}
      />

      <TransactionModal
        transaction={editingTx}
        keluarRows={kasKeluargaRaw}
        allocation={allocation}
        onClose={() => setEditingTx(null)}
        onSave={handleUpdateTransaction}
      />

      <DeleteConfirmModal
        transaction={deletingTx}
        onClose={() => setDeletingTx(null)}
        onConfirm={handleDeleteTransaction}
      />

      <AssetEditModal
        asset={editingAsset}
        onClose={() => setEditingAsset(null)}
        onSave={handleUpdateAsset}
      />

      <AssetDeleteConfirmModal
        asset={deletingAsset}
        onClose={() => setDeletingAsset(null)}
        onConfirm={handleDeleteAsset}
      />

      <TargetEditModal
        target={editingTarget}
        onClose={() => setEditingTarget(null)}
        onSave={handleUpdateTarget}
      />

      <TargetDeleteConfirmModal
        target={deletingTarget}
        onClose={() => setDeletingTarget(null)}
        onConfirm={handleDeleteTarget}
      />

      <DebtEditModal
        debt={editingDebt}
        onClose={() => setEditingDebt(null)}
        onSave={handleUpdateDebt}
      />

      <DebtDeleteConfirmModal
        debt={deletingDebt}
        onClose={() => setDeletingDebt(null)}
        onConfirm={handleDeleteDebt}
      />

      <ReceivableEditModal
        receivable={editingReceivable}
        onClose={() => setEditingReceivable(null)}
        onSave={handleUpdateReceivable}
      />

      <ReceivableDeleteConfirmModal
        receivable={deletingReceivable}
        onClose={() => setDeletingReceivable(null)}
        onConfirm={handleDeleteReceivable}
      />

      <BackupModal
        open={showBackupModal}
        transactions={transactions}
        assets={assets}
        targets={targets}
        debts={debts}
        receivables={receivables}
        allocation={allocation}
        onClose={() => setShowBackupModal(false)}
        onImport={handleImportBackup}
      />

      {/* Toast notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:max-w-sm z-50 px-4 py-2.5 rounded-lg border text-sm font-medium shadow-sm ${
            toast.type === 'error'
              ? 'bg-[#fef2f2] border-[#fecaca] text-[#c81e1e]'
              : 'bg-[#58111e] border-[#430c16] text-white'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
