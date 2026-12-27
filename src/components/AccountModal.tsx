import { useEffect } from 'react';
import {
  Archive,
  LogIn,
  LogOut,
  RotateCcw,
  ShieldCheck,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';

interface AccountModalProps {
  open: boolean;
  isDemoMode: boolean;
  displayName: string;
  email: string | null;
  onClose: () => void;
  onOpenBackup: () => void;
  onOpenDeleteAccount: () => void;
  onSignOut: () => void;
  onGoogleSignInFromDemo: () => void;
  onResetDemoData: () => void;
}

export function AccountModal({
  open,
  isDemoMode,
  displayName,
  email,
  onClose,
  onOpenBackup,
  onOpenDeleteAccount,
  onSignOut,
  onGoogleSignInFromDemo,
  onResetDemoData,
}: AccountModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="accountSettingsHeading"
      className="fixed inset-0 z-50 bg-[#2b0b12]/45 flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md bg-white border border-[#e7dfd8] rounded-[12px] shadow-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#e7dfd8] flex items-center justify-between gap-3">
          <h2
            id="accountSettingsHeading"
            className="text-[15.5px] font-semibold text-[#1f1718]"
          >
            Profil &amp; Pengaturan Akun
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pengaturan akun"
            className="w-8 h-8 rounded-lg text-[#5c4f50] hover:bg-[#f4eee9] inline-flex items-center justify-center cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 flex flex-col gap-4">
          <div className="flex items-center gap-3.5 bg-[#faf7f5] border border-[#e7dfd8] rounded-lg px-4 py-3">
            <div className="w-10 h-10 rounded-full bg-[#58111e] text-[#f3e9df] flex items-center justify-center shrink-0">
              <UserRound className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[#1f1718] truncate">
                {displayName}
              </div>
              <div className="text-[12.5px] text-[#7a6c6d] truncate">
                {isDemoMode
                  ? 'Mode Demo / Tanpa Login (penyimpanan lokal browser)'
                  : email || 'Akun Google'}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenBackup();
              }}
              className="h-10 px-4 rounded-lg border border-[#d6cbc4] bg-white text-[#3a2f30] text-sm font-medium hover:bg-[#f4eee9] inline-flex items-center gap-2.5 cursor-pointer transition-colors"
            >
              <Archive className="w-4 h-4 text-[#8f6c2f] shrink-0" aria-hidden="true" />
              <span>Cadangan &amp; Pulihkan Data</span>
            </button>

            <a
              href="/Buku-Kas-SImple/privacy.html"
              target="_blank"
              rel="noopener noreferrer"
              className="h-10 px-4 rounded-lg border border-[#d6cbc4] bg-white text-[#3a2f30] text-sm font-medium hover:bg-[#f4eee9] inline-flex items-center gap-2.5 transition-colors"
            >
              <ShieldCheck className="w-4 h-4 text-[#8f6c2f] shrink-0" aria-hidden="true" />
              <span>Kebijakan Privasi</span>
            </a>

            {isDemoMode ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onGoogleSignInFromDemo();
                  }}
                  className="h-10 px-4 rounded-lg bg-[#6b1122] text-white text-sm font-semibold hover:bg-[#4f0c19] inline-flex items-center gap-2.5 cursor-pointer transition-colors"
                >
                  <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Masuk dengan Google</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onResetDemoData();
                  }}
                  className="h-10 px-4 rounded-lg border border-[#d6cbc4] bg-white text-[#3a2f30] text-sm font-medium hover:bg-[#f4eee9] inline-flex items-center gap-2.5 cursor-pointer transition-colors"
                >
                  <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Reset Contoh Data Demo</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSignOut();
                }}
                className="h-10 px-4 rounded-lg border border-[#d6cbc4] bg-white text-[#3a2f30] text-sm font-medium hover:bg-[#f4eee9] inline-flex items-center gap-2.5 cursor-pointer transition-colors"
              >
                <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Keluar dari Akun</span>
              </button>
            )}
          </div>

          <div className="pt-4 border-t border-[#e7dfd8] space-y-2.5">
            {isDemoMode ? (
              <>
                <p className="text-[12.5px] text-[#7a6c6d] leading-snug">
                  Anda sedang mencoba mode tamu. Menghapus data demo akan mengosongkan penyimpanan
                  lokal browser dan kembali ke layar awal.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onSignOut();
                  }}
                  className="h-10 w-full px-4 rounded-lg bg-[#c81e1e] text-white text-sm font-semibold hover:bg-[#a61818] inline-flex items-center justify-center gap-2 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#c81e1e]/35"
                >
                  <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Keluar &amp; Hapus Data Demo</span>
                </button>
              </>
            ) : (
              <>
                <p className="text-[12.5px] text-[#7a6c6d] leading-snug">
                  Hapus permanen akun Anda beserta seluruh data transaksi, aset, target, utang,
                  dan piutang dari penyimpanan cloud.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenDeleteAccount();
                  }}
                  className="h-10 w-full px-4 rounded-lg bg-[#c81e1e] text-white text-sm font-semibold hover:bg-[#a61818] inline-flex items-center justify-center gap-2 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#c81e1e]/35"
                >
                  <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Hapus Akun &amp; Semua Data</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
