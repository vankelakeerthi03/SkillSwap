import { useCallback, useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import {
  Activity, Users, Sparkles, UserCheck, CalendarDays,
  BookOpen, Star, ShieldCheck, RefreshCw, TrendingUp,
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
