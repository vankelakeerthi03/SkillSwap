import { motion } from 'framer-motion'
import { ArrowRight, BookOpen, Compass, Search, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useToast } from '../context/ToastContext'
import { extractApiError, skillsApi } from '../services/api'
import { getCategoryIcon } from '../utils/skillIcons'

export function ExploreSkills() {
  const { showToast } = useToast()
  const [categories, setCategories] = useState([])
  const [skills, setSkills] = useState([])
  const [totalCount, setTotalCount] = useState(0)
  const [loadingCats, setLoadingCats] = useState(true)
  const [loadingSkills, setLoadingSkills] = useState(true)

  const [selectedCategory, setSelectedCategory] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [sortBy, setSortBy] = useState('popular')

  useEffect(() => {
    const id = setTimeout(() => setDebouncedSearch(searchInput.trim()), 320)
    return () => clearTimeout(id)
  }, [searchInput])

  useEffect(() => {
    skillsApi
      .getCategories()
      .then((res) => setCategories(res.data))
      .catch((err) => showToast(extractApiError(err, 'Could not load categories.'), 'error'))
      .finally(() => setLoadingCats(false))
  }, [showToast])

  useEffect(() => {
    setLoadingSkills(true)
    skillsApi
      .explore({
        search: debouncedSearch || undefined,
        category: selectedCategory || undefined,
        sort: sortBy,
      })
      .then((res) => {
        setSkills(res.data.results || [])
        setTotalCount(res.data.count || 0)
      })
      .catch((err) => showToast(extractApiError(err, 'Could not load skills.'), 'error'))
      .finally(() => setLoadingSkills(false))
  }, [debouncedSearch, selectedCategory, sortBy, showToast])

  return (
    <div className="mx-auto max-w-7xl space-y-8">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-pink-400">
            Skill Directory
          </p>
          <h1 className="mt-1 font-display text-3xl font-extrabold text-white sm:text-4xl">
            Explore Skills
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-400">
            Browse all 19 community categories and real skills listed by SkillSwap members. Counts update live from PostgreSQL.
          </p>
        </div>
        <Link to="/my-skills" className="btn-primary shrink-0">
          Add Your Skill
        </Link>
      </div>

      {/* Search & Sort Bar */}
      <div className="glass-panel flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
          <input
            id="explore-skills-search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search skills by name or topic (e.g. Python, SQL, Design)..."
            className="input-field pl-10"
          />
        </div>

        <select
          aria-label="Sort skills"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          className="input-field sm:w-52"
        >
          <option value="popular" className="bg-navy-900">Most Popular</option>
          <option value="mentors" className="bg-navy-900">Most Mentors</option>
          <option value="learners" className="bg-navy-900">Most Learners</option>
          <option value="name" className="bg-navy-900">Alphabetical (A–Z)</option>
        </select>

        {(selectedCategory || searchInput) && (
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('')
              setSearchInput('')
            }}
            className="btn-secondary py-2.5 text-xs"
          >
            Clear
          </button>
        )}
      </div>

      {/* 19 Seeded Categories */}
      <section>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-white">
            Categories ({categories.length || 19})
          </h2>
          {selectedCategory && (
            <button
              type="button"
              onClick={() => setSelectedCategory('')}
              className="text-xs font-semibold text-pink-300 hover:text-pink-200"
            >
              Show all categories
            </button>
          )}
        </div>

        {loadingCats ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {Array.from({ length: 10 }).map((_, idx) => (
              <div key={idx} className="skeleton h-20 rounded-2xl" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {categories.map((cat) => {
              const Icon = getCategoryIcon(cat.icon)
              const active = selectedCategory === cat.slug
              return (
                <motion.button
                  key={cat.id}
                  type="button"
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => setSelectedCategory(active ? '' : cat.slug)}
                  className={`flex flex-col items-start rounded-2xl border p-3.5 text-left transition ${
                    active
                      ? 'border-pink-400/60 bg-gradient-to-br from-violet-600/30 to-pink-500/20 shadow-glow-pink'
                      : 'border-white/[0.08] bg-navy-900/60 hover:border-violet-400/40'
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/[0.06] text-violet-300">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="text-[11px] font-semibold text-slate-400">
                      {cat.mentor_count}M · {cat.learner_count}L
                    </span>
                  </div>
                  <p className="mt-2.5 line-clamp-1 text-sm font-semibold text-white">{cat.name}</p>
                </motion.button>
              )
            })}
          </div>
        )}
      </section>

      {/* Live Listed Skills */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-white">
            Active Community Skills ({totalCount})
          </h2>
        </div>

        {loadingSkills ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="skeleton h-40 rounded-3xl" />
            ))}
          </div>
        ) : skills.length === 0 ? (
          <div className="glass-panel rounded-3xl p-12 text-center">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-500/20 text-violet-300">
              <Compass className="h-7 w-7" />
            </span>
            <h3 className="mt-4 font-display text-xl font-bold text-white">
              No skills listed for this filter yet
            </h3>
            <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
              Every skill here comes directly from real members. Be the first to add one in this category!
            </p>
            <Link to="/my-skills" className="btn-primary mt-6 py-2.5 text-xs">
              List a Skill
            </Link>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {skills.map((skill, idx) => {
              const Icon = getCategoryIcon(skill.category?.icon)
              return (
                <motion.div
                  key={`${skill.normalized_name}-${skill.category?.id}`}
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(idx * 0.04, 0.25) }}
                  whileHover={{ y: -3 }}
                  className="glass-card flex flex-col rounded-3xl p-5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-violet-500/20 text-violet-300">
                        <Icon className="h-5 w-5" />
                      </span>
                      <div>
                        <h3 className="font-display text-base font-bold text-white">{skill.name}</h3>
                        <p className="text-xs text-slate-400">{skill.category?.name}</p>
                      </div>
                    </div>
                  </div>

                  {skill.description && (
                    <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-slate-400">
                      {skill.description}
                    </p>
                  )}

                  <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-slate-300">
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 text-violet-300" />
                      {skill.mentor_count} mentor{skill.mentor_count === 1 ? '' : 's'}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <BookOpen className="h-3.5 w-3.5 text-pink-300" />
                      {skill.learner_count} learner{skill.learner_count === 1 ? '' : 's'}
                    </span>
                  </div>

                  <Link
                    to={`/skills/${skill.id}`}
                    className="mt-auto inline-flex items-center gap-1.5 border-t border-white/[0.08] pt-3.5 text-xs font-semibold text-violet-300 transition hover:text-pink-300"
                  >
                    View Mentors &amp; Learners
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </motion.div>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
