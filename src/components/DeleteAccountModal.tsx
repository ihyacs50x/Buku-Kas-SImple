import { useEffect, useState } from 'react';
import { AlertTriangle, Archive, Trash2, X } from 'lucide-react';

interface DeleteAccountModalProps {
  open: boolean;
  displayName: string;
  email: string | null;
  onClose: () => void;
  onOpenBackup: () => void;
  onConfirmDelete: () => Promise<void>;
}

export function DeleteAccountModal({
  open,
  displayName,
  email,
  onClose,
  onOpenBackup,
  onConfirmDelete,
}: DeleteAccountModalProps) {
  const [confirmed, setConfirmed] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorText, setErrorText] = useState('');

  useEffect(() => {
    if (open) {
      setConfirmed(false);
      setIsDeleting(false);
      setErrorText('');
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isDeleting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, isDeleting, onClose]);

  if (!open) return null;

  const handleConfirm = async () => {
    if (!confirmed || isDeleting) return;
    setIsDeleting(true);
    setErrorText('');
    try {
      await onConfirmDelete();
    } catch (err) {
      setErrorText(
        err instanceof Error
          ? err.message
          : 'Gagal menghapus akun dan data. Silakan coba kembali.',
      );
      setIsDeleting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="deleteAccountHeading"
      className="fixed inset-0 z-50 bg-[#2b0b12]/50 flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isDeleting) onClose();
      }}
    >
      <div className="w-full max-w-md bg-white border border-[#e7dfd8] rounded-[12px] shadow-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#fecaca] bg-[#fef2f2] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <AlertTriangle className="w-5 h-5 text-[#c81e1e] shrink-0" aria-hidden="true" />
            <h2
              id="deleteAccountHeading"
              className="text-[15.5px] font-semibold text-[#991b1b] truncate"
            >
              Hapus Akun &amp; Semua Data
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isDeleting}
            aria-label="Tutup dialog"
            className="w-8 h-8 rounded-lg text-[#991b1b] hover:bg-[#fee2e2] disabled:opacity-50 inline-flex items-center justify-center cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 flex flex-col gap-4">
          <p className="text-sm text-[#3a2f30] leading-relaxed">
            Tindakan ini bersifat <strong className="text-[#991b1b]">permanen</strong> dan tidak
            dapat dibatalkan. Seluruh data cloud milik{' '}
            <strong className="text-[#1f1718]">{displayName}</strong>
            {email ? ` (${email})` : ''} akan dihapus seluruhnya:
          </p>

          <ul className="text-[13.5px] text-[#5c4f50] bg-[#faf7f5] border border-[#e7dfd8] rounded-lg px-4 py-3 space-y-1 list-disc list-inside">
            <li>Semua transaksi Kas Keluarga &amp; Kas Usaha</li>
            <li>Data Neraca Aset, Target, Utang, dan Piutang</li>
            <li>Pengaturan alokasi 10/20/30/40 &amp; profil akun</li>
            <li>Akses akun autentikasi Google di aplikasi ini</li>
          </ul>

          <button
            type="button"
            disabled={isDeleting}
            onClick={() => {
              onClose();
              onOpenBackup();
            }}
            className="h-10 px-3.5 rounded-lg border border-[#d6cbc4] bg-white text-[#3a2f30] text-[13px] font-medium hover:bg-[#f4eee9] disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <Archive className="w-4 h-4 text-[#8f6c2f] shrink-0" aria-hidden="true" />
            <span>Simpan Cadangan Data Dulu</span>
          </button>

          <label className="flex items-start gap-2.5 text-[13px] text-[#3a2f30] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={confirmed}
              disabled={isDeleting}
              onChange={(e) => {
                setConfirmed(e.target.checked);
                setErrorText('');
              }}
              className="mt-0.5 w-4 h-4 accent-[#c81e1e] shrink-0"
            />
            <span>
              Saya mengerti bahwa penghapusan akun dan seluruh data ini bersifat permanen dan tidak
              dapat dipulihkan.
            </span>
          </label>

          {errorText && (
            <p
              role="alert"
              className="text-[13px] text-[#991b1b] bg-[#fef2f2] border border-[#fecaca] rounded-lg px-3.5 py-2.5 leading-snug"
            >
              {errorText}
            </p>
          )}

          <div className="pt-2 border-t border-[#e7dfd8] flex flex-col-reverse sm:flex-row justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={isDeleting}
              className="h-10 px-4 rounded-lg border border-[#d6cbc4] bg-white text-[#3a2f30] text-sm font-medium hover:bg-[#f4eee9] disabled:opacity-50 cursor-pointer transition-colors"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={!confirmed || isDeleting}
              className="h-10 px-4 rounded-lg bg-[#c81e1e] text-white text-sm font-semibold hover:bg-[#a61818] disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#c81e1e]/35"
            >
              <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{isDeleting ? 'Menghapus...' : 'Hapus Akun & Semua Data'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
