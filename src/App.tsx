import { useEffect, useMemo, useRef, useState } from 'react';
import {
  deleteUser,
  onAuthStateChanged,
  reauthenticateWithPopup,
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
import { ClipboardList, Home, LogOut, UserRound } from 'lucide-react';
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
  WalletTransferInput,
  WalletTransferRecord,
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
  createWalletTransfer,
  deleteAllUserData,
  deleteAsset,
  deleteDebt,
  deleteReceivable,
  deleteTarget,
  deleteTransaction,
  deleteWalletTransfer,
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
  clearDemoStore,
  createSeedDemoStore,
  demoCreateAsset,
  demoCreateDebt,
  demoCreateReceivable,
  demoCreateTarget,
  demoCreateTransactions,
  demoCreateWalletTransfer,
  demoDeleteAsset,
  demoDeleteDebt,
  demoDeleteReceivable,
  demoDeleteTarget,
  demoDeleteTransaction,
  demoDeleteWalletTransfer,
  demoImportBackup,
  demoSaveAllocation,
  DemoStore,
  demoToggleDebtStatus,
  demoToggleReceivableStatus,
  demoUpdateAsset,
  demoUpdateDebt,
  demoUpdateReceivable,
  demoUpdateTarget,
  demoUpdateTransaction,
  isDemoModeActive,
  loadDemoStore,
  saveDemoStore,
  setDemoModeActive,
} from './lib/demoStorage';
import {
  computeWalletBalances,
  formatRupiah,
  isAllocationCategory,
  isValidAllocationRatios,
  isWalletKey,
  normalizeAssetReturnPeriod,
  normalizeAssetReturnType,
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
import { HomePanel } from './components/HomePanel';
import { AccountModal } from './components/AccountModal';
import { DeleteAccountModal } from './components/DeleteAccountModal';
import { WalletTransferPanel } from './components/WalletTransferPanel';

const TRANSACTIONS_LIMIT = 1500;
const ASSETS_LIMIT = 1000;
const TARGETS_LIMIT = 500;
const DEBTS_LIMIT = 500;
const RECEIVABLES_LIMIT = 500;
const TRANSFERS_LIMIT = 1000;

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  return 0;
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(() => isDemoModeActive());
  const [profileReady, setProfileReady] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState('');

  const [activeTab, setActiveTab] = useState<WorkspaceTabKey>('home');
  const activeSheet: SheetKey = activeTab === 'kasUsaha' ? 'kasUsaha' : 'kasKeluarga';
  const tabRefs = useRef<Record<WorkspaceTabKey, HTMLButtonElement | null>>({
    home: null,
    kasKeluarga: null,
    kasUsaha: null,
    neracaAset: null,
    target: null,
    utang: null,
    piutang: null,
  });

  const navRef = useRef<HTMLElement | null>(null);
  const headerRef = useRef<HTMLElement | null>(null);
  const tabBarPlaceholderRef = useRef<HTMLDivElement | null>(null);
  const tabBarRef = useRef<HTMLDivElement | null>(null);
  const [isTabBarFixed, setIsTabBarFixed] = useState(false);

  useEffect(() => {
    const container = navRef.current;
    const activeEl = tabRefs.current[activeTab];
    if (!container || !activeEl) return;
    if (container.scrollWidth <= container.clientWidth) return;
    const targetLeft =
      activeEl.offsetLeft - (container.clientWidth - activeEl.offsetWidth) / 2;
    container.scrollTo({
      left: Math.max(0, targetLeft),
      behavior: 'smooth',
    });
  }, [activeTab]);

  useEffect(() => {
    if (!authReady || (!user && !isDemoMode)) {
      setIsTabBarFixed(false);
      return;
    }

    const headerEl = headerRef.current;
    const barEl = tabBarRef.current;
    const placeholderEl = tabBarPlaceholderRef.current;
    if (!headerEl || !barEl || !placeholderEl) return;

    let rafId: number | null = null;

    const syncHeight = () => {
      const h = barEl.offsetHeight;
      if (h > 0) {
        placeholderEl.style.minHeight = `${h}px`;
      }
    };

    const updatePosition = () => {
      rafId = null;
      const threshold = headerEl.offsetHeight;
      const shouldFix = window.scrollY >= threshold;
      syncHeight();
      setIsTabBarFixed((prev) => (prev === shouldFix ? prev : shouldFix));
    };

    const handleScroll = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(updatePosition);
    };

    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            syncHeight();
            updatePosition();
          })
        : null;

    ro?.observe(headerEl);
    ro?.observe(barEl);

    updatePosition();
    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleScroll, { passive: true });

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleScroll);
    };
  }, [authReady, user, isDemoMode]);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [assets, setAssets] = useState<AssetRecord[]>([]);
  const [targets, setTargets] = useState<TargetRecord[]>([]);
  const [debts, setDebts] = useState<DebtRecord[]>([]);
  const [receivables, setReceivables] = useState<ReceivableRecord[]>([]);
  const [walletTransfers, setWalletTransfers] = useState<WalletTransferRecord[]>([]);
  const [allocation, setAllocation] = useState<AllocationRatios>(DEFAULT_ALLOCATION);
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [isLoadingAssets, setIsLoadingAssets] = useState(false);
  const [isLoadingTargets, setIsLoadingTargets] = useState(false);
  const [isLoadingDebts, setIsLoadingDebts] = useState(false);
  const [isLoadingReceivables, setIsLoadingReceivables] = useState(false);
  const [isLoadingTransfers, setIsLoadingTransfers] = useState(false);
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
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [showDeleteAccountModal, setShowDeleteAccountModal] = useState(false);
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

  const applyDemoStore = (store: DemoStore) => {
    setTransactions(store.transactions);
    setAssets(store.assets);
    setTargets(store.targets);
    setDebts(store.debts);
    setReceivables(store.receivables);
    setWalletTransfers(store.walletTransfers);
    setAllocation(store.allocation);
  };

  const getCurrentDemoStore = (): DemoStore => ({
    allocation,
    transactions,
    assets,
    targets,
    debts,
    receivables,
    walletTransfers,
  });

  useEffect(() => {
    void testConnection();
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        setDemoModeActive(false);
        setIsDemoMode(false);
      } else if (isDemoModeActive()) {
        setIsDemoMode(true);
        setProfileReady(true);
        applyDemoStore(loadDemoStore());
        setSyncError('');
      } else {
        setIsDemoMode(false);
        setProfileReady(false);
        setTransactions([]);
        setAssets([]);
        setTargets([]);
        setDebts([]);
        setReceivables([]);
        setWalletTransfers([]);
        setAllocation(DEFAULT_ALLOCATION);
        setSyncError('');
      }
    });
    return unsubscribe;
  }, []);

  const uid = user?.uid ?? null;

  useEffect(() => {
    if (!authReady || !user || isDemoMode) return;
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
  }, [authReady, user, isDemoMode]);

  useEffect(() => {
    if (!authReady || !uid || !profileReady || isDemoMode) return;
    setIsLoadingData(true);
    setIsLoadingAssets(true);
    setIsLoadingTargets(true);
    setIsLoadingDebts(true);
    setIsLoadingReceivables(true);
    setIsLoadingTransfers(true);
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
            wallet: isWalletKey(d.wallet) ? d.wallet : 'bank',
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
            imbalHasil: Number(d.imbalHasil) || 0,
            imbalHasilPct: Number(d.imbalHasilPct) || 0,
            imbalHasilTipe: normalizeAssetReturnType(d.imbalHasilTipe),
            imbalHasilPeriode: normalizeAssetReturnPeriod(d.imbalHasilPeriode),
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

    const transferPath = `users/${uid}/walletTransfers`;
    const transferQuery = query(
      collection(db, 'users', uid, 'walletTransfers'),
      where('ownerId', '==', uid),
      limit(TRANSFERS_LIMIT),
    );
    const unsubTransfers = onSnapshot(
      transferQuery,
      (snapshot) => {
        const list: WalletTransferRecord[] = [];
        for (const docSnap of snapshot.docs) {
          const d = docSnap.data();
          const fromWallet = d.fromWallet === 'cash' ? 'cash' : 'bank';
          const toWallet = d.toWallet === 'cash' ? 'cash' : 'bank';
          if (fromWallet === toWallet) continue;
          list.push({
            id: docSnap.id,
            ownerId: String(d.ownerId || uid),
            sheet: d.sheet === 'kasUsaha' ? 'kasUsaha' : 'kasKeluarga',
            tanggal: String(d.tanggal || ''),
            fromWallet,
            toWallet,
            amount: Number(d.amount) || 0,
            keterangan: String(d.keterangan || ''),
            createdAtMs: toMillis(d.createdAt),
            updatedAtMs: toMillis(d.updatedAt),
          });
        }
        setWalletTransfers(list);
        setIsLoadingTransfers(false);
      },
      (error) => {
        setIsLoadingTransfers(false);
        setSyncError(getFriendlyFirestoreMessage(error));
        try {
          handleFirestoreError(error, OperationType.LIST, transferPath);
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
      unsubTransfers();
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

  const handleEnterDemo = () => {
    setAuthError('');
    setDemoModeActive(true);
    setIsDemoMode(true);
    setProfileReady(true);
    setSyncError('');
    setActiveTab('home');
    applyDemoStore(loadDemoStore());
    showToast('Masuk ke Mode Demo dengan contoh data lokal browser.');
  };

  const handleResetDemoData = () => {
    const fresh = createSeedDemoStore();
    saveDemoStore(fresh);
    applyDemoStore(fresh);
    showToast('Data contoh Mode Demo berhasil direset.');
  };

  const handleSignOut = async () => {
    setShowAccountModal(false);
    if (isDemoMode) {
      clearDemoStore();
      setIsDemoMode(false);
      setProfileReady(false);
      setTransactions([]);
      setAssets([]);
      setTargets([]);
      setDebts([]);
      setReceivables([]);
      setWalletTransfers([]);
      setAllocation(DEFAULT_ALLOCATION);
      setSyncError('');
      setActiveTab('home');
      showToast('Anda keluar dari Mode Demo dan data lokal telah dihapus.');
      return;
    }
    await signOut(auth);
  };

  const handleDeleteAccount = async () => {
    const currentUser = auth.currentUser;
    if (!currentUser) {
      throw new Error('Sesi login tidak ditemukan. Silakan masuk ulang lalu coba lagi.');
    }

    // Re-authenticate upfront if sign-in is older than 4 minutes so no data is wiped on cancel
    const lastSignInMs = currentUser.metadata.lastSignInTime
      ? Date.parse(currentUser.metadata.lastSignInTime)
      : 0;
    if (!lastSignInMs || Date.now() - lastSignInMs > 4 * 60 * 1000) {
      try {
        await reauthenticateWithPopup(currentUser, googleProvider);
      } catch (reauthErr) {
        const code =
          reauthErr && typeof reauthErr === 'object' && 'code' in reauthErr
            ? String((reauthErr as { code: unknown }).code)
            : '';
        if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
          throw new Error('Verifikasi ulang akun Google dibatalkan. Tidak ada data yang dihapus.');
        }
        if (code === 'auth/popup-blocked') {
          throw new Error(
            'Jendela verifikasi diblokir browser. Izinkan pop-up untuk situs ini lalu coba lagi.',
          );
        }
        throw new Error('Gagal memverifikasi ulang akun Google. Silakan coba lagi.');
      }
    }

    try {
      await deleteAllUserData(currentUser.uid);
    } catch (err) {
      throw new Error(getFriendlyFirestoreMessage(err));
    }

    try {
      await deleteUser(currentUser);
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code: unknown }).code)
          : '';
      if (code === 'auth/requires-recent-login') {
        await reauthenticateWithPopup(currentUser, googleProvider);
        await deleteUser(currentUser);
      } else {
        throw new Error(
          'Seluruh data di cloud sudah dihapus, namun gagal menghapus sesi login. Silakan coba tekan hapus sekali lagi.',
        );
      }
    }

    try {
      window.localStorage.removeItem('buku_kas_hide_total_wealth');
    } catch {
      // ignore storage errors
    }

    clearDemoStore();
    setIsDemoMode(false);
    setShowDeleteAccountModal(false);
    setShowAccountModal(false);
    setActiveTab('home');
    showToast('Akun dan seluruh data Anda telah dihapus permanen.');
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
    () => computeWalletBalances(kasKeluargaRaw, walletTransfers, 'kasKeluarga'),
    [kasKeluargaRaw, walletTransfers],
  );
  const totalKeluargaSaldo = walletBalances.bankSaldo + walletBalances.cashSaldo;
  const totalKeluargaCount = walletBalances.bankCount + walletBalances.cashCount;

  const usahaWalletBalances = useMemo(
    () => computeWalletBalances(kasUsahaRaw, walletTransfers, 'kasUsaha'),
    [kasUsahaRaw, walletTransfers],
  );
  const usahaSaldo = usahaWalletBalances.bankSaldo + usahaWalletBalances.cashSaldo;
  const usahaTotalCount = usahaWalletBalances.bankCount + usahaWalletBalances.cashCount;

  const jumpToOverallRecap = () => {
    setActiveTab('home');
    window.setTimeout(() => {
      const targetEl = document.getElementById('rekapKeseluruhan');
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 60);
  };

  const meta = SHEET_META[activeSheet];
  const currentSaldo = activeRows.length > 0 ? activeRows[activeRows.length - 1].saldo : 0;

  const handleSaveTransactions = async (inputs: TransactionInput[]) => {
    if (inputs.length === 0) return;
    if (isDemoMode) {
      applyDemoStore(demoCreateTransactions(getCurrentDemoStore(), inputs));
      const targetLabel = SHEET_META[inputs[0].sheet].label;
      showToast(
        inputs.length > 1
          ? `2 catatan demo berhasil disimpan ke ${targetLabel}.`
          : `Catatan demo berhasil disimpan ke ${targetLabel}.`,
      );
      return;
    }
    if (!uid) throw new Error('Sesi login tidak ditemukan.');
    if (!profileReady) throw new Error('Profil akun masih disiapkan. Silakan coba sesaat lagi.');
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
    if (isDemoMode) {
      applyDemoStore(demoUpdateTransaction(getCurrentDemoStore(), txId, input));
      showToast('Perubahan transaksi demo berhasil disimpan.');
      return;
    }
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
    if (isDemoMode) {
      applyDemoStore(demoDeleteTransaction(getCurrentDemoStore(), tx.id));
      showToast('Transaksi demo berhasil dihapus.');
      return;
    }
    if (!uid) throw new Error('Sesi login tidak ditemukan.');
    try {
      await deleteTransaction(uid, tx.id);
      showToast('Transaksi berhasil dihapus.');
    } catch (err) {
      throw new Error(getFriendlyFirestoreMessage(err));
    }
  };

  const handleSaveAllocation = async (next: AllocationRatios) => {
    if (isDemoMode) {
      applyDemoStore(demoSaveAllocation(getCurrentDemoStore(), next));
      showToast(
        `Persentase diperbarui ke ${next.donatesPct}/${next.investsPct}/${next.wantsPct}/${next.needsPct}.`,
      );
      return;
    }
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
    if (isDemoMode) {
      applyDemoStore(demoCreateAsset(getCurrentDemoStore(), input));
      showToast('Aset demo berhasil ditambahkan ke Neraca Aset.');
      return;
    }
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
    if (isDemoMode) {
      applyDemoStore(demoUpdateAsset(getCurrentDemoStore(), assetId, input));
      showToast('Perubahan data aset demo berhasil disimpan.');
      return;
    }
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
    if (isDemoMode) {
      applyDemoStore(demoDeleteAsset(getCurrentDemoStore(), asset.id));
      showToast('Data aset demo berhasil dihapus.');
      return;
    }
    if (!uid) throw new Error('Sesi login tidak ditemukan.');
    try {
      await deleteAsset(uid, asset.id);
      showToast('Data aset berhasil dihapus.');
    } catch (err) {
      throw new Error(getFriendlyFirestoreMessage(err));
    }
  };

  const handleSaveTarget = async (input: TargetInput) => {
    if (isDemoMode) {
      applyDemoStore(demoCreateTarget(getCurrentDemoStore(), input));
      showToast('Target demo berhasil ditambahkan.');
      return;
    }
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
    if (isDemoMode) {
      applyDemoStore(demoUpdateTarget(getCurrentDemoStore(), targetId, input));
      showToast('Perubahan data target demo berhasil disimpan.');
      return;
    }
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
    if (isDemoMode) {
      applyDemoStore(demoDeleteTarget(getCurrentDemoStore(), target.id));
      showToast('Data target demo berhasil dihapus.');
      return;
    }
    if (!uid) throw new Error('Sesi login tidak ditemukan.');
    try {
      await deleteTarget(uid, target.id);
      showToast('Data target berhasil dihapus.');
    } catch (err) {
      throw new Error(getFriendlyFirestoreMessage(err));
    }
  };

  const handleSaveDebt = async (input: DebtInput) => {
    if (isDemoMode) {
      applyDemoStore(demoCreateDebt(getCurrentDemoStore(), input));
      showToast('Catatan utang demo berhasil ditambahkan.');
      return;
    }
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
    if (isDemoMode) {
      applyDemoStore(demoUpdateDebt(getCurrentDemoStore(), debtId, input));
      showToast('Perubahan data utang demo berhasil disimpan.');
      return;
    }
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
    if (isDemoMode) {
      applyDemoStore(demoToggleDebtStatus(getCurrentDemoStore(), debt.id, nextStatus));
      showToast(
        nextStatus === 'lunas'
          ? `Utang "${debt.namaUtang}" ditandai Lunas.`
          : `Utang "${debt.namaUtang}" diubah menjadi Belum Lunas.`,
      );
      return;
    }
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
    if (isDemoMode) {
      applyDemoStore(demoDeleteDebt(getCurrentDemoStore(), debt.id));
      showToast('Data utang demo berhasil dihapus.');
      return;
    }
    if (!uid) throw new Error('Sesi login tidak ditemukan.');
    try {
      await deleteDebt(uid, debt.id);
      showToast('Data utang berhasil dihapus.');
    } catch (err) {
      throw new Error(getFriendlyFirestoreMessage(err));
    }
  };

  const handleSaveReceivable = async (input: ReceivableInput) => {
    if (isDemoMode) {
      applyDemoStore(demoCreateReceivable(getCurrentDemoStore(), input));
      showToast('Catatan piutang demo berhasil ditambahkan.');
      return;
    }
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
    if (isDemoMode) {
      applyDemoStore(demoUpdateReceivable(getCurrentDemoStore(), receivableId, input));
      showToast('Perubahan data piutang demo berhasil disimpan.');
      return;
    }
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
    if (isDemoMode) {
      applyDemoStore(
        demoToggleReceivableStatus(getCurrentDemoStore(), receivable.id, nextStatus),
      );
      showToast(
        nextStatus === 'lunas'
          ? `Piutang "${receivable.namaPeminjam}" ditandai Lunas.`
          : `Piutang "${receivable.namaPeminjam}" diubah menjadi Belum Lunas.`,
      );
      return;
    }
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
    if (isDemoMode) {
      applyDemoStore(demoDeleteReceivable(getCurrentDemoStore(), receivable.id));
      showToast('Data piutang demo berhasil dihapus.');
      return;
    }
    if (!uid) throw new Error('Sesi login tidak ditemukan.');
    try {
      await deleteReceivable(uid, receivable.id);
      showToast('Data piutang berhasil dihapus.');
    } catch (err) {
      throw new Error(getFriendlyFirestoreMessage(err));
    }
  };

  const handleCreateWalletTransfer = async (input: WalletTransferInput) => {
    const scope = input.sheet === 'kasUsaha' ? 'Usaha' : 'Keluarga';
    const dirLabel =
      input.fromWallet === 'bank'
        ? `Saldo Bank ${scope} → Saldo Cash ${scope}`
        : `Saldo Cash ${scope} → Saldo Bank ${scope}`;
    if (isDemoMode) {
      applyDemoStore(demoCreateWalletTransfer(getCurrentDemoStore(), input));
      showToast(`Pindah saldo (${dirLabel}) berhasil disimpan di Mode Demo.`);
      return;
    }
    if (!uid) throw new Error('Sesi login tidak ditemukan.');
    if (!profileReady) throw new Error('Profil akun masih disiapkan. Silakan coba sesaat lagi.');
    try {
      await createWalletTransfer(uid, input);
      showToast(`Pindah saldo (${dirLabel}) berhasil disimpan.`);
    } catch (err) {
      throw new Error(getFriendlyFirestoreMessage(err));
    }
  };

  const handleDeleteWalletTransfer = async (transferId: string) => {
    if (isDemoMode) {
      applyDemoStore(demoDeleteWalletTransfer(getCurrentDemoStore(), transferId));
      showToast('Riwayat pindah saldo demo berhasil dihapus.');
      return;
    }
    if (!uid) throw new Error('Sesi login tidak ditemukan.');
    try {
      await deleteWalletTransfer(uid, transferId);
      showToast('Riwayat pindah saldo berhasil dihapus.');
    } catch (err) {
      showToast(getFriendlyFirestoreMessage(err), 'error');
    }
  };

  const handleImportBackup = async (
    payload: BackupPayloadV1,
    mode: 'merge' | 'replace',
  ) => {
    if (isDemoMode) {
      const { nextStore, result } = demoImportBackup(getCurrentDemoStore(), payload, mode);
      applyDemoStore(nextStore);
      const extras: string[] = [];
      if (result.importedAssets > 0) extras.push(`${result.importedAssets} aset`);
      if (result.importedTargets > 0) extras.push(`${result.importedTargets} target`);
      if (result.importedDebts > 0) extras.push(`${result.importedDebts} utang`);
      if (result.importedReceivables > 0) extras.push(`${result.importedReceivables} piutang`);
      if (result.importedTransfers > 0) extras.push(`${result.importedTransfers} pindah saldo`);
      showToast(
        extras.length > 0
          ? `${result.imported} transaksi dan ${extras.join(', ')} berhasil diimpor ke Mode Demo.`
          : `${result.imported} transaksi berhasil diimpor ke Mode Demo.`,
      );
      return result;
    }
    if (!uid) throw new Error('Sesi login tidak ditemukan.');
    if (!profileReady) throw new Error('Profil akun masih disiapkan. Silakan coba sesaat lagi.');
    try {
      const result = await importBackupBatch(uid, payload, mode);
      const extras: string[] = [];
      if (result.importedAssets > 0) extras.push(`${result.importedAssets} aset`);
      if (result.importedTargets > 0) extras.push(`${result.importedTargets} target`);
      if (result.importedDebts > 0) extras.push(`${result.importedDebts} utang`);
      if (result.importedReceivables > 0) extras.push(`${result.importedReceivables} piutang`);
      if (result.importedTransfers > 0) extras.push(`${result.importedTransfers} pindah saldo`);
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

  if (!user && !isDemoMode) {
    return (
      <LoginView
        onSignIn={handleSignIn}
        onEnterDemo={handleEnterDemo}
        isSigningIn={isSigningIn}
        errorMessage={authError}
      />
    );
  }

  const displayName = isDemoMode
    ? 'Mode Demo / Tamu'
    : user?.displayName || user?.email || 'Pengguna';
  const userEmail = isDemoMode ? null : user?.email ?? null;

  return (
    <div className="min-h-screen flex flex-col bg-[#faf7f5]">
      {/* Maroon luxury top bar with subtle champagne gold hairline */}
      <header ref={headerRef} className="bg-[#58111e] border-b-2 border-[#c9a86a] shadow-xs">
        <div className="max-w-[1040px] mx-auto px-4 sm:px-6 py-3 sm:py-3.5 flex items-center justify-between gap-2.5 sm:gap-8">
          <div className="flex flex-col min-w-0">
            <h1 className="text-[15.5px] sm:text-lg font-bold tracking-tight text-white leading-tight whitespace-nowrap truncate">
              Buku Kas Usaha &amp; Keluarga
            </h1>
            <button
              type="button"
              onClick={() => setShowAccountModal(true)}
              className="md:hidden text-left text-[12px] text-[#f3e9df]/90 hover:text-white leading-snug truncate mt-0.5 inline-flex items-center gap-1 cursor-pointer focus-visible:outline-none focus-visible:underline"
              title="Buka profil & pengaturan akun"
            >
              <UserRound className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span className="truncate">{displayName}</span>
            </button>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0 min-w-0">
            <button
              type="button"
              onClick={() => setShowAccountModal(true)}
              className="hidden md:inline-flex items-center gap-1.5 h-9 px-2.5 rounded-lg text-sm text-[#f3e9df] hover:bg-white/10 hover:text-white max-w-[240px] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#c9a86a]/50"
              title="Profil & Pengaturan Akun"
            >
              <UserRound className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{displayName}</span>
            </button>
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

      {/* Single-row tab bar that locks to the top edge on scroll across all mobile browsers & PWAs */}
      <div ref={tabBarPlaceholderRef} className="w-full shrink-0">
        <div
          ref={tabBarRef}
          className={`w-full bg-[#faf7f5]/95 backdrop-blur-sm border-b border-[#e7dfd8] transition-shadow ${
            isTabBarFixed
              ? 'fixed top-0 left-0 right-0 z-30 shadow-sm pt-[env(safe-area-inset-top)]'
              : 'relative z-20'
          }`}
        >
          <div className="max-w-[1040px] mx-auto px-3 sm:px-6 py-2 sm:py-2.5">
            <nav
              ref={navRef}
              role="tablist"
              aria-label="Pilih Home, Buku Kas, Neraca Aset, Target, Utang, dan Piutang"
              className="relative flex flex-nowrap items-center gap-1 overflow-x-auto no-scrollbar lg:grid lg:grid-cols-7 lg:overflow-visible lg:gap-1.5 p-1 sm:p-1.5 bg-[#f2ebe5] border border-[#e7dfd8] rounded-[10px] shadow-xs"
            >
              {(
                [
                  { key: 'home', id: 'tabHome', label: 'Home' },
                  { key: 'kasKeluarga', id: 'tabKeluarga', label: 'Kas Keluarga' },
                  { key: 'kasUsaha', id: 'tabUsaha', label: 'Kas Usaha' },
                  { key: 'neracaAset', id: 'tabNeracaAset', label: 'Neraca Aset' },
                  { key: 'target', id: 'tabTarget', label: 'Target' },
                  { key: 'utang', id: 'tabUtang', label: 'Utang' },
                  { key: 'piutang', id: 'tabPiutang', label: 'Piutang' },
                ] as const
              ).map((tab, idx, arr) => {
                const selected = activeTab === tab.key;
                const isHome = tab.key === 'home';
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
                    className={`shrink-0 lg:shrink lg:min-w-0 h-10 sm:h-[42px] px-3 sm:px-3.5 lg:px-2.5 rounded-[7px] border text-[13px] sm:text-[13.5px] font-semibold whitespace-nowrap inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#6b1122]/25 ${
                      selected
                        ? 'bg-white text-[#58111e] border-[#dfd4cb] shadow-xs'
                        : 'bg-transparent text-[#5c4f50] border-transparent hover:text-[#1f1718]'
                    }`}
                  >
                    {isHome && <Home className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                    <span className="truncate">{tab.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      </div>

      <main className="w-full max-w-[1040px] mx-auto px-4 sm:px-6 pt-4 sm:pt-5 pb-14 flex flex-col gap-5 overflow-x-clip">
        {isDemoMode && (
          <div
            role="status"
            className="px-4 py-3 rounded-lg border border-[#e3d2b0] bg-[#fbf6ec] text-[#6d4f1d] text-[13px] sm:text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
          >
            <span className="leading-snug">
              Anda sedang berada di <strong>Mode Demo / Tanpa Login</strong>. Data tersimpan lokal di
              browser ini dengan contoh transaksi awal.
            </span>
            <button
              type="button"
              onClick={handleSignIn}
              disabled={isSigningIn}
              className="h-9 px-3.5 rounded-lg bg-[#6b1122] text-white text-[13px] font-semibold hover:bg-[#4f0c19] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              {isSigningIn ? 'Membuka...' : 'Masuk dengan Google'}
            </button>
          </div>
        )}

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
            activeTab === 'home'
              ? 'tabHome'
              : activeTab === 'kasKeluarga'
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
        {activeTab === 'home' ? (
          <HomePanel
            bankSaldo={walletBalances.bankSaldo}
            bankCount={walletBalances.bankCount}
            cashSaldo={walletBalances.cashSaldo}
            cashCount={walletBalances.cashCount}
            usahaSaldo={usahaSaldo}
            usahaCount={usahaTotalCount}
            usahaBankSaldo={usahaWalletBalances.bankSaldo}
            usahaBankCount={usahaWalletBalances.bankCount}
            usahaCashSaldo={usahaWalletBalances.cashSaldo}
            usahaCashCount={usahaWalletBalances.cashCount}
            assets={assets}
            targets={targets}
            debts={debts}
            receivables={receivables}
            isLoading={
              isLoadingData ||
              isLoadingAssets ||
              isLoadingTargets ||
              isLoadingDebts ||
              isLoadingReceivables ||
              (!profileReady && !syncError)
            }
            hideTotalWealth={hideTotalWealth}
            onToggleHideTotalWealth={toggleHideTotalWealth}
            onNavigateTab={setActiveTab}
            onOpenBackup={() => setShowBackupModal(true)}
            isDemoMode={isDemoMode}
            onOpenDeleteAccount={() => setShowDeleteAccountModal(true)}
            onExitDemo={handleSignOut}
          />
        ) : activeTab === 'neracaAset' ? (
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
        {(() => {
          const isUsaha = activeSheet === 'kasUsaha';
          const activeWallets = isUsaha ? usahaWalletBalances : walletBalances;
          const activeTotalSaldo = isUsaha ? usahaSaldo : totalKeluargaSaldo;
          const activeTotalCount = isUsaha ? usahaTotalCount : totalKeluargaCount;
          const scopeLabel = isUsaha ? 'Usaha' : 'Keluarga';

          return (
            <>
              <section
                aria-label={`Ringkasan Saldo ${scopeLabel}`}
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4"
              >
                <div className="sm:col-span-2 lg:col-span-1 bg-[#58111e] border border-[#58111e] rounded-[10px] px-5 sm:px-6 py-4.5 sm:py-5.5 flex items-end justify-between gap-4 flex-wrap">
                  <div className="flex flex-col gap-1.5 min-w-0">
                    <span className="text-[13px] font-medium text-[#ead8b6]">
                      Total Saldo {scopeLabel}
                    </span>
                    {isLoadingData || (!profileReady && !syncError) ? (
                      <div className="h-8 w-40 max-w-full rounded-md bg-white/15 animate-pulse" />
                    ) : (
                      <div
                        aria-live="polite"
                        className={`font-mono tabular-nums text-[clamp(21px,2.2vw,27px)] font-semibold tracking-tight leading-tight break-words ${
                          activeTotalSaldo < 0 ? 'text-[#fecaca]' : 'text-white'
                        }`}
                      >
                        {formatRupiah(activeTotalSaldo)}
                      </div>
                    )}
                  </div>
                  <span className="text-[13px] text-[#e7d6d9] whitespace-nowrap tabular-nums">
                    {isLoadingData || (!profileReady && !syncError)
                      ? 'Memuat...'
                      : `${activeTotalCount} transaksi`}
                  </span>
                </div>

                <div className="bg-white border border-[#e7dfd8] rounded-[10px] px-5 sm:px-6 py-4.5 sm:py-5.5 flex items-end justify-between gap-4 flex-wrap">
                  <div className="flex flex-col gap-1.5 min-w-0">
                    <span className="text-[13px] font-medium text-[#7a6c6d]">
                      Saldo Bank {scopeLabel}
                    </span>
                    {isLoadingData || (!profileReady && !syncError) ? (
                      <div className="skeleton-bar h-8 w-40 max-w-full rounded-md" />
                    ) : (
                      <div
                        aria-live="polite"
                        className={`font-mono tabular-nums text-[clamp(21px,2.2vw,27px)] font-semibold tracking-tight leading-tight break-words ${
                          activeWallets.bankSaldo < 0 ? 'text-[#c81e1e]' : 'text-[#1f1718]'
                        }`}
                      >
                        {formatRupiah(activeWallets.bankSaldo)}
                      </div>
                    )}
                  </div>
                  <span className="text-[13px] text-[#7a6c6d] whitespace-nowrap tabular-nums">
                    {isLoadingData || (!profileReady && !syncError)
                      ? 'Memuat...'
                      : `${activeWallets.bankCount} transaksi`}
                  </span>
                </div>

                <div className="bg-white border border-[#e7dfd8] rounded-[10px] px-5 sm:px-6 py-4.5 sm:py-5.5 flex items-end justify-between gap-4 flex-wrap">
                  <div className="flex flex-col gap-1.5 min-w-0">
                    <span className="text-[13px] font-medium text-[#7a6c6d]">
                      Saldo Cash {scopeLabel}
                    </span>
                    {isLoadingData || (!profileReady && !syncError) ? (
                      <div className="skeleton-bar h-8 w-40 max-w-full rounded-md" />
                    ) : (
                      <div
                        aria-live="polite"
                        className={`font-mono tabular-nums text-[clamp(21px,2.2vw,27px)] font-semibold tracking-tight leading-tight break-words ${
                          activeWallets.cashSaldo < 0 ? 'text-[#c81e1e]' : 'text-[#1f1718]'
                        }`}
                      >
                        {formatRupiah(activeWallets.cashSaldo)}
                      </div>
                    )}
                  </div>
                  <span className="text-[13px] text-[#7a6c6d] whitespace-nowrap tabular-nums">
                    {isLoadingData || (!profileReady && !syncError)
                      ? 'Memuat...'
                      : `${activeWallets.cashCount} transaksi`}
                  </span>
                </div>
              </section>

              <WalletTransferPanel
                key={activeSheet}
                sheet={activeSheet}
                bankSaldo={activeWallets.bankSaldo}
                cashSaldo={activeWallets.cashSaldo}
                transfers={walletTransfers}
                isLoading={isLoadingTransfers || (!profileReady && !syncError)}
                onCreateTransfer={handleCreateWalletTransfer}
                onDeleteTransfer={handleDeleteWalletTransfer}
              />
            </>
          );
        })()}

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
          walletTransfers={walletTransfers}
          onOpenBackup={() => setShowBackupModal(true)}
        />
          </>
        )}
        </div>

        {activeTab !== 'home' && (
          <footer className="pt-2 border-t border-[#e7dfd8] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-[13px] text-[#7a6c6d]">
              Lihat gabungan seluruh saldo, aset, target, utang, dan piutang di satu halaman.
            </p>
            <button
              type="button"
              onClick={jumpToOverallRecap}
              className="h-10 px-4 w-full sm:w-auto rounded-lg border border-[#6b1122] bg-white text-[#6b1122] text-[13.5px] font-semibold hover:bg-[#faf1f3] hover:border-[#4f0c19] hover:text-[#4f0c19] inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#c9a86a]/50"
            >
              <ClipboardList className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Rekap Keseluruhan</span>
            </button>
          </footer>
        )}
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
        walletTransfers={walletTransfers}
        allocation={allocation}
        onClose={() => setShowBackupModal(false)}
        onImport={handleImportBackup}
      />

      <AccountModal
        open={showAccountModal}
        isDemoMode={isDemoMode}
        displayName={displayName}
        email={userEmail}
        onClose={() => setShowAccountModal(false)}
        onOpenBackup={() => setShowBackupModal(true)}
        onOpenDeleteAccount={() => setShowDeleteAccountModal(true)}
        onSignOut={handleSignOut}
        onGoogleSignInFromDemo={handleSignIn}
        onResetDemoData={handleResetDemoData}
      />

      <DeleteAccountModal
        open={showDeleteAccountModal}
        displayName={displayName}
        email={userEmail}
        onClose={() => setShowDeleteAccountModal(false)}
        onOpenBackup={() => setShowBackupModal(true)}
        onConfirmDelete={handleDeleteAccount}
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
