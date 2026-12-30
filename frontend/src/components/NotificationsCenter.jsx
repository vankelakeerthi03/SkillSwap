import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion, useDragControls } from 'framer-motion'
import { Bell, CheckCheck, MessageCircle, CalendarDays, Users, Star, BookOpen, X, Sparkles } from 'lucide-react'
import { notificationsApi, tokenStorage } from '../services/api'

const eventIcons = {
  new_message: MessageCircle,
  booking_request: CalendarDays,
  booking_accepted: CalendarDays,
  booking_rejected: CalendarDays,
  connection_request: Users,
  connection_accepted: Users,
  new_review: Star,
  learning_room_message: BookOpen,
}

function timeAgo(value) {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000))
  if (seconds < 60) return 'Just now'
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`
  return `${Math.floor(seconds / 86400)}d ago`
}

export default function NotificationsCenter({ onNavigate }) {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [notifications, setNotifications] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(false)
  const [sparkle, setSparkle] = useState(false)
  const [activeFilter, setActiveFilter] = useState('All')
  const [soundEnabled, setSoundEnabled] = useState(false)
  const audioContextRef = useRef(null)
  const soundEnabledRef = useRef(false)
  const dragControls = useDragControls()

  const playNotificationSound = () => {
    const audioContext = audioContextRef.current
    if (!soundEnabledRef.current || !audioContext) return

    try {
      if (audioContext.state === 'suspended') audioContext.resume()
      const oscillator = audioContext.createOscillator()
      const gain = audioContext.createGain()
      oscillator.type = 'sine'
      oscillator.frequency.setValueAtTime(740, audioContext.currentTime)
      oscillator.frequency.exponentialRampToValueAtTime(990, audioContext.currentTime + 0.12)
      gain.gain.setValueAtTime(0.0001, audioContext.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.07, audioContext.currentTime + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, audioContext.currentTime + 0.22)
      oscillator.connect(gain)
      gain.connect(audioContext.destination)
      oscillator.start()
      oscillator.stop(audioContext.currentTime + 0.23)
    } catch (error) {
      console.error('Unable to play notification sound:', error)
    }
  }

  const toggleSound = async () => {
    if (!soundEnabled) {
      try {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext
        if (!AudioContextClass) return
        if (!audioContextRef.current) {
          audioContextRef.current = new AudioContextClass()
        }
        await audioContextRef.current.resume()
        soundEnabledRef.current = true
        setSoundEnabled(true)
      } catch (error) {
        console.error('Unable to enable notification sound:', error)
      }
    } else {
      soundEnabledRef.current = false
      setSoundEnabled(false)
    }
  }

  const categoryFor = (eventType) => {
    if (eventType.startsWith('connection_')) return 'Connections'
    if (eventType.startsWith('booking_') || eventType.startsWith('session_')) return 'Bookings'
    if (eventType === 'new_review') return 'Reviews'
    if (
      eventType === 'new_message' ||
      eventType === 'new_chat_message' ||
      eventType === 'learning_room_message'
    ) return 'Messages'
    return 'Other'
  }

  const filteredNotifications = activeFilter === 'All'
    ? notifications
    : notifications.filter((item) => categoryFor(item.event_type) === activeFilter)

  const loadNotifications = useCallback(async () => {
    setLoading(true)
    try {
      const response = await notificationsApi.getNotifications()
      setNotifications(response.data.notifications || [])
      setUnreadCount(response.data.unread_count || 0)
    } catch (error) {
      console.error('Unable to load notifications:', error)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadNotifications()
  }, [loadNotifications])

  useEffect(() => {
    let socket
    let retryTimer
    let cancelled = false
    let attempts = 0

    const connect = () => {
      const token = tokenStorage.getAccess()
      if (!token || cancelled) return

      const backendUrl = new URL(import.meta.env.VITE_API_BASE_URL || '/api', window.location.origin)
      backendUrl.pathname = backendUrl.pathname.replace(/\/api\/?$/, '')
      backendUrl.protocol = backendUrl.protocol === 'https:' ? 'wss:' : 'ws:'
      socket = new WebSocket(
        `${backendUrl.origin}/ws/notifications/?token=${encodeURIComponent(token)}`
      )

      socket.onopen = () => {
        attempts = 0
      }

      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data)
          if (data.type !== 'notification' || !data.notification) return

          setNotifications((current) => {
            if (current.some((item) => item.id === data.notification.id)) return current
            return [data.notification, ...current].slice(0, 50)
          })
          setUnreadCount((count) => count + (data.notification.is_read ? 0 : 1))
          setSparkle(true)
          setTimeout(() => setSparkle(false), 2000)
          playNotificationSound()
        } catch (error) {
          console.error('Invalid notification event:', error)
        }
      }

      socket.onclose = () => {
        if (!cancelled) {
          const delay = Math.min(1000 * (2 ** attempts), 15000)
          attempts += 1
          retryTimer = setTimeout(connect, delay)
        }
      }
    }

    connect()

    return () => {
      cancelled = true
      clearTimeout(retryTimer)
      socket?.close()
    }
  }, [])

  const handleMarkRead = async (item) => {
    if (!item.is_read) {
      try {
        await notificationsApi.markRead(item.id)
        setNotifications((current) =>
          current.map((notification) =>
            notification.id === item.id ? { ...notification, is_read: true } : notification
          )
        )
        setUnreadCount((count) => Math.max(0, count - 1))
      } catch (error) {
        console.error('Unable to mark notification as read:', error)
      }
    }

    setOpen(false)
    onNavigate?.()
    if (typeof item.link === 'string' && item.link.startsWith('/')) {
      navigate(item.link)
    }
  }

  const handleMarkAllRead = async () => {
    try {
      await notificationsApi.markAllRead()
      setNotifications((current) => current.map((item) => ({ ...item, is_read: true })))
      setUnreadCount(0)
    } catch (error) {
      console.error('Unable to mark all notifications as read:', error)
    }
  }

  const handleClearRead = async () => {
    try {
      await notificationsApi.clearRead()
      setNotifications((current) => current.filter((item) => !item.is_read))
    } catch (error) {
      console.error('Unable to clear read notifications:', error)
    }
  }

  return (
    <div className="relative w-full">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center justify-between rounded-2xl border border-transparent px-3.5 py-2.5 text-sm font-medium text-slate-300 transition hover:border-violet-400/15 hover:bg-white/[0.05] hover:text-white"
        aria-expanded={open}
        aria-label="Open notifications"
      >
        <span className="flex items-center gap-3">
          <span className="relative flex h-5 w-5 items-center justify-center">
            <Bell className={`h-4 w-4 transition-all duration-300 ${sparkle ? 'text-white drop-shadow-[0_0_8px_rgba(255,255,255,1)]' : 'text-violet-300'}`} />
            {sparkle && (
              <>
                <Sparkles className="absolute -right-2 -top-2 h-4 w-4 animate-ping text-white drop-shadow-[0_0_8px_white]" />
                <Sparkles className="absolute -left-2 -bottom-2 h-3 w-3 animate-pulse text-white" />
              </>
            )}
          </span>
          <span>Notifications</span>
        </span>
        {unreadCount > 0 && (
          <span className="min-w-6 rounded-full bg-gradient-to-r from-violet-600 to-pink-500 px-2 py-0.5 text-center text-[10px] font-bold text-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {createPortal(
        <AnimatePresence>
          {open && (
            <>
            <button
              type="button"
              aria-label="Close notifications"
              onClick={() => setOpen(false)}
              className="fixed inset-0 z-[9998] cursor-default"
            />
            <motion.section
              initial={{ opacity: 0, y: 8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              drag
              dragControls={dragControls}
              dragListener={false}
              dragMomentum={false}
              dragElastic={0.08}
              className="fixed left-3 right-3 top-20 z-[9999] flex max-h-[min(70vh,560px)] flex-col overflow-hidden rounded-2xl border border-fuchsia-400/30 bg-gradient-to-br from-[#28104a] via-[#17102f] to-[#3a123d] shadow-2xl shadow-purple-950/70 sm:left-72 sm:right-auto sm:top-24 sm:w-[370px]"
            >
              <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
                <div
                  onPointerDown={(event) => dragControls.start(event)}
                  className="cursor-grab select-none touch-none active:cursor-grabbing"
                >
                  <h3 className="text-sm font-bold text-white">Notifications</h3>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {unreadCount} unread
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={toggleSound}
                    title={soundEnabled ? 'Turn notification sound off' : 'Turn notification sound on'}
                    aria-label={soundEnabled ? 'Turn notification sound off' : 'Turn notification sound on'}
                    className={`rounded-lg px-2 py-1.5 text-[11px] font-semibold transition ${
                      soundEnabled ? 'bg-pink-500/15 text-pink-300' : 'text-slate-400 hover:bg-white/10'
                    }`}
                  >
                    {soundEnabled ? 'Sound on' : 'Sound off'}
                  </button>
                  {notifications.some((item) => item.is_read) && (
                    <button
                      type="button"
                      onClick={handleClearRead}
                      className="rounded-lg px-2 py-1.5 text-[11px] font-semibold text-pink-300 hover:bg-pink-400/10"
                    >
                      Clear read
                    </button>
                  )}
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={handleMarkAllRead}
                      className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold text-violet-300 hover:bg-violet-400/10"
                    >
                      <CheckCheck size={14} />
                      Mark all read
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
                    aria-label="Close"
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>

              <div className="flex gap-1.5 overflow-x-auto border-b border-white/[0.08] px-3 py-2">
                {['All', 'Connections', 'Messages', 'Bookings', 'Reviews'].map((filter) => (
                  <button
                    key={filter}
                    type="button"
                    onClick={() => setActiveFilter(filter)}
                    className={`shrink-0 rounded-full px-3 py-1.5 text-[10px] font-semibold transition ${
                      activeFilter === filter
                        ? 'bg-gradient-to-r from-violet-600 to-pink-500 text-white'
                        : 'bg-white/[0.06] text-slate-400 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {filter}
                  </button>
                ))}
              </div>

              <div className="overflow-y-auto">
                {loading && notifications.length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-400">Loading notifications...</p>
                ) : filteredNotifications.length === 0 ? (
                  <div className="px-5 py-12 text-center">
                    <Bell className="mx-auto mb-3 h-8 w-8 text-slate-600" />
                    <p className="text-sm font-semibold text-slate-300">
                      {notifications.length === 0 ? "You're all caught up" : `No ${activeFilter.toLowerCase()} notifications`}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">New activity will appear here.</p>
                  </div>
                ) : (
                  filteredNotifications.map((item) => {
                    const Icon = eventIcons[item.event_type] || Bell
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleMarkRead(item)}
                        className={`flex w-full gap-3 border-b border-white/[0.06] px-4 py-3 text-left transition hover:bg-violet-400/[0.07] ${
                          item.is_read ? 'opacity-65' : 'bg-violet-500/[0.07]'
                        }`}
                      >
                        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500/20 to-pink-500/20 text-violet-300">
                          <Icon size={17} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-start justify-between gap-2">
                            <span className="text-xs font-semibold text-white">{item.title}</span>
                            {!item.is_read && (
                              <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-pink-400" />
                            )}
                          </span>
                          <span className="mt-1 block text-xs leading-relaxed text-slate-400">
                            {item.message}
                          </span>
                          <span className="mt-1.5 block text-[10px] text-slate-500">
                            {timeAgo(item.created_at)}
                          </span>
                        </span>
                      </button>
                    )
                  })
                )}
              </div>
            </motion.section>
            </>
          )}
        </AnimatePresence>,
        document.body
      )}
    </div>
  )
}
