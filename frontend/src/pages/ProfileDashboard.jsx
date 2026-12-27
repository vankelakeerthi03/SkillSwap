import { motion } from 'framer-motion'
import {
  BadgeCheck,
  BookOpen,
  CheckCircle2,
  Clock,
  Edit3,
  Globe,
  MapPin,
  Plus,
  Shield,
  Sparkles,
  Target,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CircularProgress } from '../components/CircularProgress'
import { useToast } from '../context/ToastContext'
import { extractApiError, profilesApi } from '../services/api'
import { getCategoryIcon, LEARNING_STYLES, PROFICIENCY_META } from '../utils/skillIcons'

export function ProfileDashboard() {
  const { showToast } = useToast()
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    profilesApi
      .getMe()
      .then((res) => setProfile(res.data))
      .catch((err) => showToast(extractApiError(err, 'Failed to load profile.'), 'error'))
      .finally(() => setLoading(false))
  }, [showToast])

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="skeleton h-48 w-full rounded-3xl" />
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="skeleton h-64 rounded-3xl" />
          <div className="skeleton h-64 rounded-3xl" />
        </div>
      </div>
    )
  }

  if (!profile) {
    return (
      <div className="glass-panel rounded-3xl p-10 text-center">
        <p className="text-slate-300">Could not load your profile right now.</p>
      </div>
    )
  }

  const styleLabel =
    LEARNING_STYLES.find((s) => s.value === profile.preferred_learning_style)?.label ||
    profile.preferred_learning_style
  const completion = profile.completion || { percentage: 0, missing_sections: [], completed_sections: [] }

  const SkillGroup = ({ title, skills, emptyText, accent }) => (
    <section className="glass-card rounded-3xl p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-lg font-bold text-white">{title}</h2>
        <Link
          to="/my-skills"
          className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-violet-200 transition hover:border-pink-400/40 hover:text-white"
        >
          <Plus className="h-3.5 w-3.5" />
          Manage
        </Link>
      </div>

      {skills.length === 0 ? (
        <div className="mt-5 rounded-2xl border border-dashed border-white/15 bg-navy-900/40 p-6 text-center">
          <p className="text-sm text-slate-400">{emptyText}</p>
          <Link to="/my-skills" className="btn-secondary mt-3 py-2 text-xs">
            Add Skill
          </Link>
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {skills.map((skill) => {
            const Icon = getCategoryIcon(skill.category_icon)
            const meta = PROFICIENCY_META[skill.proficiency_level] || PROFICIENCY_META.BEGINNER
            return (
              <motion.div
                key={skill.id}
                whileHover={{ x: 3 }}
                className="rounded-2xl border border-white/[0.08] bg-navy-900/60 p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${accent}`}>
                      <Icon className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="font-semibold text-white">{skill.name}</p>
                      <p className="text-xs text-slate-400">
                        {skill.category_name}
                        {skill.experience_duration ? ` · ${skill.experience_duration}` : ''}
                      </p>
                    </div>
                  </div>
                  <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${meta.color}`}>
                    {meta.label}
                  </span>
                </div>
                <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${meta.percent}%` }}
                    transition={{ duration: 0.7 }}
                    className="h-full rounded-full bg-gradient-to-r from-violet-500 to-pink-500"
                  />
                </div>
                {(skill.description || skill.learning_goal) && (
                  <p className="mt-2.5 text-xs leading-relaxed text-slate-400">
                    {skill.description || skill.learning_goal}
                  </p>
                )}
              </motion.div>
            )
          })}
        </div>
      )}
    </section>
  )

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Profile Hero Header */}
      <motion.section
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-panel rounded-3xl p-6 sm:p-8"
      >
        <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <motion.div
              whileHover={{ scale: 1.04 }}
              className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-3xl border border-violet-400/35 bg-gradient-to-br from-violet-600/40 to-pink-500/40 shadow-glow"
            >
              {profile.profile_picture_url ? (
                <img
                  src={profile.profile_picture_url}
                  alt={profile.full_name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="font-display text-3xl font-extrabold text-white">
                  {(profile.full_name || 'U')[0].toUpperCase()}
                </span>
              )}
            </motion.div>

            <div className="min-w-0">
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
                {profile.headline || 'Add a headline so peers know what you teach or want to learn.'}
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
                <span className="inline-flex items-center gap-1.5">
                  <Shield className="h-3.5 w-3.5 text-emerald-300" />
                  {profile.is_public ? 'Public Profile' : 'Private Profile'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-5 self-start md:self-center">
            <CircularProgress percentage={completion.percentage} size={92} strokeWidth={8} />
            <div className="flex flex-col gap-2">
              <Link to="/profile/edit" id="edit-profile-btn" className="btn-primary py-2.5 text-xs sm:text-sm">
                <Edit3 className="h-4 w-4" />
                Edit Profile
              </Link>
              <Link
                to={`/profiles/${profile.id}`}
                className="btn-secondary py-2 text-xs"
              >
                Preview Public
              </Link>
            </div>
          </div>
        </div>

        {/* Missing profile checklist */}
        {completion.missing_sections?.length > 0 && (
          <div className="mt-6 rounded-2xl border border-violet-400/20 bg-violet-500/10 p-4">
            <p className="text-xs font-semibold text-violet-200">
              Complete these items to stand out in mentor discovery ({completion.completed_count}/
              {completion.total_sections} done):
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {completion.missing_sections.map((item) => (
                <Link
                  key={item.key}
                  to={item.key === 'skills' ? '/my-skills' : '/profile/edit'}
                  className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-navy-900/70 px-3 py-1 text-xs text-slate-200 transition hover:border-pink-400/50 hover:text-white"
                >
                  <Plus className="h-3 w-3 text-pink-300" />
                  {item.label}
                </Link>
              ))}
            </div>
          </div>
        )}
      </motion.section>

      {/* Skills grid */}
      <div className="grid gap-6 lg:grid-cols-2">
        <SkillGroup
          title="Skills I Can Teach"
          skills={profile.teach_skills || []}
          emptyText="You haven't added any teaching skills yet. Share what you know to mentor others!"
          accent="bg-violet-500/20 text-violet-300"
        />
        <SkillGroup
          title="Skills I Want to Learn"
          skills={profile.learn_skills || []}
          emptyText="No learning skills added yet. Tell mentors what you'd love to learn next."
          accent="bg-pink-500/20 text-pink-300"
        />
      </div>

      {/* About, Goals, Teaching Experience & Preferences */}
      <div className="grid gap-6 lg:grid-cols-3">
        <section className="glass-card rounded-3xl p-6 lg:col-span-2">
          <div className="space-y-5">
            <div>
              <h2 className="flex items-center gap-2 font-display text-lg font-bold text-white">
                <Sparkles className="h-4 w-4 text-violet-300" />
                About Me
              </h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-300">
                {profile.bio || 'Share your story, background, and what motivates you to learn or teach.'}
              </p>
            </div>
            <div className="border-t border-white/[0.08] pt-5">
              <h3 className="flex items-center gap-2 font-display text-base font-bold text-white">
                <Target className="h-4 w-4 text-pink-300" />
                Learning Goals
              </h3>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-400">
                {profile.learning_goals || 'No learning goals added yet.'}
              </p>
            </div>
            {profile.teaching_experience && (
              <div className="border-t border-white/[0.08] pt-5">
                <h3 className="flex items-center gap-2 font-display text-base font-bold text-white">
                  <BookOpen className="h-4 w-4 text-sky-300" />
                  Teaching Experience
                </h3>
                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-400">
                  {profile.teaching_experience}
                </p>
              </div>
            )}
          </div>
        </section>

        <section className="glass-card rounded-3xl p-6">
          <h2 className="font-display text-lg font-bold text-white">Preferences &amp; Availability</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex justify-between gap-2 border-b border-white/[0.06] pb-2.5">
              <dt className="text-slate-400">Experience</dt>
              <dd className="font-medium text-white">{profile.experience_level}</dd>
            </div>
            <div className="flex justify-between gap-2 border-b border-white/[0.06] pb-2.5">
              <dt className="text-slate-400">Learning Style</dt>
              <dd className="text-right font-medium text-white">{styleLabel}</dd>
            </div>
            <div className="flex justify-between gap-2 border-b border-white/[0.06] pb-2.5">
              <dt className="text-slate-400">Session Length</dt>
              <dd className="font-medium text-white">{profile.preferred_session_duration} min</dd>
            </div>
            <div className="pt-1">
              <dt className="text-slate-400">Availability</dt>
              <dd className="mt-2 flex flex-wrap gap-1.5">
                {profile.availability?.length > 0 ? (
                  profile.availability.map((slot) => (
                    <span
                      key={slot}
                      className="rounded-full border border-violet-400/25 bg-violet-500/10 px-2.5 py-1 text-xs text-violet-200"
                    >
                      {slot}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-slate-500">Not set yet</span>
                )}
              </dd>
            </div>
            <div className="border-t border-white/[0.06] pt-3">
              <dt className="text-xs text-slate-400">Completed Sections</dt>
              <dd className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {completion.completed_count} of {completion.total_sections} completed
              </dd>
            </div>
          </dl>
        </section>
      </div>
    </div>
  )
}
