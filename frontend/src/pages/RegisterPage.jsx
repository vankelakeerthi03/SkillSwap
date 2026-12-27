import { motion } from 'framer-motion'
import {
  ArrowRight,
  Calendar,
  Camera,
  Eye,
  EyeOff,
  Lock,
  Mail,
  User,
} from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { BrandLogo } from '../components/BrandLogo'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { extractApiError } from '../services/api'

const GENDER_OPTIONS = [
  { value: 'PREFER_NOT_TO_SAY', label: 'Prefer not to say' },
  { value: 'FEMALE', label: 'Female' },
  { value: 'MALE', label: 'Male' },
  { value: 'NON_BINARY', label: 'Non-binary' },
]

export function RegisterPage() {
  const { register } = useAuth()
  const { showToast } = useToast()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const intent = searchParams.get('intent')

  const [form, setForm] = useState({
    full_name: '',
    email: '',
    password: '',
    confirm_password: '',
    date_of_birth: '',
    gender: 'PREFER_NOT_TO_SAY',
  })
  const [avatarFile, setAvatarFile] = useState(null)
  const [avatarPreview, setAvatarPreview] = useState(null)
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }))
  }

  const handleAvatarChange = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 5 * 1024 * 1024) {
      setError('Profile picture must be smaller than 5 MB.')
      return
    }
    setAvatarFile(file)
    setAvatarPreview(URL.createObjectURL(file))
    setError('')
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    if (form.password !== form.confirm_password) {
      setError('Passwords do not match.')
      return
    }
    if (!form.date_of_birth) {
      setError('Please provide your date of birth.')
      return
    }

    const payload = new FormData()
    Object.entries(form).forEach(([key, value]) => {
      payload.append(key, value)
    })
    if (avatarFile) {
      payload.append('profile_picture', avatarFile)
    }

    setSubmitting(true)
    try {
      const data = await register(payload)
      showToast('Account created! Please verify your email.', 'success')
      if (data.dev_verification_token) {
        navigate(`/verify-email?token=${encodeURIComponent(data.dev_verification_token)}&source=dev`)
      } else {
        navigate('/verify-email', { state: { email: form.email } })
      }
    } catch (err) {
      const msg = extractApiError(err, 'Could not create your account. Please check your details.')
      setError(msg)
      showToast(msg, 'error')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-xl items-center px-4 py-12 sm:px-6">
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45 }}
        className="glass-panel w-full rounded-3xl p-7 sm:p-9"
      >
        <div className="mb-7 text-center">
          <div className="mb-5 flex justify-center">
            <BrandLogo />
          </div>
          <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">
            {intent === 'mentor' ? 'Become a SkillSwap Mentor' : 'Create your free account'}
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Learn without money. Teach without limits. Your private email is never shared publicly.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-5 rounded-xl border border-rose-400/35 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {/* Optional Profile Picture */}
          <div className="flex items-center gap-4 rounded-2xl border border-white/[0.08] bg-navy-900/60 p-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-violet-600/30 to-pink-500/30 text-violet-200">
              {avatarPreview ? (
                <img src={avatarPreview} alt="Avatar preview" className="h-full w-full object-cover" />
              ) : (
                <Camera className="h-6 w-6" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-slate-200">Profile picture (optional)</p>
              <p className="text-[11px] text-slate-400">JPG, PNG, or WEBP up to 5 MB</p>
              <label
                htmlFor="reg-avatar"
                className="mt-1.5 inline-flex cursor-pointer text-xs font-semibold text-pink-300 hover:text-pink-200"
              >
                {avatarFile ? 'Change photo' : 'Upload photo'}
              </label>
              <input
                id="reg-avatar"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleAvatarChange}
                className="sr-only"
              />
            </div>
          </div>

          <div>
            <label htmlFor="reg-full-name" className="mb-1.5 block text-xs font-semibold text-slate-300">
              Full name
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
              <input
                id="reg-full-name"
                name="full_name"
                type="text"
                required
                value={form.full_name}
                onChange={handleChange}
                placeholder="Your full name"
                className="input-field pl-10"
              />
            </div>
          </div>

          <div>
            <label htmlFor="reg-email" className="mb-1.5 block text-xs font-semibold text-slate-300">
              Email address
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
              <input
                id="reg-email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={form.email}
                onChange={handleChange}
                placeholder="you@example.com"
                className="input-field pl-10"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="reg-dob" className="mb-1.5 block text-xs font-semibold text-slate-300">
                Date of birth
              </label>
              <div className="relative">
                <Calendar className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
                <input
                  id="reg-dob"
                  name="date_of_birth"
                  type="date"
                  required
                  value={form.date_of_birth}
                  onChange={handleChange}
                  className="input-field pl-10"
                />
              </div>
            </div>

            <div>
              <label htmlFor="reg-gender" className="mb-1.5 block text-xs font-semibold text-slate-300">
                Gender
              </label>
              <select
                id="reg-gender"
                name="gender"
                value={form.gender}
                onChange={handleChange}
                className="input-field"
              >
                {GENDER_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value} className="bg-navy-900">
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="reg-password" className="mb-1.5 block text-xs font-semibold text-slate-300">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
                <input
                  id="reg-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={form.password}
                  onChange={handleChange}
                  placeholder="Min 8 characters"
                  className="input-field pl-10 pr-10"
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-3 rounded-lg p-0.5 text-slate-400 hover:text-white"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="reg-confirm-password" className="mb-1.5 block text-xs font-semibold text-slate-300">
                Confirm password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
                <input
                  id="reg-confirm-password"
                  name="confirm_password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={form.confirm_password}
                  onChange={handleChange}
                  placeholder="Repeat password"
                  className="input-field pl-10"
                />
              </div>
            </div>
          </div>

          <button
            id="reg-submit-btn"
            type="submit"
            disabled={submitting}
            className="btn-primary mt-2 w-full py-3.5"
          >
            <span>{submitting ? 'Creating account...' : 'Create Free Account'}</span>
            {!submitting && <ArrowRight className="h-4 w-4" />}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-400">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-violet-300 transition hover:text-pink-300">
            Sign in
          </Link>
        </p>
      </motion.div>
    </div>
  )
}
