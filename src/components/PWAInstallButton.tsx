import { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    if (!showIOSGuide) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowIOSGuide(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showIOSGuide]);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => {
          void install();
        }}
        title="Instal Aplikasi"
        aria-label="Instal Aplikasi ke Layar Utama"
        className="h-9 px-2.5 sm:px-3.5 rounded-lg border border-[#c9a86a]/60 bg-[#6b1122] text-white text-[13px] font-medium hover:bg-[#7d1529] hover:border-[#c9a86a] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#c9a86a]/50"
      >
        <Download className="w-3.5 h-3.5 text-[#f0d8a8] shrink-0" aria-hidden="true" />
        <span className="hidden sm:inline">Instal Aplikasi</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          title="Instal di iPhone / iPad"
          aria-label="Petunjuk Instal Aplikasi di iPhone atau iPad"
          className="h-9 px-2.5 sm:px-3.5 rounded-lg border border-[#c9a86a]/60 bg-[#6b1122] text-white text-[13px] font-medium hover:bg-[#7d1529] hover:border-[#c9a86a] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#c9a86a]/50"
        >
          <Download className="w-3.5 h-3.5 text-[#f0d8a8] shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">Instal</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 bg-[#2b0b12]/45 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="iosInstallTitle"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowIOSGuide(false);
            }}
          >
            <div className="w-full max-w-sm bg-white border border-[#e7dfd8] rounded-[10px] overflow-hidden">
              <div className="px-5 py-4 border-b border-[#e7dfd8] flex items-center justify-between gap-3">
                <h2 id="iosInstallTitle" className="text-[15px] font-semibold text-[#1f1718]">
                  Tambahkan ke Layar Utama
                </h2>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Tutup panduan instalasi"
                  className="w-8 h-8 rounded-md text-[#7a6c6d] hover:bg-[#f4eee9] hover:text-[#1f1718] inline-flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
              <div className="p-5 flex flex-col gap-3.5 text-sm text-[#5c4f50] leading-relaxed">
                <p>
                  Agar <strong>Buku Kas Usaha &amp; Keluarga</strong> tampil seperti aplikasi di
                  layar utama iPhone/iPad:
                </p>
                <ol className="list-decimal pl-5 space-y-2 text-[#1f1718]">
                  <li>
                    Ketuk tombol <strong className="inline-flex items-center gap-1">Bagikan <Share className="w-3.5 h-3.5 text-[#6b1122]" aria-hidden="true" /></strong> pada bilah Safari.
                  </li>
                  <li>
                    Gulir ke bawah lalu pilih <strong>Tambahkan ke Layar Utama</strong> (Add to
                    Home Screen).
                  </li>
                  <li>
                    Ketuk <strong>Tambah</strong> di sudut kanan atas.
                  </li>
                </ol>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="mt-1 h-10 w-full rounded-lg bg-[#6b1122] text-white text-sm font-semibold hover:bg-[#4f0c19] cursor-pointer"
                >
                  Mengerti
                </button>
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
