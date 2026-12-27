import { motion } from 'framer-motion'
import { ArrowLeft, BadgeCheck, BookOpen, Globe, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useToast } from '../context/ToastContext'
import { extractApiError, skillsApi } from '../services/api'
import { getCategoryIcon, PROFICIENCY_META } from '../utils/skillIcons'

export function SkillDetails() {
  const { id } = useParams()
  const { showToast } = useToast()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [proficiency, setProficiency] = useState('')
  const [language, setLanguage] = useState('')

  useEffect(() => {
    setLoading(true)
    skillsApi
      .getDetails(id, {
        proficiency: proficiency || undefined,
        language: language.trim() || undefined,
      })
      .then((res) => setData(res.data))
      .catch((err) => showToast(extractApiError(err, 'Could not load skill details.'), 'error'))
      .finally(() => setLoading(false))
  }, [id, proficiency, language, showToast])

  if (loading && !data) {
    return (
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="skeleton h-40 rounded-3xl" />
        <div className="grid gap-4 md:grid-cols-2">
          <div className="skeleton h-48 rounded-3xl" />
          <div className="skeleton h-48 rounded-3xl" />
        </div>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="glass-panel mx-auto max-w-lg rounded-3xl p-10 text-center">
        <h1 className="font-display text-2xl font-bold text-white">Skill not found</h1>
        <Link to="/explore-skills" className="btn-secondary mt-5">
          <ArrowLeft className="h-4 w-4" />
          Back to Explore Skills
        </Link>
      </div>
    )
  }

  const Icon = getCategoryIcon(data.category?.icon)

  const PersonCard = ({ person, isMentor }) => {
    const meta = PROFICIENCY_META[person.proficiency_level] || PROFICIENCY_META.BEGINNER
    return (
      <motion.div
        whileHover={{ y: -3 }}
        className="glass-card flex flex-col rounded-2xl p-5"
      >
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-violet-600/35 to-pink-500/35 font-display font-bold text-white">
            {person.profile_picture_url ? (
              <img
                src={person.profile_picture_url}
                alt={person.full_name}
                className="h-full w-full object-cover"
              />
            ) : (
              (person.full_name || 'M')[0].toUpperCase()
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <Link
                to={`/profiles/${person.user_id}`}
                className="truncate font-display text-base font-bold text-white hover:text-pink-300"
              >
                {person.full_name}
              </Link>
              {person.is_email_verified && <BadgeCheck className="h-4 w-4 shrink-0 text-emerald-400" />}
            </div>
            <p className="line-clamp-1 text-xs text-slate-400">
              {person.headline || (isMentor ? 'Peer mentor' : 'SkillSwap learner')}
            </p>
          </div>
          <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${meta.color}`}>
            {meta.label}
          </span>
        </div>

        {(person.description || person.learning_goal) && (
          <p className="mt-3 line-clamp-2 text-xs text-slate-300">
            {person.description || person.learning_goal}
          </p>
        )}

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <span className="inline-flex items-center gap-1">
            <Globe className="h-3.5 w-3.5 text-violet-300" />
            {person.languages?.length ? person.languages.join(', ') : 'Languages not set'}
          </span>
          <Link
            to={`/profiles/${person.user_id}`}
            className="font-semibold text-pink-300 hover:text-pink-200"
          >
            View Profile
          </Link>
        </div>
      </motion.div>
    )
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <Link
        to="/explore-skills"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-300 hover:text-pink-300"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Explore Skills
      </Link>

      <section className="glass-panel rounded-3xl p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600/35 to-pink-500/30 text-white shadow-glow">
              <Icon className="h-7 w-7" />
            </span>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-pink-300">
                {data.category?.name}
              </p>
              <h1 className="mt-1 font-display text-3xl font-extrabold text-white">{data.name}</h1>
              <p className="mt-2 max-w-2xl text-sm text-slate-300">{data.description}</p>
            </div>
          </div>

          <div className="flex gap-4 text-center">
            <div className="rounded-2xl border border-white/10 bg-navy-900/60 px-4 py-2.5">
              <p className="font-display text-2xl font-extrabold text-violet-300">{data.mentor_count}</p>
              <p className="text-[11px] text-slate-400">Mentors</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-navy-900/60 px-4 py-2.5">
              <p className="font-display text-2xl font-extrabold text-pink-300">{data.learner_count}</p>
              <p className="text-[11px] text-slate-400">Learners</p>
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="mt-6 grid gap-3 border-t border-white/[0.08] pt-5 sm:grid-cols-2 lg:max-w-lg">
          <select
            aria-label="Filter by proficiency"
            value={proficiency}
            onChange={(e) => setProficiency(e.target.value)}
            className="input-field py-2 text-xs"
          >
            <option value="" className="bg-navy-900">All Proficiencies</option>
            <option value="BEGINNER" className="bg-navy-900">Beginner</option>
            <option value="INTERMEDIATE" className="bg-navy-900">Intermediate</option>
            <option value="ADVANCED" className="bg-navy-900">Advanced</option>
            <option value="EXPERT" className="bg-navy-900">Expert</option>
          </select>
          <input
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            placeholder="Filter by language..."
            className="input-field py-2 text-xs"
          />
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="flex items-center gap-2 font-display text-xl font-bold text-white">
          <Users className="h-5 w-5 text-violet-300" />
          Available Mentors ({data.mentors?.length || 0})
        </h2>
        {data.mentors?.length > 0 ? (
          <div className="grid gap-4 md:grid-cols-2">
            {data.mentors.map((m) => (
              <PersonCard key={m.user_id} person={m} isMentor />
            ))}
          </div>
        ) : (
          <div className="glass-card rounded-2xl p-8 text-center text-sm text-slate-400">
            No public mentors match this filter yet.
          </div>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="flex items-center gap-2 font-display text-xl font-bold text-white">
          <BookOpen className="h-5 w-5 text-pink-300" />
          Interested Learners ({data.learners?.length || 0})
        </h2>
        {data.learners?.length > 0 ? (
          <div className="grid gap-4 md:grid-cols-2">
            {data.learners.map((l) => (
              <PersonCard key={l.user_id} person={l} isMentor={false} />
            ))}
          </div>
        ) : (
          <div className="glass-card rounded-2xl p-8 text-center text-sm text-slate-400">
            No public learners listed for this filter yet.
          </div>
        )}
      </section>
    </div>
  )
}
