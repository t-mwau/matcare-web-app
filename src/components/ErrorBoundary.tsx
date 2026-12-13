import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Matcare ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#FFF9FB] dark:bg-[#120B0F] px-6">
          <div className="max-w-lg w-full bg-white dark:bg-[#1C1217] border border-rose-200 dark:border-rose-900/60 rounded-2xl p-8">
            <div className="flex items-center gap-3 text-rose-700 dark:text-rose-300 mb-3">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h2 className="text-xl font-semibold">Something interrupted your session</h2>
            </div>
            <p className="text-sm text-[#5C4450] dark:text-[#D9C6CE] mb-6 leading-relaxed">
              Matcare encountered a data or connection error. Your saved account records remain protected.
            </p>
            <div className="text-xs font-mono bg-rose-50 dark:bg-[#2A1921] text-rose-900 dark:text-rose-200 p-3 rounded-lg mb-6 overflow-x-auto">
              {this.state.errorMessage}
            </div>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, errorMessage: '' })}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#D6286E] text-white text-sm font-semibold hover:bg-[#B91C5C] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Return to Matcare
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
