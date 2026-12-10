import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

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

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      message:
        error instanceof Error ? error.message : 'An unexpected UI error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="px-4 py-8">
          <main className="max-w-[560px] w-full mx-auto p-6 mt-4 sm:mt-10 bg-[#161311] rounded-md border border-[#c85a4a]/40 text-center space-y-4">
            <div className="w-10 h-10 rounded-[4px] bg-[#c85a4a]/15 border border-[#c85a4a]/35 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-5 h-5 text-[#c85a4a]" />
            </div>
            <h1 className="font-serif text-xl font-medium text-[#ede6d6]">
              Something went wrong
            </h1>
            <p className="text-xs text-[#a89f91] bg-[#12100e] border border-[#ede6d6]/[0.09] rounded-[4px] p-3 font-mono break-words">
              {this.state.message}
            </p>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5">
              <a
                href={import.meta.env.BASE_URL}
                className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center px-4 py-2.5 sm:py-2 rounded-[4px] bg-[#1c1815] hover:bg-[#25201b] border border-[#ede6d6]/[0.1] text-sm sm:text-xs font-medium text-[#ede6d6]"
              >
                Return Home
              </a>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 rounded-[4px] bg-[#c9964a] hover:bg-[#d9aa63] text-sm sm:text-xs font-semibold text-[#14110e] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reload App
              </button>
            </div>
          </main>
        </div>
      );
    }

    return this.props.children;
  }
}
