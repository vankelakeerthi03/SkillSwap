import { useCallback, useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import {
  Activity, Users, Sparkles, UserCheck, CalendarDays,
  BookOpen, Star, ShieldCheck, RefreshCw, TrendingUp,
  Search, Eye, EyeOff, ChevronLeft, ChevronRight,
} from 'lucide-react'
import { adminApi, extractApiError } from '../services/api'
import { useToast } from '../context/ToastContext'

const metricCards = [
  { key: 'users', title: 'Total Users', field: 'total', icon: Users, color: 'violet' },
  { key: 'skills', title: 'Total Skills', field: 'total', icon: Sparkles, color: 'pink' },
  { key: 'connections', title: 'Connections', field: 'total', icon: UserCheck, color: 'emerald' },
  { key: 'bookings', title: 'Total Bookings', field: 'total', icon: CalendarDays, color: 'cyan' },
  { key: 'learning_rooms', title: 'Learning Rooms', field: 'total', icon: BookOpen, color: 'orange' },
  { key: 'reviews', title: 'Reviews', field: 'total', icon: Star, color: 'yellow' },
]

const colorClasses = {
  violet: 'text-violet-300 bg-violet-500/15 border-violet-400/20',
  pink: 'text-pink-300 bg-pink-500/15 border-pink-400/20',
  emerald: 'text-emerald-300 bg-emerald-500/15 border-emerald-400/20',
  cyan: 'text-cyan-300 bg-cyan-500/15 border-cyan-400/20',
  orange: 'text-orange-300 bg-orange-500/15 border-orange-400/20',
  yellow: 'text-yellow-300 bg-yellow-500/15 border-yellow-400/20',
}

function MetricCard({ item, value, index }) {
  const Icon = item.icon
  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.06 }}
      className="glass-card rounded-2xl border border-white/[0.07] p-5"
    >
      <div className="flex items-center justify-between">
        <span className="text-sm text-slate-400">{item.title}</span>
        <div className={`rounded-xl border p-2.5 ${colorClasses[item.color]}`}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
      <p className="mt-4 font-display text-3xl font-extrabold text-white">
        {Number(value || 0).toLocaleString()}
      </p>
      <p className="mt-1 text-xs text-slate-500">Platform overview</p>
    </motion.div>
  )
}

function ActivityChart({ title, data, color, icon: Icon }) {
  const max = Math.max(1, ...data.map((item) => item.count))
  const total = data.reduce((sum, item) => sum + item.count, 0)

  return (
    <section className="glass-card min-w-0 rounded-2xl border border-white/[0.07] p-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold text-white">{title}</h3>
          <p className="mt-1 text-xs text-slate-400">Last 30 days · {total} total</p>
        </div>
        <Icon className={`h-5 w-5 ${color}`} />
      </div>

      <div className="mt-6 flex h-36 items-end gap-1">
        {data.map((item, index) => (
          <div
            key={item.date}
            className="group relative flex h-full min-w-0 flex-1 items-end"
            title={`${item.date}: ${item.count}`}
          >
            <div
              className={`w-full rounded-t-sm ${color.replace('text-', 'bg-')} opacity-70 transition-all group-hover:opacity-100`}
              style={{ height: `${Math.max(item.count > 0 ? 5 : 1, (item.count / max) * 100)}%` }}
            />
            <span className="pointer-events-none absolute -top-8 left-1/2 z-10 hidden -translate-x-1/2 whitespace-nowrap rounded-lg border border-white/10 bg-slate-900 px-2 py-1 text-[10px] text-white group-hover:block">
              {item.count} · {item.date}
            </span>
          </div>
        ))}
      </div>
      <div className="mt-3 flex justify-between text-[10px] text-slate-500">
        <span>{data[0]?.date || ''}</span>
        <span>{data[14]?.date || ''}</span>
        <span>{data[data.length - 1]?.date || ''}</span>
      </div>
    </section>
  )
}

export function AdminDashboard() {
  const { showToast } = useToast()
  const [dashboard, setDashboard] = useState(null)
  const [analytics, setAnalytics] = useState(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [managedUsers, setManagedUsers] = useState([])
  const [usersCount, setUsersCount] = useState(0)
  const [usersPage, setUsersPage] = useState(1)
  const [usersSearch, setUsersSearch] = useState('')
  const [usersVisibility, setUsersVisibility] = useState('all')
  const [usersLoading, setUsersLoading] = useState(false)
  const [updatingUserId, setUpdatingUserId] = useState(null)
  const usersPageSize = 10

  const fetchManagedUsers = useCallback(async () => {
    setUsersLoading(true)
    try {
      const response = await adminApi.getUsers({
        search: usersSearch.trim(),
        visibility: usersVisibility === 'all' ? undefined : usersVisibility,
        page: usersPage,
        page_size: usersPageSize,
      })
      setManagedUsers(response.data.results || [])
      setUsersCount(response.data.count || 0)
    } catch (error) {
      showToast(extractApiError(error, 'Unable to load platform users.'), 'error')
    } finally {
      setUsersLoading(false)
    }
  }, [showToast, usersSearch, usersVisibility, usersPage])

  const handleUserVisibility = async (person) => {
    const nextHidden = !person.is_hidden_by_admin
    setUpdatingUserId(person.id)
    try {
      await adminApi.setUserVisibility(person.id, nextHidden)
      showToast(
        nextHidden ? 'Account hidden from public discovery.' : 'Account restored to public discovery.',
        'success',
      )
      await fetchManagedUsers()
    } catch (error) {
      showToast(extractApiError(error, 'Unable to update account visibility.'), 'error')
    } finally {
      setUpdatingUserId(null)
    }
  }

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true)
    else setLoading(true)

    try {
      const [dashboardResponse, analyticsResponse] = await Promise.all([
        adminApi.getDashboard(),
        adminApi.getAnalytics(),
      ])
      setDashboard(dashboardResponse.data)
      setAnalytics(analyticsResponse.data)
    } catch (error) {
      showToast(extractApiError(error, 'Unable to load admin dashboard.'), 'error')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [showToast])

  useEffect(() => {
    loadData()
  }, [loadData])

  useEffect(() => {
    fetchManagedUsers()
  }, [fetchManagedUsers])

  if (loading && !dashboard) {
    return (
      <div className="mx-auto max-w-7xl space-y-5">
        <div className="skeleton h-28 rounded-3xl" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="skeleton h-32 rounded-2xl" />
          ))}
        </div>
        <div className="skeleton h-64 rounded-2xl" />
      </div>
    )
  }

  if (!dashboard) {
    return (
      <div className="glass-card rounded-3xl p-8 text-center">
        <ShieldCheck className="mx-auto h-10 w-10 text-violet-300" />
        <h2 className="mt-4 text-xl font-bold text-white">Dashboard unavailable</h2>
        <p className="mt-2 text-sm text-slate-400">Check your admin permissions and backend connection.</p>
        <button onClick={() => loadData(true)} className="btn-primary mt-5">
          Try again
        </button>
      </div>
    )
  }

  const statusRows = [
    ['Pending', dashboard.bookings?.pending, 'bg-amber-400'],
    ['Accepted', dashboard.bookings?.accepted, 'bg-cyan-400'],
    ['Completed', dashboard.bookings?.completed, 'bg-emerald-400'],
    ['Rejected', dashboard.bookings?.rejected, 'bg-rose-400'],
    ['Cancelled', dashboard.bookings?.cancelled, 'bg-slate-400'],
  ]
  const bookingTotal = Math.max(1, dashboard.bookings?.total || 0)

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <motion.section
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-panel flex flex-col justify-between gap-5 rounded-3xl border border-violet-400/20 p-6 sm:flex-row sm:items-center sm:p-8"
      >
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-pink-300">
            <ShieldCheck className="h-4 w-4" /> Platform Administration
          </div>
          <h1 className="mt-2 font-display text-3xl font-extrabold text-white sm:text-4xl">
            Admin Dashboard
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Monitor users, skills, bookings and community activity.
          </p>
        </div>
        <button
          type="button"
          onClick={() => loadData(true)}
          disabled={refreshing}
          className="btn-secondary self-start sm:self-auto"
        >
          <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
          {refreshing ? 'Refreshing...' : 'Refresh data'}
        </button>
      </motion.section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {metricCards.map((item, index) => (
          <MetricCard
            key={item.key}
            item={item}
            value={dashboard[item.key]?.[item.field]}
            index={index}
          />
        ))}
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ['Active users', dashboard.users?.active, 'text-emerald-300'],
          ['Verified users', dashboard.users?.verified, 'text-cyan-300'],
          ['Suspended users', dashboard.users?.suspended, 'text-rose-300'],
          ['New users today', dashboard.users?.new_today, 'text-pink-300'],
        ].map(([label, value, color]) => (
          <div key={label} className="glass-card rounded-2xl p-5">
            <p className="text-sm text-slate-400">{label}</p>
            <p className={`mt-2 text-2xl font-extrabold ${color}`}>
              {Number(value || 0).toLocaleString()}
            </p>
          </div>
        ))}
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="glass-card rounded-2xl border border-white/[0.07] p-5">
          <h2 className="flex items-center gap-2 font-semibold text-white">
            <Activity className="h-5 w-5 text-violet-300" /> Booking Status
          </h2>
          <p className="mt-1 text-xs text-slate-400">{dashboard.bookings?.total || 0} total bookings</p>
          <div className="mt-5 space-y-4">
            {statusRows.map(([label, value, color]) => (
              <div key={label}>
                <div className="mb-1.5 flex justify-between text-sm">
                  <span className="text-slate-300">{label}</span>
                  <span className="font-semibold text-white">{value || 0}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-white/[0.07]">
                  <div
                    className={`h-full rounded-full ${color}`}
                    style={{ width: `${Math.min(100, ((value || 0) / bookingTotal) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="glass-card rounded-2xl border border-white/[0.07] p-5">
          <h2 className="flex items-center gap-2 font-semibold text-white">
            <TrendingUp className="h-5 w-5 text-pink-300" /> Community Overview
          </h2>
          <div className="mt-5 grid grid-cols-2 gap-3">
            {[
              ['Teaching skills', dashboard.skills?.teaching, 'text-violet-300'],
              ['Learning skills', dashboard.skills?.learning, 'text-pink-300'],
              ['Accepted connections', dashboard.connections?.accepted, 'text-emerald-300'],
              ['Pending connections', dashboard.connections?.pending, 'text-amber-300'],
              ['Active rooms', dashboard.learning_rooms?.active, 'text-cyan-300'],
              ['Average rating', `${dashboard.reviews?.average_rating ?? 0}/5`, 'text-yellow-300'],
            ].map(([label, value, color]) => (
              <div key={label} className="rounded-xl border border-white/[0.06] bg-white/[0.025] p-4">
                <p className="text-xs text-slate-400">{label}</p>
                <p className={`mt-2 text-xl font-bold ${color}`}>{value ?? 0}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section>
        <div className="mb-4">
          <h2 className="text-lg font-bold text-white">Platform Activity</h2>
          <p className="mt-1 text-xs text-slate-400">Daily activity over the last 30 days</p>
        </div>
        <div className="grid gap-4 xl:grid-cols-3">
          <ActivityChart title="Registrations" data={analytics?.registrations || []} color="text-violet-400" icon={Users} />
          <ActivityChart title="Bookings" data={analytics?.bookings || []} color="text-pink-400" icon={CalendarDays} />
          <ActivityChart title="Reviews" data={analytics?.reviews || []} color="text-cyan-400" icon={Star} />
        </div>
      </section>

      <section className="glass-card overflow-hidden rounded-2xl border border-violet-400/15">
        <div className="flex flex-col gap-4 border-b border-white/[0.07] p-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="flex items-center gap-2 font-semibold text-white">
              <ShieldCheck className="h-5 w-5 text-violet-300" /> User Management
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Search accounts and control their visibility in public discovery.
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type="search"
                value={usersSearch}
                onChange={(event) => {
                  setUsersSearch(event.target.value)
                  setUsersPage(1)
                }}
                placeholder="Search name or email..."
                className="w-full rounded-xl border border-white/10 bg-slate-950/60 py-2.5 pl-9 pr-3 text-sm text-white outline-none placeholder:text-slate-500 focus:border-violet-400/50 sm:w-64"
              />
            </div>
            <select
              value={usersVisibility}
              onChange={(event) => {
                setUsersVisibility(event.target.value)
                setUsersPage(1)
              }}
              className="rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2.5 text-sm text-white outline-none focus:border-violet-400/50"
            >
              <option value="all">All accounts</option>
              <option value="visible">Visible accounts</option>
              <option value="hidden">Hidden accounts</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="bg-white/[0.025] text-xs uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3 font-medium">User</th>
                <th className="px-5 py-3 font-medium">Role</th>
                <th className="px-5 py-3 font-medium">Account status</th>
                <th className="px-5 py-3 font-medium">Visibility</th>
                <th className="px-5 py-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {managedUsers.map((person) => (
                <tr key={person.id} className="transition hover:bg-white/[0.025]">
                  <td className="px-5 py-4">
                    <p className="font-medium text-white">{person.full_name}</p>
                    <p className="mt-1 text-xs text-slate-500">{person.email}</p>
                  </td>
                  <td className="px-5 py-4 text-xs text-slate-300">{person.role}</td>
                  <td className="px-5 py-4">
                    <span className={`text-xs font-semibold ${
                      person.is_suspended ? 'text-rose-300' :
                      person.is_active ? 'text-emerald-300' : 'text-slate-400'
                    }`}>
                      {person.is_suspended ? 'Suspended' : person.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-5 py-4">
                    <span className={`text-xs font-semibold ${
                      person.is_hidden_by_admin ? 'text-amber-300' : 'text-emerald-300'
                    }`}>
                      {person.is_hidden_by_admin ? 'Hidden' : 'Visible'}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-right">
                    <button
                      type="button"
                      onClick={() => handleUserVisibility(person)}
                      disabled={updatingUserId === person.id || (person.role === 'ADMIN' && !person.is_hidden_by_admin)}
                      className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-semibold text-white transition hover:border-violet-400/40 hover:bg-violet-500/10 disabled:cursor-not-allowed disabled:opacity-40"
                      title={person.role === 'ADMIN' && !person.is_hidden_by_admin ? 'Administrator accounts cannot be hidden here' : undefined}
                    >
                      {person.is_hidden_by_admin ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                      {updatingUserId === person.id ? 'Updating...' : person.is_hidden_by_admin ? 'Unhide' : 'Hide'}
                    </button>
                  </td>
                </tr>
              ))}
              {!usersLoading && managedUsers.length === 0 && (
                <tr>
                  <td colSpan="5" className="px-5 py-10 text-center text-sm text-slate-500">
                    No matching accounts found.
                  </td>
                </tr>
              )}
              {usersLoading && (
                <tr>
                  <td colSpan="5" className="px-5 py-8 text-center text-sm text-slate-400">
                    Loading accounts...
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col gap-3 border-t border-white/[0.07] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-slate-500">
            {usersCount.toLocaleString()} accounts · Page {usersPage} of {Math.max(1, Math.ceil(usersCount / usersPageSize))}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setUsersPage((page) => Math.max(1, page - 1))}
              disabled={usersPage <= 1 || usersLoading}
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" /> Previous
            </button>
            <button
              type="button"
              onClick={() => setUsersPage((page) => page + 1)}
              disabled={usersPage >= Math.max(1, Math.ceil(usersCount / usersPageSize)) || usersLoading}
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300 disabled:opacity-40"
            >
              Next <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>

      <section className="glass-card overflow-hidden rounded-2xl border border-white/[0.07]">
        <div className="flex items-center justify-between border-b border-white/[0.07] p-5">
          <div>
            <h2 className="font-semibold text-white">Recent Registrations</h2>
            <p className="mt-1 text-xs text-slate-400">Latest 8 registered accounts</p>
          </div>
          <Users className="h-5 w-5 text-violet-300" />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="bg-white/[0.025] text-xs uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3 font-medium">User</th>
                <th className="px-5 py-3 font-medium">Email</th>
                <th className="px-5 py-3 font-medium">Status</th>
                <th className="px-5 py-3 font-medium">Joined</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {(dashboard.recent_users || []).map((person) => (
                <tr key={person.id} className="transition hover:bg-white/[0.025]">
                  <td className="px-5 py-4 font-medium text-white">{person.full_name}</td>
                  <td className="px-5 py-4 text-slate-400">{person.email}</td>
                  <td className="px-5 py-4">
                    {person.is_suspended ? (
                      <span className="text-xs font-semibold text-rose-300">Suspended</span>
                    ) : person.is_active ? (
                      <span className="text-xs font-semibold text-emerald-300">Active</span>
                    ) : (
                      <span className="text-xs font-semibold text-slate-400">Inactive</span>
                    )}
                  </td>
                  <td className="px-5 py-4 text-xs text-slate-400">
                    {new Date(person.created_at).toLocaleDateString()}
                  </td>
                </tr>
              ))}
              {(!dashboard.recent_users || dashboard.recent_users.length === 0) && (
                <tr><td colSpan="4" className="px-5 py-8 text-center text-slate-500">No registrations yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
