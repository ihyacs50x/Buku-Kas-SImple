import { ArrowDownUp, FileSpreadsheet, ShieldCheck } from 'lucide-react';

interface LoginViewProps {
  onSignIn: () => void;
  isSigningIn: boolean;
  errorMessage: string;
}

export function LoginView({ onSignIn, isSigningIn, errorMessage }: LoginViewProps) {
  return (
    <div className="min-h-screen bg-[#f8fafc] flex flex-col overflow-x-clip">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-[1040px] mx-auto px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between gap-3 sm:gap-8">
          <span className="text-[15.5px] sm:text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap min-w-0 truncate">
            Buku Kas Usaha &amp; Keluarga
          </span>
          <button
            type="button"
            onClick={onSignIn}
            disabled={isSigningIn}
            className="h-9 sm:h-10 px-3.5 sm:px-4 rounded-lg bg-[#0f766e] text-white text-[13px] sm:text-sm font-semibold hover:bg-[#115e59] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#0f766e]/20"
          >
            {isSigningIn ? (
              'Membuka...'
            ) : (
              <>
                <span className="sm:hidden">Masuk</span>
                <span className="hidden sm:inline">Masuk dengan Google</span>
              </>
            )}
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-6 sm:py-12">
        <div className="w-full max-w-[1040px] grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-8 items-stretch">
          <section className="lg:col-span-7 bg-white border border-slate-200 rounded-[10px] p-5 sm:p-8 lg:p-10 flex flex-col justify-between gap-6 sm:gap-8">
            <div className="space-y-3 sm:space-y-4">
              <p className="text-xs font-medium text-[#0f766e] tracking-tight">
                Catatan Keuangan Pribadi &amp; Usaha
              </p>
              <h1
                className="text-[26px] sm:text-4xl font-bold tracking-tight text-slate-900 leading-[1.2]"
                style={{ textWrap: 'balance' }}
              >
                Kelola Kas Keluarga dan Kas Usaha dari satu tempat
              </h1>
              <p className="text-sm sm:text-[15px] text-slate-600 leading-relaxed max-w-xl">
                Masuk dengan akun Google Anda untuk menyimpan transaksi secara pribadi di cloud,
                mengatur target alokasi 10/20/30/40, mengedit atau menghapus catatan kapan saja,
                serta mengunduh rekap PDF dan cadangan data.
              </p>
            </div>

            <div className="space-y-3">
              <button
                type="button"
                onClick={onSignIn}
                disabled={isSigningIn}
                className="h-11 px-6 rounded-lg bg-[#0f766e] text-white text-sm font-semibold hover:bg-[#115e59] disabled:opacity-60 transition-colors cursor-pointer inline-flex items-center justify-center gap-3 w-full sm:w-auto whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#0f766e]/20"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M21.8 12.23c0-.72-.06-1.41-.18-2.08H12v3.93h5.5a4.7 4.7 0 0 1-2.04 3.09v2.56h3.3c1.93-1.78 3.04-4.4 3.04-7.5Z"
                  />
                  <path
                    fill="currentColor"
                    d="M12 22c2.76 0 5.07-.91 6.76-2.47l-3.3-2.56c-.91.61-2.08.97-3.46.97-2.66 0-4.91-1.8-5.72-4.21H2.87v2.64A10 10 0 0 0 12 22Z"
                  />
                  <path
                    fill="currentColor"
                    d="M6.28 13.73a6.01 6.01 0 0 1 0-3.46V7.63H2.87a10 10 0 0 0 0 8.74l3.41-2.64Z"
                  />
                  <path
                    fill="currentColor"
                    d="M12 6.06c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.07 2.99 14.76 2 12 2A10 10 0 0 0 2.87 7.63l3.41 2.64c.81-2.41 3.06-4.21 5.72-4.21Z"
                  />
                </svg>
                <span>{isSigningIn ? 'Menghubungkan...' : 'Masuk dengan Google'}</span>
              </button>

              {errorMessage && (
                <p
                  role="alert"
                  className="text-sm text-[#b91c1c] bg-[#fef2f2] border border-[#fecaca] rounded-lg px-3.5 py-2.5"
                >
                  {errorMessage}
                </p>
              )}

              <p className="text-xs text-slate-500">
                Tidak perlu menyiapkan Google Sheet atau kata sandi baru. Data setiap akun terpisah sepenuhnya.
              </p>
            </div>
          </section>

          <section className="lg:col-span-5 bg-white border border-slate-200 rounded-[10px] p-5 sm:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-6">
              <div className="flex items-start gap-3.5">
                <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4.5 h-4.5" aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Ruang data pribadi di cloud
                  </h2>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Seluruh catatan hanya dapat dibaca dan diubah oleh akun Google Anda sendiri.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                  <ArrowDownUp className="w-4.5 h-4.5" aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Alokasi 10/20/30/40 fleksibel
                  </h2>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Pantau pengeluaran Donates, Invests, Wants, dan Needs serta ubah persentasenya sesuai kebutuhan keluarga.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                  <FileSpreadsheet className="w-4.5 h-4.5" aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Rekap PDF &amp; cadangan data
                  </h2>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Cetak laporan rentang tanggal rapi ke A4 dan simpan atau pulihkan salinan data kapan saja.
                  </p>
                </div>
              </div>
            </div>

            <div className="pt-5 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
              <span>2 Buku Kas Terpisah</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">Saldo Otomatis</span>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
