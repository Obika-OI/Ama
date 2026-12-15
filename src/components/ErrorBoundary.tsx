import React, { Component, type ErrorInfo, type ReactNode } from 'react';
import { RefreshCw, ShieldAlert } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected application error occurred.',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Application boundary caught an error:', error, errorInfo);
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleReturnHome = () => {
    this.setState({ hasError: false, errorMessage: '' });
    if (window.location.hash) {
      window.location.hash = '';
    }
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 text-left font-sans">
          <div className="w-full max-w-md bg-white rounded-3xl border border-gray-100 shadow-xl p-7 space-y-5">
            <div className="w-12 h-12 rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-xl font-serif font-black text-slate-900">Something went wrong</h1>
              <p className="text-xs text-slate-600 leading-relaxed">
                Ama Baby encountered a temporary display issue. Your saved local care logs remain safe in your browser.
              </p>
              {this.state.errorMessage && (
                <p className="text-[11px] font-mono text-slate-500 bg-slate-50 border border-slate-200 rounded-xl p-2.5 break-words">
                  {this.state.errorMessage}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={this.handleReturnHome}
                className="flex-1 py-2.5 px-4 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border-none cursor-pointer transition-colors"
              >
                Try Recovering
              </button>
              <button
                type="button"
                onClick={this.handleReload}
                className="flex-1 py-2.5 px-4 rounded-xl text-xs font-bold text-white bg-primary hover:bg-primary/90 border-none cursor-pointer inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Reload App</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
