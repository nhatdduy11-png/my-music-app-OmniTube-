import React from 'react';
import { createPortal } from 'react-dom';

interface AppErrorBoundaryProps {
  children: React.ReactNode;
  onClose?: () => void;
}

interface AppErrorBoundaryState {
  error: Error | null;
  copyStatus: string | null;
  attempt: number;
}

export class AppErrorBoundary extends React.Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  state: AppErrorBoundaryState = {
    error: null,
    copyStatus: null,
    attempt: 0,
  };

  static getDerivedStateFromError(error: Error): Partial<AppErrorBoundaryState> {
    return { error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('OmniTube runtime error:', error, errorInfo.componentStack);
  }

  private copyError = async () => {
    const error = this.state.error;
    if (!error) return;

    const details = [error.message, error.stack].filter(
      (value): value is string => typeof value === 'string' && value.length > 0
    ).join('\n\n');

    try {
      await navigator.clipboard.writeText(details);
      this.setState({ copyStatus: 'Đã sao chép lỗi.' });
    } catch {
      this.setState({ copyStatus: 'Không thể sao chép. Hãy chọn và sao chép nội dung lỗi.' });
    }
  };

  private retry = () => {
    this.setState((state) => ({
      error: null,
      copyStatus: null,
      attempt: state.attempt + 1,
    }));
  };

  render() {
    const { error } = this.state;
    if (!error) {
      return <React.Fragment key={this.state.attempt}>{this.props.children}</React.Fragment>;
    }

    const fallback = (
      <main
        role="alert"
        className="fixed inset-0 z-[1000] overflow-y-auto bg-[#050506] p-5 text-white"
      >
        <section className="mx-auto mt-[max(2rem,env(safe-area-inset-top))] w-full max-w-2xl rounded-3xl border border-red-300/20 bg-[#171317] p-5 shadow-2xl sm:p-7">
          <h1 className="text-xl font-bold">Đã xảy ra lỗi khi mở trình phát</h1>
          <p className="mt-2 text-sm text-white/65">
            Ứng dụng gặp lỗi runtime. Chi tiết được hiển thị bên dưới thay vì để màn hình đen.
          </p>
          <div className="mt-5 rounded-2xl border border-white/10 bg-black/50 p-4">
            <h2 className="text-sm font-semibold text-red-200">error.message</h2>
            <pre className="mt-2 whitespace-pre-wrap break-words font-mono text-sm text-white">
              {error.message || 'Lỗi không có thông báo.'}
            </pre>
            <h2 className="mt-4 text-sm font-semibold text-red-200">stack</h2>
            <pre className="mt-2 max-h-[38vh] overflow-auto whitespace-pre-wrap break-words font-mono text-xs text-white/75">
              {error.stack || 'Không có stack trace.'}
            </pre>
          </div>
          {this.state.copyStatus && (
            <p role="status" className="mt-3 text-xs text-white/70">
              {this.state.copyStatus}
            </p>
          )}
          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={this.copyError}
              className="rounded-full border border-white/20 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/10"
            >
              Copy lỗi
            </button>
            <button
              type="button"
              onClick={this.retry}
              className="rounded-full bg-white px-4 py-2.5 text-sm font-semibold text-black"
            >
              Thử lại
            </button>
            <button
              type="button"
              onClick={() => {
                if (this.props.onClose) {
                  this.props.onClose();
                } else {
                  window.location.reload();
                }
              }}
              className="rounded-full border border-white/20 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/10"
            >
              Đóng
            </button>
          </div>
        </section>
      </main>
    );
    return typeof document !== 'undefined' ? createPortal(fallback, document.body) : fallback;
  }
}
