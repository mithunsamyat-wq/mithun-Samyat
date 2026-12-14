import React from 'react';

interface AppErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  AppErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: unknown): AppErrorBoundaryState {
    const message =
      error instanceof Error && error.message
        ? error.message
        : 'An unexpected display error occurred.';
    return { hasError: true, message };
  }

  componentDidCatch(error: unknown) {
    console.error('OlymGate UI recovery boundary caught:', error);
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleResetAndReload = () => {
    try {
      for (let i = localStorage.length - 1; i >= 0; i -= 1) {
        const key = localStorage.key(i);
        if (key && key.startsWith('olymgate_')) {
          localStorage.removeItem(key);
        }
      }
    } catch {
      // ignore storage errors
    }
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen w-full bg-[#080a12] text-[#e3e3e3] flex items-center justify-center px-6 py-10">
        <div className="w-full max-w-md rounded-3xl bg-[#131622] border border-white/15 p-6 sm:p-8 text-center space-y-4 shadow-2xl">
          <h1 className="font-display text-2xl font-bold text-white">
            OlymGate paused to recover
          </h1>
          <p className="text-sm text-[#9aa0a6]">
            {this.state.message}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={this.handleReload}
              className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#ff6b00] hover:bg-[#ff7e1f] text-white text-sm font-semibold cursor-pointer"
            >
              Reload OlymGate
            </button>
            <button
              type="button"
              onClick={this.handleResetAndReload}
              className="min-h-[44px] px-5 py-2.5 rounded-full bg-white/10 hover:bg-white/15 text-white text-sm font-medium cursor-pointer"
            >
              Reset Local Cache
            </button>
          </div>
        </div>
      </div>
    );
  }
}

export class SilentComponentBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidCatch(error: unknown) {
    console.warn('Non-critical background layer paused:', error);
  }

  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}
