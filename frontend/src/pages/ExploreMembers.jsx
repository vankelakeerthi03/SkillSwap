import { AnimatePresence, motion } from 'framer-motion'
import { ChevronLeft, ChevronRight, Search, SlidersHorizontal, Users } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { MemberCard } from '../components/MemberCard'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { connectionsApi, extractApiError, profilesApi, skillsApi } from '../services/api'
import { AVAILABILITY_OPTIONS } from '../utils/skillIcons'

export function ExploreMembers() {
  const { isAuthenticated } = useAuth()
  const { showToast } = useToast()
  const navigate = useNavigate()

  const [categories, setCategories] = useState([])
  const [members, setMembers] = useState([])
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
  })

  useEffect(() => {
    const id = setTimeout(() => {
      setDebouncedSearch(searchInput.trim())
      setPage(1)
    }, 320)
    return () => clearTimeout(id)
  }, [searchInput])

  useEffect(() => {
    skillsApi.getCategories()
      .then((res) => setCategories(res.data))
      .catch(() => {})
  }, [])

  const fetchMembers = useCallback(async () => {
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
      }
      const { data } = await profilesApi.exploreMembers(params)
      setMembers(data.results || [])
      setTotalCount(data.count || 0)
      setHasNext(Boolean(data.next))
      setHasPrev(Boolean(data.previous))
    } catch (err) {
      showToast(extractApiError(err, 'Could not load community members.'), 'error')
    } finally {
      setLoading(false)
    }
  }, [page, debouncedSearch, filters, showToast])

  useEffect(() => {
    fetchMembers()
  }, [fetchMembers])

  const updateFilter = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }))
    setPage(1)
  }

  const handleConnect = async (member) => {
    if (!isAuthenticated) {
      navigate('/login')
      return
    }
    setConnectingId(member.user_id)
    try {
      await connectionsApi.sendRequest(member.user_id)
      showToast(`Connection request sent to ${member.full_name}!`, 'success')
      await fetchMembers()
    } catch (err) {
      showToast(extractApiError(err, 'Could not send connection request.'), 'error')
    } finally {
      setConnectingId(null)
    }
  }

  const clearFilters = () => {
    setSearchInput('')
    setDebouncedSearch('')
    setFilters({
      category: '',
      proficiency: '',
      experience_level: '',
      language: '',
      availability: '',
    })
    setPage(1)
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-pink-300">
            Community Discovery
          </p>
          <h1 className="mt-1 font-display text-3xl font-extrabold text-white sm:text-4xl">
            Explore Members
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-400">
            Meet learners and community members, discover shared interests, and connect with people learning new skills.
          </p>
          <p className="mt-2 text-xs text-violet-300">
            {totalCount} public member{totalCount === 1 ? '' : 's'} found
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

      <div className="glass-panel rounded-3xl p-4 sm:p-5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
          <input
            id="explore-members-search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search members by name, headline, bio, or learning skill..."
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
                    <option key={cat.id} value={cat.slug} className="bg-navy-900">{cat.name}</option>
                  ))}
                </select>

                <select
                  aria-label="Learning skill proficiency"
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
                    <option key={slot} value={slot} className="bg-navy-900">{slot}</option>
                  ))}
                </select>

                <button type="button" onClick={clearFilters} className="btn-secondary py-2.5 text-xs">
                  Clear All Filters
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((item) => (
            <div key={item} className="glass-card h-64 animate-pulse rounded-3xl" />
          ))}
        </div>
      ) : members.length > 0 ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {members.map((member, index) => (
              <MemberCard
                key={member.user_id}
                member={member}
                index={index}
                onConnect={handleConnect}
                connectingId={connectingId}
              />
            ))}
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-white/[0.08] pt-5">
            <p className="text-xs text-slate-400">
              Page {page} · {totalCount} members
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={!hasPrev}
                onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                className="btn-secondary px-3 py-2 text-xs disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" /> Previous
              </button>
              <button
                type="button"
                disabled={!hasNext}
                onClick={() => setPage((prev) => prev + 1)}
                className="btn-secondary px-3 py-2 text-xs disabled:opacity-40"
              >
                Next <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </>
      ) : (
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="glass-panel rounded-3xl px-5 py-14 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-violet-400/20 bg-violet-500/10">
            <Users className="h-7 w-7 text-violet-300" />
          </div>
          <h2 className="mt-4 font-display text-xl font-bold text-white">No members found</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
            Try changing your search or filters. Members appear here when they have public learning interests enabled.
          </p>
          <button type="button" onClick={clearFilters} className="btn-primary mt-5 px-5 py-2.5 text-xs">
            Clear Search & Filters
          </button>
        </motion.div>
      )}
    </div>
  )
}
