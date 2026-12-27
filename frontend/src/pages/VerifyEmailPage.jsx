import { motion } from 'framer-motion'
import { AlertCircle, CheckCircle2, MailCheck, Send } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { authApi, extractApiError } from '../services/api'

export function VerifyEmailPage() {
  const [searchParams] = useSearchParams()
  const location = useLocation()
  const { user, refreshUser } = useAuth()
  const { showToast } = useToast()

  const token = searchParams.get('token')
  const isDevConsoleLink = searchParams.get('source') === 'dev'

  const [status, setStatus] = useState(token && !isDevConsoleLink ? 'verifying' : 'idle')
  const [message, setMessage] = useState('')
  const [resendEmail, setResendEmail] = useState(location.state?.email || user?.email || '')
  const [sending, setSending] = useState(false)

  const handleVerify = async (rawToken) => {
    setStatus('verifying')
    setMessage('')
    try {
      const { data } = await authApi.verifyEmail(rawToken)
      setStatus('success')
      setMessage(data.message || 'Your email has been verified.')
      showToast('Email verified successfully!', 'success')
      await refreshUser()
    } catch (err) {
      setStatus('error')
      setMessage(extractApiError(err, 'Verification link is invalid or has expired.'))
    }
  }

  useEffect(() => {
    if (token && !isDevConsoleLink) {
      handleVerify(token)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, isDevConsoleLink])

  const handleResend = async (e) => {
    e.preventDefault()
    if (!resendEmail.trim()) return
    setSending(true)
    try {
      const { data } = await authApi.resendVerification(resendEmail.trim().toLowerCase())
      showToast(data.message, 'info')
      setMessage(data.message)
      if (data.dev_verification_token) {
        setStatus('idle')
        window.history.replaceState(
          null,
          '',
          `/verify-email?token=${encodeURIComponent(data.dev_verification_token)}&source=dev`
        )
      }
    } catch (err) {
      showToast(extractApiError(err, 'Could not resend verification email.'), 'error')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-md items-center px-4 py-14 sm:px-6">
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-panel w-full rounded-3xl p-8 text-center"
      >
        {status === 'verifying' && (
          <>
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-500/20 text-violet-300">
              <MailCheck className="h-7 w-7 animate-pulse" />
            </div>
            <h1 className="mt-5 font-display text-2xl font-bold text-white">Verifying email...</h1>
            <p className="mt-2 text-sm text-slate-400">
              Confirming your secure one-time verification token.
            </p>
          </>
        )}

        {status === 'success' && (
          <>
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-400">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <h1 className="mt-5 font-display text-2xl font-bold text-white">Email verified</h1>
            <p className="mt-2 text-sm text-slate-300">{message}</p>
            <div className="mt-6 flex justify-center gap-3">
              <Link to="/dashboard" className="btn-primary">
                Go to Dashboard
              </Link>
              {!user && (
                <Link to="/login" className="btn-secondary">
                  Login
                </Link>
              )}
            </div>
          </>
        )}

        {status === 'error' && (
          <>
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/20 text-rose-400">
              <AlertCircle className="h-7 w-7" />
            </div>
            <h1 className="mt-5 font-display text-2xl font-bold text-white">Verification failed</h1>
            <p className="mt-2 text-sm text-rose-200">{message}</p>
          </>
        )}

        {(status === 'idle' || status === 'error') && (
          <div className={status === 'error' ? 'mt-6 border-t border-white/[0.08] pt-6' : ''}>
            {status === 'idle' && (
              <>
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-500/20 text-violet-300">
                  <MailCheck className="h-7 w-7" />
                </div>
                <h1 className="mt-5 font-display text-2xl font-bold text-white">
                  Verify your email
                </h1>
                <p className="mt-2 text-sm text-slate-400">
                  We generated a one-time verification token for your account.
                  {isDevConsoleLink
                    ? ' Local development uses Django console email backend — click below to complete real backend verification.'
                    : ' Open the link in your email or request a new one below.'}
                </p>

                {isDevConsoleLink && token && (
                  <button
                    id="verify-email-now-btn"
                    type="button"
                    onClick={() => handleVerify(token)}
                    className="btn-primary mt-5 w-full"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Confirm Email Verification
                  </button>
                )}
              </>
            )}

            <form onSubmit={handleResend} className="mt-5 space-y-3 text-left">
              <label htmlFor="resend-email" className="block text-xs font-semibold text-slate-300">
                Resend verification link
              </label>
              <input
                id="resend-email"
                type="email"
                required
                value={resendEmail}
                onChange={(e) => setResendEmail(e.target.value)}
                placeholder="you@example.com"
                className="input-field"
              />
              <button type="submit" disabled={sending} className="btn-secondary w-full">
                <Send className="h-4 w-4" />
                {sending ? 'Sending...' : 'Send New Verification Link'}
              </button>
            </form>

            <div className="mt-5 text-xs text-slate-400">
              <Link to="/dashboard" className="font-semibold text-violet-300 hover:text-pink-300">
                Continue to Dashboard
              </Link>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  )
}
