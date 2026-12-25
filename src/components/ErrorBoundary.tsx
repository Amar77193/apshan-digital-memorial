import React from 'react';

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected issue interrupted the archive.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Archive ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F5F1E9] text-[#232323] flex items-center justify-center p-6">
          <div className="max-w-lg w-full border border-[#D8D1C6] bg-[#FAF7F2] p-8 md:p-10 space-y-5">
            <h1 className="font-serif text-3xl text-[#232323]">We paused to protect the archive</h1>
            <p className="text-sm text-[#57524A] leading-relaxed">
              Something interrupted this view. You can reload the page to return safely to The Human Story.
            </p>
            <p className="text-xs text-[#7D756A] break-words border-t border-[#E4DDD1] pt-4">
              {this.state.errorMessage}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 bg-[#232323] text-[#F5F1E9] text-sm hover:bg-[#3A3834] transition-colors whitespace-nowrap"
            >
              Reload memorial
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
