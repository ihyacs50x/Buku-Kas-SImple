import React from 'react';
import { getFriendlyFirestoreMessage } from '../lib/firebase';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: getFriendlyFirestoreMessage(error),
    };
  }

  componentDidCatch(error: Error): void {
    console.error('Unhandled application error:', error);
  }

  handleReload = (): void => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#faf7f5] flex items-center justify-center px-6 py-12">
          <div className="w-full max-w-md bg-white border border-[#e7dfd8] rounded-[10px] p-6 space-y-4">
            <h1 className="text-lg font-bold tracking-tight text-[#1f1718]">
              Terjadi kendala saat menampilkan halaman
            </h1>
            <p className="text-sm text-[#5c4f50] leading-relaxed">
              {this.state.message || 'Silakan muat ulang halaman untuk mencoba kembali.'}
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="h-10 px-4 rounded-lg bg-[#6b1122] text-white text-sm font-semibold hover:bg-[#4f0c19] transition-colors cursor-pointer"
            >
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
