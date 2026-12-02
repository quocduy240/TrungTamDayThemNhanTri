import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import {
  attemptAutoChunkRecovery,
  hardReloadClearSwCaches,
  isChunkLoadError,
} from '../lib/chunkRecovery';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  isChunkError: boolean;
  isReloading: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      message: '',
      isChunkError: false,
      isReloading: false,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const chunkErr = isChunkLoadError(error);
    let readable = chunkErr
      ? 'Hệ thống vừa cập nhật phiên bản mới. Vui lòng nhấn Tải lại ứng dụng để đồng bộ dữ liệu mới nhất.'
      : error.message || 'Đã xảy ra lỗi không mong muốn.';

    if (!chunkErr) {
      try {
        const parsed = JSON.parse(error.message);
        if (parsed && parsed.operationType) {
          readable = `Không đủ quyền truy cập dữ liệu (${parsed.operationType} tại ${parsed.path || 'tài nguyên'}). Vui lòng kiểm tra lại tài khoản đăng nhập.`;
        }
      } catch {
        // keep original message
      }
    }

    return {
      hasError: true,
      message: readable,
      isChunkError: chunkErr,
      isReloading: false,
    };
  }

  componentDidCatch(error: Error) {
    console.error('ErrorBoundary caught error:', error);
    if (isChunkLoadError(error) && attemptAutoChunkRecovery(error)) {
      this.setState({
        isReloading: true,
        message: 'Hệ thống vừa cập nhật phiên bản mới. Đang tự động làm mới ứng dụng...',
      });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2.5 text-red-700">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h2 className="text-base font-bold">
                {this.state.isChunkError
                  ? 'Cập nhật phiên bản mới Nhân Trí'
                  : 'Thông báo bảo vệ hệ thống Nhân Trí'}
              </h2>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              disabled={this.state.isReloading}
              onClick={() => {
                this.setState({ isReloading: true });
                void hardReloadClearSwCaches();
              }}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 disabled:opacity-60 rounded-lg cursor-pointer"
            >
              <RotateCcw className={`w-3.5 h-3.5 ${this.state.isReloading ? 'animate-spin' : ''}`} />
              <span>{this.state.isReloading ? 'Đang tải phiên bản mới...' : 'Tải lại ứng dụng'}</span>
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
