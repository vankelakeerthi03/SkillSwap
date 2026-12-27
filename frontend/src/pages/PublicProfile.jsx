import { motion } from 'framer-motion'
import {
  ArrowLeft,
  BadgeCheck,
  BookOpen,
  Check,
  Clock,
  Globe,
  MapPin,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { connectionsApi, extractApiError, profilesApi } from '../services/api'
import { LEARNING_STYLES, PROFICIENCY_META } from '../utils/skillIcons'

export function PublicProfile() {
  const { id } = useParams()
  const { user, isAuthenticated } = useAuth()
  const { showToast } = useToast()
  const navigate = useNavigate()

  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  const fetchProfile = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const { data } = await profilesApi.getPublicProfile(id)
      setProfile(data)
    } catch (err) {
      setError(extractApiError(err, 'Profile not found or private.'))
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    fetchProfile()
  }, [fetchProfile])

  const handleConnect = async () => {
    if (!isAuthenticated) {
      navigate('/login')
      return
    }
    setBusy(true)
    try {
      await connectionsApi.sendRequest(profile.user_id, message)
      showToast('Connection request sent!', 'success')
      setMessage('')
      await fetchProfile()
    } catch (err) {
      showToast(extractApiError(err, 'Could not send connection request.'), 'error')
    } finally {
      setBusy(false)
    }
  }

  const handleAction = async (action) => {
    const connId = profile?.connection_status?.id
    if (!connId) return
    setBusy(true)
    try {
      if (action === 'accept') await connectionsApi.accept(connId)
      if (action === 'reject') await connectionsApi.reject(connId)
      if (action === 'cancel') await connectionsApi.cancel(connId)
      showToast(`Connection ${action}ed.`, 'success')
      await fetchProfile()
    } catch (err) {
      showToast(extractApiError(err, 'Action failed.'), 'error')
    } finally {
      setBusy(false)
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="skeleton h-52 rounded-3xl" />
        <div className="skeleton h-72 rounded-3xl" />
      </div>
    )
  }

  if (error || !profile) {
    return (
      <div className="mx-auto max-w-lg glass-panel rounded-3xl p-10 text-center">
        <h1 className="font-display text-2xl font-bold text-white">Profile Unavailable</h1>
        <p className="mt-2 text-sm text-slate-400">{error || 'This profile could not be loaded.'}</p>
        <Link to="/explore-mentors" className="btn-secondary mt-6">
          <ArrowLeft className="h-4 w-4" />
          Back to Mentors
        </Link>
      </div>
    )
  }

  const isSelf = isAuthenticated && user?.id === profile.user_id
  const conn = profile.connection_status
  const styleLabel =
    LEARNING_STYLES.find((s) => s.value === profile.preferred_learning_style)?.label ||
    profile.preferred_learning_style

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <button
        type="button"
        onClick={() => navigate(-1)}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-300 hover:text-pink-300"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back
      </button>

      <motion.section
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-panel rounded-3xl p-6 sm:p-8"
      >
        <div className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-3xl border border-violet-400/35 bg-gradient-to-br from-violet-600/40 to-pink-500/40 shadow-glow">
              {profile.profile_picture_url ? (
                <img
                  src={profile.profile_picture_url}
                  alt={profile.full_name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="font-display text-3xl font-extrabold text-white">
                  {(profile.full_name || 'M')[0].toUpperCase()}
                </span>
              )}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-2xl font-extrabold text-white sm:text-3xl">
                  {profile.full_name}
                </h1>
                {profile.is_email_verified && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                    <BadgeCheck className="h-3.5 w-3.5" />
                    Verified
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-sm text-slate-300">
                {profile.headline || 'SkillSwap Community Member'}
              </p>
              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-400">
                {profile.location && (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-pink-300" />
                    {profile.location}
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-violet-300" />
                  {profile.timezone || 'UTC'}
                </span>
                {profile.languages?.length > 0 && (
                  <span className="inline-flex items-center gap-1.5">
                    <Globe className="h-3.5 w-3.5 text-sky-300" />
                    {profile.languages.join(', ')}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="w-full max-w-xs shrink-0 space-y-2.5">
            {isSelf ? (
              <Link to="/profile/edit" className="btn-secondary w-full">
                Edit Your Profile
              </Link>
            ) : conn?.status === 'ACCEPTED' ? (
              <div className="flex items-center justify-center gap-2 rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-4 py-3 text-sm font-semibold text-emerald-300">
                <UserCheck className="h-4 w-4" />
                Connected
              </div>
            ) : conn?.status === 'PENDING' && conn.direction === 'INCOMING' ? (
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleAction('accept')}
                  className="btn-primary flex-1 py-2.5 text-xs"
                >
                  <Check className="h-4 w-4" />
                  Accept
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleAction('reject')}
                  className="btn-secondary flex-1 py-2.5 text-xs"
                >
                  <X className="h-4 w-4" />
                  Reject
                </button>
              </div>
            ) : conn?.status === 'PENDING' && conn.direction === 'OUTGOING' ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => handleAction('cancel')}
                className="btn-secondary w-full py-2.5 text-xs"
              >
                Cancel Pending Request
              </button>
            ) : (
              <div className="space-y-2">
                {isAuthenticated && (
                  <input
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    maxLength={280}
                    placeholder="Optional intro note..."
                    className="input-field py-2 text-xs"
                  />
                )}
                <button
                  id="connect-profile-btn"
                  type="button"
                  disabled={busy}
                  onClick={handleConnect}
                  className="btn-primary w-full py-2.5 text-sm"
                >
                  <UserPlus className="h-4 w-4" />
                  {busy ? 'Sending...' : 'Connect'}
                </button>
              </div>
            )}
          </div>
        </div>
      </motion.section>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <section className="glass-card rounded-3xl p-6">
            <h2 className="font-display text-lg font-bold text-white">Skills They Can Teach</h2>
            {profile.teach_skills?.length > 0 ? (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {profile.teach_skills.map((skill) => {
                  const meta = PROFICIENCY_META[skill.proficiency_level] || PROFICIENCY_META.BEGINNER
                  return (
                    <div key={skill.id} className="rounded-2xl border border-white/[0.08] bg-navy-900/60 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-white">{skill.name}</p>
                          <p className="text-[11px] text-slate-400">{skill.category_name}</p>
                        </div>
                        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${meta.color}`}>
                          {meta.label}
                        </span>
                      </div>
                      {skill.experience_duration && (
                        <p className="mt-2 text-xs text-slate-400">Experience: {skill.experience_duration}</p>
                      )}
                      {skill.description && (
                        <p className="mt-1.5 text-xs text-slate-300">{skill.description}</p>
                      )}
                    </div>
                  )
                })}
              </div>
            ) : (
              <p className="mt-3 text-sm text-slate-400">No public teaching skills listed yet.</p>
            )}
          </section>

          {profile.learn_skills?.length > 0 && (
            <section className="glass-card rounded-3xl p-6">
              <h2 className="font-display text-lg font-bold text-white">Learning Interests</h2>
              <div className="mt-4 flex flex-wrap gap-2">
                {profile.learn_skills.map((skill) => (
                  <span
                    key={skill.id}
                    className="rounded-full border border-pink-400/30 bg-pink-500/10 px-3 py-1 text-xs font-semibold text-pink-200"
                  >
                    {skill.name} · {skill.proficiency_level}
                  </span>
                ))}
              </div>
            </section>
          )}

          <section className="glass-card rounded-3xl p-6">
            <h2 className="font-display text-lg font-bold text-white">About</h2>
            <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-300">
              {profile.bio || 'No bio added yet.'}
            </p>
            {profile.teaching_experience && (
              <div className="mt-5 border-t border-white/[0.08] pt-4">
                <h3 className="flex items-center gap-2 font-display text-sm font-bold text-white">
                  <BookOpen className="h-4 w-4 text-violet-300" />
                  Teaching Experience
                </h3>
                <p className="mt-1.5 whitespace-pre-line text-sm text-slate-400">
                  {profile.teaching_experience}
                </p>
              </div>
            )}
          </section>
        </div>

        <aside className="space-y-6">
          <section className="glass-card rounded-3xl p-6">
            <h2 className="font-display text-base font-bold text-white">Session Details</h2>
            <dl className="mt-4 space-y-3 text-xs">
              <div className="flex justify-between gap-2 border-b border-white/[0.06] pb-2">
                <dt className="text-slate-400">Experience Level</dt>
                <dd className="font-semibold text-white">{profile.experience_level}</dd>
              </div>
              <div className="flex justify-between gap-2 border-b border-white/[0.06] pb-2">
                <dt className="text-slate-400">Style</dt>
                <dd className="text-right font-semibold text-white">{styleLabel}</dd>
              </div>
              <div className="flex justify-between gap-2 border-b border-white/[0.06] pb-2">
                <dt className="text-slate-400">Duration</dt>
                <dd className="font-semibold text-white">{profile.preferred_session_duration} min</dd>
              </div>
              <div className="flex justify-between gap-2 border-b border-white/[0.06] pb-2">
                <dt className="text-slate-400">Rating</dt>
                <dd className="font-semibold text-slate-300">
                  {profile.average_rating ?? 'No reviews yet'}
                </dd>
              </div>
            </dl>

            <div className="mt-4">
              <p className="text-xs font-semibold text-slate-400">Availability</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {profile.availability?.length > 0 ? (
                  profile.availability.map((slot) => (
                    <span
                      key={slot}
                      className="rounded-full border border-violet-400/25 bg-violet-500/10 px-2.5 py-1 text-[11px] text-violet-200"
                    >
                      {slot}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-slate-500">Flexible / Not specified</span>
                )}
              </div>
            </div>
          </section>
        </aside>
      </div>
    </div>
  )
}
