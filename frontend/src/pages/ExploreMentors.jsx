import { AnimatePresence, motion } from 'framer-motion'
import { ChevronLeft, ChevronRight, Search, SlidersHorizontal, Users } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { MentorCard } from '../components/MentorCard'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { connectionsApi, extractApiError, matchingApi, profilesApi, skillsApi } from '../services/api'
import { AVAILABILITY_OPTIONS } from '../utils/skillIcons'

export function ExploreMentors() {
  const { isAuthenticated } = useAuth()
  const { showToast } = useToast()
  const navigate = useNavigate()

  const [categories, setCategories] = useState([])
  const [mentors, setMentors] = useState([])
  const [recommendations, setRecommendations] = useState([])
  const [recommendationsLoading, setRecommendationsLoading] = useState(false)

  const [totalCount, setTotalCount] = useState(0)
  const [page, setPage] = useState(1)
  const [hasNext, setHasNext] = useState(false)
  const [hasPrev, setHasPrev] = useState(false)
  const [loading, setLoading] = useState(true)
  const [filtersOpen, setFiltersOpen] = useState(true)
  const [connectingId, setConnectingId] = useState(null)

  const [searchInput, setSearchInput] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [filters, setFilters] = useState({
    category: '',
    proficiency: '',
    experience_level: '',
    language: '',
    availability: '',
    gender_preference: '',
  })

  useEffect(() => {
    const id = setTimeout(() => {
      setDebouncedSearch(searchInput.trim())
      setPage(1)
    }, 320)
    return () => clearTimeout(id)
  }, [searchInput])

  useEffect(() => {
    skillsApi.getCategories().then((res) => setCategories(res.data)).catch(() => {})
  }, [])

  const fetchRecommendations = useCallback(async () => {
    if (!isAuthenticated) {
      setRecommendations([])
      return
    }
    setRecommendationsLoading(true)
    try {
      const { data } = await matchingApi.getRecommendations({ limit: 6 })
      setRecommendations(data.results || [])
    } catch (err) {
      showToast(extractApiError(err, 'Could not load smart recommendations.'), 'error')
    } finally {
      setRecommendationsLoading(false)
    }
  }, [isAuthenticated, showToast])

  useEffect(() => {
    fetchRecommendations()
  }, [fetchRecommendations])

  const fetchMentors = useCallback(async () => {
    setLoading(true)
    try {
      const params = {
        page,
        page_size: 12,
        search: debouncedSearch || undefined,
        category: filters.category || undefined,
        proficiency: filters.proficiency || undefined,
        experience_level: filters.experience_level || undefined,
        language: filters.language.trim() || undefined,
        availability: filters.availability || undefined,
        gender_preference: filters.gender_preference || undefined,
      }
      const { data } = await profilesApi.exploreMentors(params)
      setMentors(data.results || [])
      setTotalCount(data.count || 0)
      setHasNext(Boolean(data.next))
      setHasPrev(Boolean(data.previous))
    } catch (err) {
      showToast(extractApiError(err, 'Could not load mentors.'), 'error')
    } finally {
      setLoading(false)
    }
  }, [page, debouncedSearch, filters, showToast])

  useEffect(() => {
    fetchMentors()
  }, [fetchMentors])

  const updateFilter = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }))
    setPage(1)
  }

  const handleConnect = async (mentor) => {
    if (!isAuthenticated) {
      navigate('/login')
      return
    }
    setConnectingId(mentor.user_id)
    try {
      await connectionsApi.sendRequest(mentor.user_id)
      showToast(`Connection request sent to ${mentor.full_name}!`, 'success')
      await fetchMentors()
    } catch (err) {
      showToast(extractApiError(err, 'Could not send connection request.'), 'error')
    } finally {
      setConnectingId(null)
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-violet-300">
            Mentor Discovery
          </p>
          <h1 className="mt-1 font-display text-3xl font-extrabold text-white sm:text-4xl">
            Explore Mentors
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Showing {totalCount} real public mentor{totalCount === 1 ? '' : 's'} with backend pagination and voluntary privacy controls.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setFiltersOpen((prev) => !prev)}
          className="btn-secondary shrink-0 py-2.5 text-xs"
        >
          <SlidersHorizontal className="h-4 w-4" />
          {filtersOpen ? 'Hide Filters' : 'Show Filters'}
        </button>
      </div>

      {/* Search + Expandable Filter Panel */}
      <div className="glass-panel rounded-3xl p-4 sm:p-5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
          <input
            id="explore-mentors-search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search mentors by name, headline, bio, or teaching skill..."
            className="input-field pl-10"
          />
        </div>

        <AnimatePresence initial={false}>
          {filtersOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div className="mt-4 grid gap-3 border-t border-white/[0.08] pt-4 sm:grid-cols-2 lg:grid-cols-3">
                <select
                  aria-label="Category"
                  value={filters.category}
                  onChange={(e) => updateFilter('category', e.target.value)}
                  className="input-field py-2.5 text-xs"
                >
                  <option value="" className="bg-navy-900">All Categories</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.slug} className="bg-navy-900">
                      {cat.name}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Skill proficiency"
                  value={filters.proficiency}
                  onChange={(e) => updateFilter('proficiency', e.target.value)}
                  className="input-field py-2.5 text-xs"
                >
                  <option value="" className="bg-navy-900">Any Skill Proficiency</option>
                  <option value="BEGINNER" className="bg-navy-900">Beginner</option>
                  <option value="INTERMEDIATE" className="bg-navy-900">Intermediate</option>
                  <option value="ADVANCED" className="bg-navy-900">Advanced</option>
                  <option value="EXPERT" className="bg-navy-900">Expert</option>
                </select>

                <select
                  aria-label="Experience level"
                  value={filters.experience_level}
                  onChange={(e) => updateFilter('experience_level', e.target.value)}
                  className="input-field py-2.5 text-xs"
                >
                  <option value="" className="bg-navy-900">Any Experience Level</option>
                  <option value="BEGINNER" className="bg-navy-900">Beginner</option>
                  <option value="INTERMEDIATE" className="bg-navy-900">Intermediate</option>
                  <option value="ADVANCED" className="bg-navy-900">Advanced</option>
                  <option value="EXPERT" className="bg-navy-900">Expert</option>
                </select>

                <input
                  value={filters.language}
                  onChange={(e) => updateFilter('language', e.target.value)}
                  placeholder="Language (e.g. English, Telugu)"
                  className="input-field py-2.5 text-xs"
                />

                <select
                  aria-label="Availability"
                  value={filters.availability}
                  onChange={(e) => updateFilter('availability', e.target.value)}
                  className="input-field py-2.5 text-xs"
                >
                  <option value="" className="bg-navy-900">Any Availability</option>
                  {AVAILABILITY_OPTIONS.map((slot) => (
                    <option key={slot} value={slot} className="bg-navy-900">
                      {slot}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Gender preference"
                  value={filters.gender_preference}
                  onChange={(e) => updateFilter('gender_preference', e.target.value)}
                  className="input-field py-2.5 text-xs"
                >
                  <option value="" className="bg-navy-900">Gender Preference: Any Mentor</option>
                  <option value="FEMALE" className="bg-navy-900">Female Mentor (opt-in)</option>
                  <option value="MALE" className="bg-navy-900">Male Mentor (opt-in)</option>
                </select>
              </div>

              <div className="mt-3 flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('')
                    setFilters({
                      category: '',
                      proficiency: '',
                      experience_level: '',
                      language: '',
                      availability: '',
                      gender_preference: '',
                    })
                    setPage(1)
                  }}
                  className="text-xs font-semibold text-pink-300 hover:text-pink-200"
                >
                  Reset all filters
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Smart Matching Recommendations */}
      {isAuthenticated && (
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500/20 text-violet-300">
              <Users className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-display text-xl font-bold text-white">Smart Recommendations</h2>
              <p className="text-xs text-slate-400">Mentors ranked by your learning goals and compatibility.</p>
            </div>
          </div>

          {recommendationsLoading ? (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {[0, 1, 2].map((i) => <div key={i} className="skeleton h-48 rounded-3xl" />)}
            </div>
          ) : recommendations.length === 0 ? (
            <div className="glass-panel rounded-2xl p-5 text-sm text-slate-400">
              Add skills you want to learn in My Skills to receive personalized mentor recommendations.
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {recommendations.map((mentor, index) => (
                <motion.article
                  key={mentor.user_id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(index * 0.05, 0.25) }}
                  className="glass-card rounded-3xl p-5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="h-12 w-12 shrink-0 overflow-hidden rounded-2xl bg-violet-500/20">
                        {mentor.profile_picture_url ? (
                          <img src={mentor.profile_picture_url} alt={mentor.full_name} className="h-full w-full object-cover" />
                        ) : (
                          <div className="flex h-full items-center justify-center font-bold text-white">
                            {(mentor.full_name || 'M')[0].toUpperCase()}
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <h3 className="truncate font-display font-bold text-white">{mentor.full_name}</h3>
                        <p className="line-clamp-2 text-xs text-slate-400">{mentor.headline || 'Peer mentor'}</p>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-1.5 text-sm font-bold text-emerald-300">
                      {mentor.match_percentage}%
                    </span>
                  </div>

                  <div className="mt-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-violet-300">Skills you can learn</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {(mentor.matched_skills || []).map((skill) => (
                        <span key={skill.name} className="rounded-full border border-violet-400/20 bg-violet-500/10 px-2.5 py-1 text-xs text-violet-200">
                          {skill.name} · {skill.proficiency_level}
                        </span>
                      ))}
                    </div>
                  </div>

                  {(mentor.match_reasons || []).length > 0 && (
                    <ul className="mt-3 space-y-1 text-xs text-slate-400">
                      {mentor.match_reasons.map((reason) => <li key={reason}>✓ {reason}</li>)}
                    </ul>
                  )}

                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/[0.08] pt-4">
                    <button
                      type="button"
                      onClick={() => navigate(`/mentors/${mentor.user_id}`)}
                      className="text-xs font-semibold text-violet-300 hover:text-pink-300"
                    >
                      View Profile
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(mentor.connection_status) || connectingId === mentor.user_id}
                      onClick={() => handleConnect({
                        user_id: mentor.user_id,
                        full_name: mentor.full_name,
                      })}
                      className="btn-primary px-3.5 py-2 text-xs disabled:opacity-50"
                    >
                      {mentor.connection_status === 'connected' ? 'Connected' :
                       mentor.connection_status === 'request_sent' ? 'Request Sent' :
                       mentor.connection_status === 'request_received' ? 'Request Received' :
                       connectingId === mentor.user_id ? 'Sending...' : 'Connect'}
                    </button>
                  </div>
                </motion.article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Results */}
      {loading ? (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="skeleton h-60 rounded-3xl" />
          ))}
        </div>
      ) : mentors.length === 0 ? (
        <div className="glass-panel rounded-3xl p-12 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-500/20 text-violet-300">
            <Users className="h-7 w-7" />
          </span>
          <h2 className="mt-4 font-display text-xl font-bold text-white">No mentors match yet</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
            Try clearing filters or be the first mentor to list teaching skills in your area of expertise.
          </p>
        </div>
      ) : (
        <>
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {mentors.map((mentor, index) => (
              <MentorCard
                key={mentor.id}
                mentor={mentor}
                index={index}
                onConnect={handleConnect}
                connectingId={connectingId}
              />
            ))}
          </div>

          {/* Pagination */}
          {(hasPrev || hasNext) && (
            <div className="flex items-center justify-center gap-3 pt-4">
              <button
                type="button"
                disabled={!hasPrev}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="btn-secondary py-2 text-xs disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </button>
              <span className="text-xs font-semibold text-slate-400">Page {page}</span>
              <button
                type="button"
                disabled={!hasNext}
                onClick={() => setPage((p) => p + 1)}
                className="btn-secondary py-2 text-xs disabled:opacity-40"
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
