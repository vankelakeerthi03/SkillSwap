import { motion } from 'framer-motion'
import { CheckCircle2, Lock, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useToast } from '../context/ToastContext'
import { authApi, extractApiError } from '../services/api'

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams()
  const { showToast } = useToast()
  const token = searchParams.get('token') || ''

  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    if (!token) {
      setError('Missing password reset token. Please request a new reset link.')
      return
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    setSubmitting(true)
    try {
      await authApi.resetPassword({
        token,
        new_password: newPassword,
        confirm_password: confirmPassword,
      })
      setDone(true)
      showToast('Password updated! You can sign in now.', 'success')
    } catch (err) {
      setError(extractApiError(err, 'Could not reset password. The link may have expired.'))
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
        {done ? (
          <div className="text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-400">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <h1 className="mt-5 font-display text-2xl font-bold text-white">Password updated</h1>
            <p className="mt-2 text-sm text-slate-300">
              Your new password is active. Sign in with your updated credentials.
            </p>
            <Link to="/login" className="btn-primary mt-6 w-full">
              Go to Login
            </Link>
          </div>
        ) : (
          <>
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-500/20 text-violet-300">
              <ShieldCheck className="h-7 w-7" />
            </div>
            <h1 className="mt-5 text-center font-display text-2xl font-bold text-white">
              Set a new password
            </h1>
            <p className="mt-2 text-center text-sm text-slate-400">
              Choose a strong password with at least 8 characters.
            </p>

            {error && (
              <div
                role="alert"
                className="mt-5 rounded-xl border border-rose-400/35 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label htmlFor="reset-password" className="mb-1.5 block text-xs font-semibold text-slate-300">
                  New password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
                  <input
                    id="reset-password"
                    type="password"
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    className="input-field pl-10"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="reset-confirm" className="mb-1.5 block text-xs font-semibold text-slate-300">
                  Confirm new password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
                  <input
                    id="reset-confirm"
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat new password"
                    className="input-field pl-10"
                  />
                </div>
              </div>
              <button type="submit" disabled={submitting} className="btn-primary w-full py-3.5">
                {submitting ? 'Updating...' : 'Update Password'}
              </button>
            </form>
          </>
        )}
      </motion.div>
    </div>
  )
}
