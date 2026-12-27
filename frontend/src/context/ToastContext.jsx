import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

const ToastContext = createContext(null);

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used within a ToastProvider');
  return context;
}

const TOAST_STYLES = {
  success: {
    icon: CheckCircle2,
    ring: 'border-civic-200 bg-white',
    iconColor: 'text-civic-600',
    bar: 'bg-civic-500',
  },
  error: {
    icon: AlertCircle,
    ring: 'border-rose-200 bg-white',
    iconColor: 'text-rose-600',
    bar: 'bg-rose-500',
  },
  warning: {
    icon: AlertTriangle,
    ring: 'border-amber-200 bg-white',
    iconColor: 'text-amber-500',
    bar: 'bg-amber-500',
  },
  info: {
    icon: Info,
    ring: 'border-brand-200 bg-white',
    iconColor: 'text-brand-600',
    bar: 'bg-brand-500',
  },
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(0);
  const timers = useRef(new Map());

  const dismiss = useCallback((id) => {
    setToasts((current) => current.filter((item) => item.id !== id));
    const timer = timers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
  }, []);

  const push = useCallback(
    (type, message, title) => {
      if (!message) return;
      const id = ++nextId.current;
      setToasts((current) => [...current.slice(-3), { id, type, title, message }]);
      timers.current.set(
        id,
        setTimeout(() => dismiss(id), type === 'error' ? 7000 : 5000),
      );
    },
    [dismiss],
  );

  const toast = useMemo(
    () => ({
      success: (message, title) => push('success', message, title),
      error: (message, title) => push('error', message, title),
      info: (message, title) => push('info', message, title),
      warning: (message, title) => push('warning', message, title),
    }),
    [push],
  );

  const value = useMemo(() => ({ toast, dismiss }), [toast, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        className="pointer-events-none fixed right-4 top-4 z-[100] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2"
        aria-live="polite"
        aria-atomic="false"
      >
        {toasts.map((item) => {
          const style = TOAST_STYLES[item.type] || TOAST_STYLES.info;
          const Icon = style.icon;
          return (
            <div
              key={item.id}
              role="status"
              className={`pointer-events-auto relative flex animate-toast-in items-start gap-3 overflow-hidden rounded-xl border ${style.ring} p-3.5 pr-9 shadow-card-hover`}
            >
              <span className={`absolute inset-y-0 left-0 w-1 ${style.bar}`} aria-hidden="true" />
              <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${style.iconColor}`} aria-hidden="true" />
              <div className="min-w-0 text-sm">
                {item.title && <p className="font-semibold text-slate-900">{item.title}</p>}
                <p className="break-words text-slate-600">{item.message}</p>
              </div>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                className="absolute right-2 top-2 rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                aria-label="Dismiss notification"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
