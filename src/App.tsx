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
import { Database, LogOut } from 'lucide-react';
import {
  AllocationRatios,
  BackupPayloadV1,
  DEFAULT_ALLOCATION,
  SHEET_META,
  SheetKey,
  TransactionInput,
  TransactionRecord,
  TransactionWithBalance,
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
  createTransaction,
  deleteTransaction,
  ensureUserProfile,
  importBackupBatch,
  saveAllocationSettings,
  updateTransaction,
} from './lib/cashbookService';
import {
  formatRupiah,
  isAllocationCategory,
  isValidAllocationRatios,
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

const TRANSACTIONS_LIMIT = 1500;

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

  const [activeSheet, setActiveSheet] = useState<SheetKey>('kasKeluarga');
  const tabRefs = useRef<Record<SheetKey, HTMLButtonElement | null>>({
    kasKeluarga: null,
    kasUsaha: null,
  });
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [allocation, setAllocation] = useState<AllocationRatios>(DEFAULT_ALLOCATION);
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [syncError, setSyncError] = useState('');

  const [showAllocationModal, setShowAllocationModal] = useState(false);
  const [showBackupModal, setShowBackupModal] = useState(false);
  const [editingTx, setEditingTx] = useState<TransactionWithBalance | null>(null);
  const [deletingTx, setDeletingTx] = useState<TransactionWithBalance | null>(null);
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

    return () => {
      unsubTx();
      unsubAlloc();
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

  const meta = SHEET_META[activeSheet];
  const currentSaldo = activeRows.length > 0 ? activeRows[activeRows.length - 1].saldo : 0;

  const handleSaveTransaction = async (input: TransactionInput) => {
    if (!uid) throw new Error('Sesi login tidak ditemukan.');
    if (!profileReady) throw new Error('Profil akun masih disiapkan. Silakan coba sesaat lagi.');
    try {
      await createTransaction(uid, input);
      showToast(`Catatan berhasil disimpan ke ${SHEET_META[input.sheet].label}.`);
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

  const handleImportBackup = async (
    payload: BackupPayloadV1,
    mode: 'merge' | 'replace',
  ) => {
    if (!uid) throw new Error('Sesi login tidak ditemukan.');
    if (!profileReady) throw new Error('Profil akun masih disiapkan. Silakan coba sesaat lagi.');
    try {
      const result = await importBackupBatch(uid, payload, mode);
      showToast(`${result.imported} transaksi berhasil diimpor.`);
      return result;
    } catch (err) {
      throw new Error(getFriendlyFirestoreMessage(err));
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#f8fafc] flex items-center justify-center px-6">
        <div className="text-sm text-slate-500">Memuat aplikasi...</div>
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
    <div className="min-h-screen flex flex-col bg-[#f8fafc]">
      {/* Clean 3-zone top bar */}
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-[1040px] mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4 sm:gap-8">
          <h1 className="text-[17px] sm:text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 truncate">
            Buku Kas Usaha &amp; Keluarga
          </h1>

          <div className="hidden md:flex items-center gap-6 text-sm text-slate-600 min-w-0">
            <span className="truncate max-w-[240px]" title={displayName}>
              {displayName}
            </span>
            <button
              type="button"
              onClick={() => setShowBackupModal(true)}
              className="hover:text-slate-900 transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Database className="w-4 h-4" aria-hidden="true" />
              <span>Cadangan JSON</span>
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowBackupModal(true)}
              aria-label="Cadangan JSON"
              className="md:hidden h-9 px-3 rounded-lg border border-slate-300 bg-white text-slate-700 text-[13px] font-medium hover:bg-slate-100 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Database className="w-3.5 h-3.5" aria-hidden="true" />
              <span>JSON</span>
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="h-9 px-3.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-[13px] font-medium hover:bg-slate-100 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </header>

      <main className="w-full max-w-[1040px] mx-auto px-4 sm:px-6 pt-5 pb-14 flex flex-col gap-5">
        {syncError && (
          <div
            role="alert"
            className="px-4 py-3 rounded-lg border border-[#fecaca] bg-[#fef2f2] text-[#991b1b] text-sm"
          >
            {syncError}
          </div>
        )}

        {/* Segmented tabs: Kas Keluarga | Kas Usaha */}
        <nav
          role="tablist"
          aria-label="Pilih Buku Kas"
          className="grid grid-cols-2 gap-1.5 p-1.5 bg-[#f1f5f9] border border-slate-200 rounded-[10px]"
        >
          {(['kasKeluarga', 'kasUsaha'] as const).map((key, idx, arr) => {
            const selected = activeSheet === key;
            const tabId = key === 'kasKeluarga' ? 'tabKeluarga' : 'tabUsaha';
            return (
              <button
                key={key}
                ref={(el) => {
                  tabRefs.current[key] = el;
                }}
                id={tabId}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls="workspacePanel"
                onClick={() => setActiveSheet(key)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                    e.preventDefault();
                    const nextKey = arr[idx === 0 ? 1 : 0];
                    setActiveSheet(nextKey);
                    tabRefs.current[nextKey]?.focus();
                  }
                }}
                className={`h-11 sm:h-[42px] px-4 rounded-[7px] border text-[13.5px] sm:text-sm font-semibold whitespace-nowrap inline-flex items-center justify-center cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#0f766e]/20 ${
                  selected
                    ? 'bg-white text-slate-900 border-slate-200 shadow-xs'
                    : 'bg-transparent text-slate-600 border-transparent hover:text-slate-900'
                }`}
              >
                {SHEET_META[key].label}
              </button>
            );
          })}
        </nav>

        <div
          id="workspacePanel"
          role="tabpanel"
          aria-labelledby={activeSheet === 'kasKeluarga' ? 'tabKeluarga' : 'tabUsaha'}
          className="flex flex-col gap-5"
        >
        {/* Active Balance Panel */}
        <section
          aria-label="Ringkasan Saldo"
          className="bg-white border border-slate-200 rounded-[10px] px-5 sm:px-6 py-4.5 sm:py-5.5 flex items-end justify-between gap-4 flex-wrap"
        >
          <div className="flex flex-col gap-1.5 min-w-0">
            <span className="text-[13px] font-medium text-slate-500">
              {meta.saldoLabel}
            </span>
            {isLoadingData || (!profileReady && !syncError) ? (
              <div className="skeleton-bar h-9 w-52 max-w-full rounded-md" />
            ) : (
              <div
                aria-live="polite"
                className={`font-mono tabular-nums text-[clamp(26px,3.2vw,34px)] font-semibold tracking-tight leading-tight break-words ${
                  currentSaldo < 0 ? 'text-[#b91c1c]' : 'text-slate-900'
                }`}
              >
                {formatRupiah(currentSaldo)}
              </div>
            )}
          </div>
          <span className="text-[13px] text-slate-500 whitespace-nowrap tabular-nums">
            {isLoadingData || (!profileReady && !syncError)
              ? 'Memuat...'
              : `${activeRows.length} transaksi`}
          </span>
        </section>

        <EntryForm
          activeSheet={activeSheet}
          keluarRows={kasKeluargaRaw}
          allocation={allocation}
          onSaveTransaction={handleSaveTransaction}
          onOpenAllocationModal={() => setShowAllocationModal(true)}
        />

        <TransactionTable
          activeSheet={activeSheet}
          rows={activeRows}
          isLoading={isLoadingData || (!profileReady && !syncError)}
          onEdit={(tx) => setEditingTx(tx)}
          onDelete={(tx) => setDeletingTx(tx)}
        />

        <RecapPdfPanel activeSheet={activeSheet} rows={activeRows} />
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

      <BackupModal
        open={showBackupModal}
        transactions={transactions}
        allocation={allocation}
        onClose={() => setShowBackupModal(false)}
        onImport={handleImportBackup}
      />

      {/* Toast notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-lg border text-sm font-medium shadow-sm ${
            toast.type === 'error'
              ? 'bg-[#fef2f2] border-[#fecaca] text-[#991b1b]'
              : 'bg-slate-900 border-slate-800 text-white'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
