import { AnimatePresence, motion } from 'framer-motion'
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'
import { createContext, useCallback, useContext, useState } from 'react'

const ToastContext = createContext(null)

const TOAST_STYLES = {
  success: {
    icon: CheckCircle2,
    border: 'border-emerald-400/35',
    iconColor: 'text-emerald-400',
    glow: 'shadow-[0_12px_32px_-12px_rgba(16,185,129,0.4)]',
  },
  error: {
    icon: AlertCircle,
    border: 'border-rose-400/40',
    iconColor: 'text-rose-400',
    glow: 'shadow-[0_12px_32px_-12px_rgba(244,63,94,0.45)]',
  },
  info: {
    icon: Info,
    border: 'border-violet-400/40',
    iconColor: 'text-violet-300',
    glow: 'shadow-[0_12px_32px_-12px_rgba(139,92,246,0.45)]',
  },
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const showToast = useCallback(
    (message, type = 'info', duration = 4200) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
      setToasts((prev) => [...prev.slice(-3), { id, message, type }])
      window.setTimeout(() => dismiss(id), duration)
    },
    [dismiss]
  )

  return (
    <ToastContext.Provider value={{ showToast, dismiss }}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed right-4 top-20 z-50 flex w-full max-w-sm flex-col gap-3 sm:right-6"
      >
        <AnimatePresence>
          {toasts.map((toast) => {
            const cfg = TOAST_STYLES[toast.type] || TOAST_STYLES.info
            const Icon = cfg.icon
            return (
              <motion.div
                key={toast.id}
                initial={{ opacity: 0, x: 40, scale: 0.96 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: 40, scale: 0.96 }}
                transition={{ duration: 0.22 }}
                className={`pointer-events-auto glass-panel flex items-start gap-3 rounded-2xl border px-4 py-3.5 ${cfg.border} ${cfg.glow}`}
              >
                <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${cfg.iconColor}`} />
                <p className="flex-1 text-sm font-medium leading-snug text-slate-100">
                  {toast.message}
                </p>
                <button
                  type="button"
                  onClick={() => dismiss(toast.id)}
                  aria-label="Dismiss notification"
                  className="rounded-lg p-1 text-slate-400 transition hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </motion.div>
            )
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider')
  }
  return ctx
}
