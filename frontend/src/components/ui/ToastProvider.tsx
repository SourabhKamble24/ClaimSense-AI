import { useCallback, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
  XCircle,
} from 'lucide-react';
import {
  ToastContext,
  type ToastItem,
  type ToastType,
} from './toastContext';

const STYLES: Record<ToastType, string> = {
  success: 'border-teal-200 bg-white text-slate-900',
  error: 'border-rose-200 bg-white text-slate-900',
  warning: 'border-amber-200 bg-white text-slate-900',
  info: 'border-slate-200 bg-white text-slate-900',
};

function ToastIcon({ type }: { type: ToastType }) {
  if (type === 'success') {
    return <CheckCircle2 className="h-5 w-5 shrink-0 text-[#0D9488]" />;
  }
  if (type === 'error') {
    return <XCircle className="h-5 w-5 shrink-0 text-rose-600" />;
  }
  if (type === 'warning') {
    return <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />;
  }
  return <Info className="h-5 w-5 shrink-0 text-[#0F172A]" />;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const notify = useCallback(
    (toast: Omit<ToastItem, 'id'>) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { ...toast, id }]);
      setTimeout(() => {
        dismiss(id);
      }, 4500);
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={{ notify }}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed bottom-5 right-5 z-[100] flex w-full max-w-sm flex-col gap-2.5 px-4 sm:px-0"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-start gap-3 rounded-xl border p-4 shadow-lg transition-all ${STYLES[toast.type]}`}
          >
            <ToastIcon type={toast.type} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-900">
                {toast.title}
              </p>
              {toast.description && (
                <p className="mt-0.5 text-xs text-slate-600">
                  {toast.description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="Dismiss notification"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
