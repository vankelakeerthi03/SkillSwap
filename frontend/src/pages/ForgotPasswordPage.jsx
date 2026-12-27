import { motion } from 'framer-motion'
import { ArrowLeft, KeyRound, Mail, Send } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useToast } from '../context/ToastContext'
import { authApi, extractApiError } from '../services/api'

export function ForgotPasswordPage() {
  const { showToast } = useToast()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [sentMessage, setSentMessage] = useState('')
  const [devResetToken, setDevResetToken] = useState('')

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!email.trim()) return
    setSubmitting(true)
    try {
      const { data } = await authApi.forgotPassword(email.trim().toLowerCase())
      setSentMessage(data.message)
      if (data.dev_reset_token) {
        setDevResetToken(data.dev_reset_token)
      }
      showToast('Check your email for the reset link.', 'success')
    } catch (err) {
      showToast(extractApiError(err, 'Unable to send reset request.'), 'error')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-md items-center px-4 py-14 sm:px-6">
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-panel w-full rounded-3xl p-8"
      >
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-500/20 text-violet-300">
          <KeyRound className="h-7 w-7" />
        </div>
        <h1 className="mt-5 text-center font-display text-2xl font-bold text-white">
          Reset your password
        </h1>
        <p className="mt-2 text-center text-sm text-slate-400">
          Enter your account email and we&apos;ll send a single-use reset link.
        </p>

        {sentMessage ? (
          <div className="mt-6 space-y-4">
            <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-4 text-sm text-emerald-200">
              {sentMessage}
            </div>
            {devResetToken && (
              <button
                type="button"
                onClick={() =>
                  navigate(`/reset-password?token=${encodeURIComponent(devResetToken)}`)
                }
                className="btn-primary w-full"
              >
                Open Dev Reset Link
              </button>
            )}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="forgot-email" className="mb-1.5 block text-xs font-semibold text-slate-300">
                Email address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
                <input
                  id="forgot-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="input-field pl-10"
                />
              </div>
            </div>
            <button type="submit" disabled={submitting} className="btn-primary w-full py-3.5">
              <Send className="h-4 w-4" />
              {submitting ? 'Sending...' : 'Send Reset Link'}
            </button>
          </form>
        )}

        <div className="mt-6 text-center">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-400 transition hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Login
          </Link>
        </div>
      </motion.div>
    </div>
  )
}
