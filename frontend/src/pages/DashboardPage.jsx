import { motion } from 'framer-motion'
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Plus,
  Sparkles,
  UserCheck,
  Users,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AnimatedCounter } from '../components/AnimatedCounter'
import { CircularProgress } from '../components/CircularProgress'
import { MentorCard } from '../components/MentorCard'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { authApi, connectionsApi, extractApiError, profilesApi } from '../services/api'

export function DashboardPage() {
  const { user } = useAuth()
  const { showToast } = useToast()
  const navigate = useNavigate()

  const [summary, setSummary] = useState(null)
  const [loading, setLoading] = useState(true)
  const [resending, setResending] = useState(false)
  const [connectingId, setConnectingId] = useState(null)

  const loadSummary = useCallback(async () => {
    try {
      const { data } = await profilesApi.getDashboardSummary()
      setSummary(data)
    } catch (err) {
      showToast(extractApiError(err, 'Could not load dashboard metrics.'), 'error')
    } finally {
      setLoading(false)
    }
  }, [showToast])

  useEffect(() => {
    loadSummary()
  }, [loadSummary])

  const handleResend = async () => {
    if (!user?.email) return
    setResending(true)
    try {
      const { data } = await authApi.resendVerification(user.email)
      showToast(data.message, 'info')
      if (data.dev_verification_token) {
        navigate(`/verify-email?token=${encodeURIComponent(data.dev_verification_token)}&source=dev`)
      }
    } catch (err) {
      showToast(extractApiError(err, 'Could not resend verification link.'), 'error')
    } finally {
      setResending(false)
    }
  }

  const handleConnect = async (mentor) => {
    setConnectingId(mentor.user_id)
    try {
      await connectionsApi.sendRequest(mentor.user_id)
      showToast(`Connection request sent to ${mentor.full_name}!`, 'success')
      await loadSummary()
    } catch (err) {
      showToast(extractApiError(err, 'Could not send connection request.'), 'error')
    } finally {
      setConnectingId(null)
    }
  }

  const completion = summary?.completion || { percentage: 0, missing_sections: [] }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Welcome Header */}
      <motion.section
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-panel flex flex-col justify-between gap-6 rounded-3xl p-6 sm:p-8 lg:flex-row lg:items-center"
      >
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-violet-400/30 bg-gradient-to-br from-violet-600/40 to-pink-500/40 text-xl font-bold text-white shadow-glow">
            {user?.profile_picture_url ? (
              <img
                src={user.profile_picture_url}
                alt={user.full_name}
                className="h-full w-full object-cover"
              />
            ) : (
              (user?.full_name || 'S')[0].toUpperCase()
            )}
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-pink-400">
              Member Workspace
            </p>
            <h1 className="mt-1 font-display text-2xl font-extrabold text-white sm:text-3xl">
              Welcome back, {user?.full_name?.split(' ')[0] || 'Learner'}
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              {user?.is_email_verified
                ? 'Your account is verified and ready to connect with peers.'
                : 'Verify your email to unlock full trust badges across the community.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          {!user?.is_email_verified && (
            <button
              type="button"
              disabled={resending}
              onClick={handleResend}
              className="btn-secondary border-amber-400/40 py-2.5 text-xs text-amber-200 hover:bg-amber-500/10"
            >
              <AlertTriangle className="h-4 w-4" />
              {resending ? 'Sending...' : 'Verify Email'}
            </button>
          )}
          <CircularProgress percentage={completion.percentage} size={84} strokeWidth={7} />
        </div>
      </motion.section>

      {/* Live DB KPI Cards */}
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="skeleton h-28 rounded-2xl" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Link to="/my-skills" className="glass-card rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">Skills I Can Teach</span>
              <Sparkles className="h-4 w-4 text-violet-300" />
            </div>
            <p className="mt-2 font-display text-3xl font-extrabold text-white">
              <AnimatedCounter value={summary?.teach_skills_count ?? 0} />
            </p>
          </Link>

          <Link to="/my-skills" className="glass-card rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">Skills I Want to Learn</span>
              <BookOpen className="h-4 w-4 text-pink-300" />
            </div>
            <p className="mt-2 font-display text-3xl font-extrabold text-pink-300">
              <AnimatedCounter value={summary?.learn_skills_count ?? 0} />
            </p>
          </Link>

          <Link to="/connections" className="glass-card rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">Accepted Connections</span>
              <UserCheck className="h-4 w-4 text-emerald-300" />
            </div>
            <p className="mt-2 font-display text-3xl font-extrabold text-emerald-300">
              <AnimatedCounter value={summary?.accepted_connections_count ?? 0} />
            </p>
          </Link>

          <Link to="/connections" className="glass-card rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">Incoming Requests</span>
              <Users className="h-4 w-4 text-violet-300" />
            </div>
            <p className="mt-2 font-display text-3xl font-extrabold text-violet-300">
              <AnimatedCounter value={summary?.incoming_requests_count ?? 0} />
            </p>
          </Link>
        </div>
      )}

      {/* Onboarding CTA if profile incomplete */}
      {!loading && completion.percentage < 100 && (
        <section className="glass-card rounded-3xl p-6">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                Finish setting up your profile ({completion.percentage}%)
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Complete profiles appear higher in mentor discovery and skill exchange matches.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <Link to="/profile/edit" className="btn-primary py-2 text-xs">
                Edit Profile
              </Link>
              <Link to="/my-skills" className="btn-secondary py-2 text-xs">
                <Plus className="h-3.5 w-3.5" />
                Add Skills
              </Link>
            </div>
          </div>

          {completion.missing_sections?.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {completion.missing_sections.map((item) => (
                <Link
                  key={item.key}
                  to={item.key === 'skills' ? '/my-skills' : '/profile/edit'}
                  className="rounded-full border border-white/10 bg-navy-900/60 px-3 py-1 text-xs text-slate-300 transition hover:border-pink-400/40 hover:text-white"
                >
                  + {item.label}
                </Link>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Suggested Mentors from real PostgreSQL data */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-xl font-bold text-white">Suggested Mentors</h2>
            <p className="text-xs text-slate-400">
              Live community mentors prioritized by your learning interests.
            </p>
          </div>
          <Link
            to="/explore-mentors"
            className="inline-flex items-center gap-1 text-xs font-semibold text-violet-300 hover:text-pink-300"
          >
            View All
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {!loading && (summary?.suggested_mentors?.length || 0) === 0 ? (
          <div className="glass-card rounded-3xl p-8 text-center">
            <p className="text-sm text-slate-300">
              No other public mentors have listed teaching skills yet.
            </p>
            <Link to="/explore-skills" className="btn-secondary mt-4 py-2 text-xs">
              Explore All 19 Categories
            </Link>
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {(summary?.suggested_mentors || []).map((mentor, idx) => (
              <MentorCard
                key={mentor.id}
                mentor={mentor}
                index={idx}
                onConnect={handleConnect}
                connectingId={connectingId}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
