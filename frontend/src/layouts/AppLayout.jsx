import { AnimatePresence, motion } from 'framer-motion'
import {
  CalendarDays,
  Compass,
  LayoutDashboard,
  LogOut,
  MessageCircle,
  Menu,
  Search,
  ShieldCheck,
  Sparkles,
  UserCircle2,
  Users,
  X,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { AmbientBackground } from '../components/AmbientBackground'
import { BrandLogo } from '../components/BrandLogo'
import NotificationsCenter from '../components/NotificationsCenter'
import { AIChatWidget } from '../components/AIChatWidget'
import { bookingsApi, messagingApi } from '../services/api'

const NAV_ITEMS = [
  { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
  { label: 'My Profile', to: '/profile', icon: UserCircle2 },
  { label: 'My Skills', to: '/my-skills', icon: Sparkles },
  { label: 'Explore Skills', to: '/explore-skills', icon: Compass },
  { label: 'Explore Mentors', to: '/explore-mentors', icon: Search },
  { label: 'Explore Members', to: '/explore-members', icon: Users },
  { label: 'Connections', to: '/connections', icon: Users },
  { label: 'Bookings', to: '/bookings', icon: CalendarDays },
  { label: 'Learning Rooms', to: '/learning-rooms', icon: Users },
  { label: 'Messages', to: '/chat', icon: MessageCircle },
  { label: 'AI Assistant', to: '/ai-assistant', icon: Sparkles },
]

export function AppLayout() {
  const { user, logout } = useAuth()
  const { showToast } = useToast()
  const navigate = useNavigate()
  const navItems = user?.role === 'ADMIN'
    ? [...NAV_ITEMS, { label: 'Admin Dashboard', to: '/admin', icon: ShieldCheck }]
    : NAV_ITEMS
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [unreadMessages, setUnreadMessages] = useState(0)
  const [pendingBookings, setPendingBookings] = useState(0)

  useEffect(() => {
    let mounted = true

    const loadUnreadMessages = async () => {
      try {
        const response = await messagingApi.listConversations()
        const items = response.data.results || response.data || []
        const total = items.reduce(
          (sum, item) => sum + Number(item.unread_count || 0),
          0
        )
        if (mounted) setUnreadMessages(total)
      } catch {
        // Keep the sidebar usable if unread count cannot be loaded.
      }
    }

    loadUnreadMessages()
    const interval = setInterval(loadUnreadMessages, 5000)

    return () => {
      mounted = false
      clearInterval(interval)
    }
  }, [])

  useEffect(() => {
    let mounted = true

    const loadPendingBookings = async () => {
      if (!user?.id) {
        setPendingBookings(0)
        return
      }

      try {
        const response = await bookingsApi.getBookings()
        const items = response.data.results || response.data || []
        const total = items.filter(
          (booking) =>
            String(booking.mentor_id) === String(user.id) &&
            booking.status === 'PENDING'
        ).length

        if (mounted) setPendingBookings(total)
      } catch {
        // Keep the sidebar usable if booking count cannot be loaded.
      }
    }

    loadPendingBookings()
    const interval = setInterval(loadPendingBookings, 5000)

    return () => {
      mounted = false
      clearInterval(interval)
    }
  }, [user?.id])

  const handleLogout = async () => {
    await logout()
    showToast('You have been logged out safely.', 'info')
    navigate('/')
  }

  const SidebarContent = ({ onNavigate }) => (
    <div className="flex h-full flex-col justify-between p-4">
      <div>
        <div className="mb-8 px-2 pt-1">
          <BrandLogo />
        </div>

        <nav aria-label="Workspace navigation" className="space-y-1.5">
          {navItems.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={onNavigate}
                className={({ isActive }) =>
                  `group relative flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-medium transition-all duration-200 ${
                    isActive
                      ? 'bg-gradient-to-r from-violet-600/30 via-purple-600/20 to-pink-500/20 text-white border border-violet-400/35 shadow-glow'
                      : 'border border-transparent text-slate-400 hover:bg-white/[0.05] hover:text-white'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon
                      className={`h-4 w-4 shrink-0 transition ${
                        isActive ? 'text-pink-300' : 'text-slate-400 group-hover:text-violet-300'
                      }`}
                    />
                    <span className="flex-1">{item.label}</span>
                    {item.to === '/chat' && unreadMessages > 0 && (
                      <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-500 px-1.5 text-[10px] font-bold text-white shadow-lg shadow-emerald-500/30">
                        {unreadMessages > 99 ? '99+' : unreadMessages}
                      </span>
                    )}
                    {item.to === '/bookings' && pendingBookings > 0 && (
                      <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-pink-500 px-1.5 text-[10px] font-bold text-white shadow-lg shadow-pink-500/30">
                        {pendingBookings > 99 ? '99+' : pendingBookings}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            )
          })}
          <NotificationsCenter onNavigate={onNavigate} />
        </nav>
      </div>

      {/* User Footer */}
      <div className="space-y-3 border-t border-white/[0.08] pt-4">
        <NavLink
          to="/profile/edit"
          onClick={onNavigate}
          className="flex items-center gap-3 rounded-2xl border border-white/[0.08] bg-navy-900/60 p-2.5 transition hover:border-violet-400/35"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-violet-600/40 to-pink-500/40 text-xs font-bold text-white">
            {user?.profile_picture_url ? (
              <img
                src={user.profile_picture_url}
                alt={user.full_name}
                className="h-full w-full object-cover"
              />
            ) : (
              (user?.full_name || 'U')[0].toUpperCase()
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-white">{user?.full_name}</p>
            <p className="truncate text-[11px] text-slate-400">Edit profile &amp; privacy</p>
          </div>
        </NavLink>

        <button
          type="button"
          id="sidebar-logout-btn"
          onClick={handleLogout}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-xs font-semibold text-slate-300 transition hover:border-pink-400/40 hover:bg-pink-500/10 hover:text-white"
        >
          <LogOut className="h-4 w-4" />
          Log Out
        </button>
      </div>
    </div>
  )

  return (
    <div className="relative flex min-h-screen">
      <AmbientBackground />

      {/* Desktop Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 border-r border-white/[0.08] bg-[#070b1b]/80 backdrop-blur-xl lg:block">
        <SidebarContent />
      </aside>

      {/* Mobile Header + Drawer */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-white/[0.08] bg-[#070b1b]/85 px-4 backdrop-blur-xl lg:hidden">
          <BrandLogo />
          <button
            type="button"
            aria-label="Open menu"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-slate-200"
          >
            <Menu className="h-5 w-5" />
          </button>
        </header>

        <AnimatePresence>
          {drawerOpen && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setDrawerOpen(false)}
                className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden"
              />
              <motion.aside
                initial={{ x: -280 }}
                animate={{ x: 0 }}
                exit={{ x: -280 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                className="fixed inset-y-0 left-0 z-50 w-72 border-r border-white/[0.1] bg-[#080d20] lg:hidden"
              >
                <button
                  type="button"
                  aria-label="Close menu"
                  onClick={() => setDrawerOpen(false)}
                  className="absolute right-3 top-4 rounded-xl p-2 text-slate-400 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
                <SidebarContent onNavigate={() => setDrawerOpen(false)} />
              </motion.aside>
            </>
          )}
        </AnimatePresence>

        <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
          <Outlet />
        </main>
      </div>
      <AIChatWidget />
    </div>
  )
}
