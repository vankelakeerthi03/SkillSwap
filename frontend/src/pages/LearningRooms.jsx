import { useCallback, useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import {
  ArrowLeft, BookOpen, Hash, Lock, LogOut, MessageCircle,
  Plus, RefreshCw, Send, Users, X, Globe, Crown, Video,
} from 'lucide-react'
import RoomVideoCall from '../components/RoomVideoCall'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import {
  learningRoomsApi,
  extractApiError,
  tokenStorage,
} from '../services/api'

const EMPTY_FORM = {
  name: '',
  topic: '',
  description: '',
  visibility: 'PUBLIC',
  max_members: 20,
}

function formatTime(value) {
  return new Date(value).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function LearningRooms() {
  const { user } = useAuth()
  const { showToast } = useToast()

  const [rooms, setRooms] = useState([])
  const [myRooms, setMyRooms] = useState([])
  const [selectedRoom, setSelectedRoom] = useState(null)
  const [members, setMembers] = useState([])
  const [messages, setMessages] = useState([])
  const [message, setMessage] = useState('')
  const [typingUsers, setTypingUsers] = useState([])
  const typingTimeoutRef = useRef(null)
  const typingActiveRef = useRef(false)
  const [form, setForm] = useState(EMPTY_FORM)
  const [showForm, setShowForm] = useState(false)
  const [activeTab, setActiveTab] = useState('discover')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [socketStatus, setSocketStatus] = useState('disconnected')
  const [showVideoCall, setShowVideoCall] = useState(false)

  const socketRef = useRef(null)
  const bottomRef = useRef(null)

  const loadRooms = useCallback(async () => {
    try {
      const [allResponse, mineResponse] = await Promise.all([
        learningRoomsApi.listRooms(),
        learningRoomsApi.listRooms({ mine: 'true' }),
      ])

      setRooms(allResponse.data.results || allResponse.data || [])
      setMyRooms(mineResponse.data.results || mineResponse.data || [])
    } catch (error) {
      showToast(
        extractApiError(error, 'Could not load learning rooms.'),
        'error'
      )
    } finally {
      setLoading(false)
    }
  }, [showToast])

  useEffect(() => {
    loadRooms()
  }, [loadRooms])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const openRoom = async (room) => {
    if (!room.is_member) {
      showToast('Join this room before opening its chat.', 'info')
      return
    }

    setShowVideoCall(false)
    setSelectedRoom(room)
    setMessages([])
    setMembers([])

    try {
      const [messageResponse, memberResponse] = await Promise.all([
        learningRoomsApi.getMessages(room.id),
        learningRoomsApi.getMembers(room.id),
      ])

      setMessages(messageResponse.data.results || messageResponse.data || [])
      setMembers(memberResponse.data.results || memberResponse.data || [])
    } catch (error) {
      showToast(
        extractApiError(error, 'Could not load room information.'),
        'error'
      )
      setSelectedRoom(null)
    }
  }

  useEffect(() => {
    if (!selectedRoom) return undefined

    const token = tokenStorage.getAccess()
    if (!token) {
      setSocketStatus('disconnected')
      return undefined
    }

    const backendUrl = new URL(import.meta.env.VITE_API_BASE_URL || '/api', window.location.origin)
    backendUrl.pathname = backendUrl.pathname.replace(/\/api\/?$/, '')
    backendUrl.protocol = backendUrl.protocol === 'https:' ? 'wss:' : 'ws:'
    const socketUrl =
      `${backendUrl.origin}/ws/learning-rooms/${selectedRoom.id}/?token=${encodeURIComponent(token)}`

    const socket = new WebSocket(socketUrl)
    socketRef.current = socket
    setSocketStatus('connecting')

    socket.onopen = () => setSocketStatus('connected')

    socket.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data)

        if (data.type === 'typing') {
          setTypingUsers((current) => {
            const others = current.filter(
              (item) => String(item.id) !== String(data.sender_id)
            )
            return data.is_typing
              ? [...others, { id: data.sender_id, name: data.sender_name }]
              : others
          })
          return
        }

        if (data.type === 'message' && data.message) {
          setMessages((current) => {
            if (current.some((item) => item.id === data.message.id)) {
              return current
            }
            return [...current, data.message]
          })
        }

        if (data.type === 'error') {
          showToast(data.detail || 'Message could not be sent.', 'error')
        }
      } catch {
        // Ignore malformed socket events.
      }
    }

    socket.onerror = () => setSocketStatus('disconnected')
    socket.onclose = () => setSocketStatus('disconnected')

    return () => {
      socket.close()
      socketRef.current = null
    }
  }, [selectedRoom?.id, showToast])

  const createRoom = async (event) => {
    event.preventDefault()
    setBusy(true)

    try {
      const response = await learningRoomsApi.createRoom({
        ...form,
        max_members: Number(form.max_members),
      })

      showToast('Learning room created successfully!', 'success')
      setForm(EMPTY_FORM)
      setShowForm(false)
      await loadRooms()
      setActiveTab('mine')
      setShowVideoCall(false)
      setSelectedRoom(response.data)
      setMessages([])
      setMembers([])
    } catch (error) {
      showToast(
        extractApiError(error, 'Could not create room.'),
        'error'
      )
    } finally {
      setBusy(false)
    }
  }

  const joinRoom = async (room) => {
    setBusy(true)
    try {
      await learningRoomsApi.joinRoom(room.id)
      showToast('You joined the learning room!', 'success')
      await loadRooms()

      const updatedRoom = { ...room, is_member: true, member_count: room.member_count + 1 }
      await openRoom(updatedRoom)
    } catch (error) {
      showToast(extractApiError(error, 'Could not join this room.'), 'error')
    } finally {
      setBusy(false)
    }
  }

  const leaveRoom = async () => {
    if (!selectedRoom) return

    if (String(selectedRoom.host) === String(user?.id)) {
      showToast('Room hosts cannot leave their own room.', 'info')
      return
    }

    if (!window.confirm('Are you sure you want to leave this room?')) return

    setBusy(true)
    try {
      await learningRoomsApi.leaveRoom(selectedRoom.id)
      showToast('You left the room.', 'success')

      socketRef.current?.close()
      setShowVideoCall(false)
      setSelectedRoom(null)
      setMessages([])
      setMembers([])
      await loadRooms()
    } catch (error) {
      showToast(extractApiError(error, 'Could not leave this room.'), 'error')
    } finally {
      setBusy(false)
    }
  }

  const handleRoomTyping = (value) => {
    setMessage(value)
    const socket = socketRef.current

    if (socket?.readyState === WebSocket.OPEN) {
      if (value.trim() && !typingActiveRef.current) {
        socket.send(JSON.stringify({ type: 'typing', is_typing: true }))
        typingActiveRef.current = true
      }

      clearTimeout(typingTimeoutRef.current)
      typingTimeoutRef.current = setTimeout(() => {
        if (socket.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify({ type: 'typing', is_typing: false }))
        }
        typingActiveRef.current = false
      }, 1500)
    }
  }

  const stopRoomTyping = () => {
    clearTimeout(typingTimeoutRef.current)
    const socket = socketRef.current
    if (typingActiveRef.current && socket?.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: 'typing', is_typing: false }))
    }
    typingActiveRef.current = false
  }

  const sendMessage = async (event) => {
    event.preventDefault()
    const content = message.trim()
    const socket = socketRef.current

    if (!content || !selectedRoom) return

    if (content.length > 3000) {
      showToast('Message cannot exceed 3000 characters.', 'error')
      return
    }

    if (socket?.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ content }))
      setMessage('')
      stopRoomTyping()
      return
    }

    try {
      const response = await learningRoomsApi.sendMessage(selectedRoom.id, content)
      const savedMessage = response.data?.message || response.data?.data || response.data

      if (savedMessage?.id) {
        setMessages((current) =>
          current.some((item) => item.id === savedMessage.id)
            ? current
            : [...current, savedMessage]
        )
      }

      setMessage('')
      stopRoomTyping()
      showToast('Message sent successfully.', 'success')
    } catch (error) {
      showToast(extractApiError(error, 'Message could not be sent.'), 'error')
    }
  }

  const visibleRooms = activeTab === 'mine' ? myRooms : rooms

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-pink-400">
            Learn Together
          </p>
          <h1 className="mt-1 font-display text-3xl font-extrabold text-white">
            Learning Rooms
          </h1>
          <p className="mt-2 max-w-xl text-sm text-slate-400">
            Find your learning community, exchange knowledge, and collaborate
            through real-time group discussions.
          </p>
        </div>

        {!selectedRoom && (
          <button
            type="button"
            onClick={() => setShowForm((value) => !value)}
            className="btn-primary py-2.5 text-xs"
          >
            {showForm ? <X size={16} /> : <Plus size={16} />}
            {showForm ? 'Close Form' : 'Create Room'}
          </button>
        )}
      </div>

      {showForm && !selectedRoom && (
        <motion.form
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          onSubmit={createRoom}
          className="glass-panel space-y-4 rounded-3xl p-5 sm:p-6"
        >
          <div>
            <h2 className="text-lg font-bold text-white">Create a Learning Room</h2>
            <p className="mt-1 text-xs text-slate-400">
              Set up a space and invite people to learn together.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-2 text-xs font-semibold text-slate-300">
              Room name
              <input
                required
                maxLength={120}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Python Beginners"
                style={{ backgroundColor: "#ffffff", color: "#000000", WebkitTextFillColor: "#000000", colorScheme: "light" }} className="w-full rounded-xl border border-gray-300 bg-white px-4 py-3 text-sm placeholder:text-gray-500 outline-none focus:border-violet-400"
              />
            </label>

            <label className="space-y-2 text-xs font-semibold text-slate-300">
              Topic
              <input
                required
                maxLength={80}
                value={form.topic}
                onChange={(e) => setForm({ ...form, topic: e.target.value })}
                placeholder="e.g. Python, React, SQL"
                style={{ backgroundColor: "#ffffff", color: "#000000", WebkitTextFillColor: "#000000", colorScheme: "light" }} className="w-full rounded-xl border border-gray-300 bg-white px-4 py-3 text-sm placeholder:text-gray-500 outline-none focus:border-violet-400"
              />
            </label>

            <label className="space-y-2 text-xs font-semibold text-slate-300">
              Visibility
              <select
                value={form.visibility}
                onChange={(e) => setForm({ ...form, visibility: e.target.value })}
                style={{ backgroundColor: "#ffffff", color: "#000000", WebkitTextFillColor: "#000000", colorScheme: "light" }} className="w-full rounded-xl border border-gray-300 bg-white px-4 py-3 text-sm placeholder:text-gray-500 outline-none focus:border-violet-400"
              >
                <option value="PUBLIC">Public</option>
                <option value="PRIVATE">Private</option>
              </select>
            </label>

            <label className="space-y-2 text-xs font-semibold text-slate-300">
              Maximum members (2–100)
              <input
                type="number"
                min="2"
                max="100"
                required
                value={form.max_members}
                onChange={(e) => setForm({ ...form, max_members: e.target.value })}
                style={{ backgroundColor: "#ffffff", color: "#000000", WebkitTextFillColor: "#000000", colorScheme: "light" }} className="w-full rounded-xl border border-gray-300 bg-white px-4 py-3 text-sm placeholder:text-gray-500 outline-none focus:border-violet-400"
              />
            </label>
          </div>

          <label className="block space-y-2 text-xs font-semibold text-slate-300">
            Description
            <textarea
              rows="3"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="What will members learn in this room?"
              style={{ backgroundColor: "#ffffff", color: "#000000", WebkitTextFillColor: "#000000", colorScheme: "light" }} className="w-full resize-y rounded-xl border border-gray-300 bg-white px-4 py-3 text-sm placeholder:text-gray-500 outline-none focus:border-violet-400"
            />
          </label>

          <button type="submit" disabled={busy} className="btn-primary py-2.5 text-xs">
            <Plus size={15} />
            {busy ? 'Creating...' : 'Create Learning Room'}
          </button>
        </motion.form>
      )}

      {selectedRoom ? (
        <div className="grid min-h-[620px] gap-4 xl:grid-cols-[minmax(0,1fr)_280px]">
          <section className="glass-panel flex min-h-[620px] flex-col overflow-hidden rounded-3xl">
            <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] p-4 sm:p-5">
              <div className="flex min-w-0 items-center gap-3">
                <button
                  type="button"
                  onClick={() => { setShowVideoCall(false); setSelectedRoom(null) }}
                  className="rounded-xl border border-white/10 p-2 text-slate-300 hover:bg-white/5"
                  aria-label="Back to rooms"
                >
                  <ArrowLeft size={17} />
                </button>
                <div className="min-w-0">
                  <h2 className="truncate font-bold text-white">{selectedRoom.name}</h2>
                  <p className="truncate text-xs text-slate-400">
                    {selectedRoom.topic} · {members.length} members
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowVideoCall((value) => !value)}
                  className="flex items-center gap-2 rounded-xl border border-violet-400/30 bg-violet-500/15 px-3 py-2 text-xs font-semibold text-violet-200 hover:bg-violet-500/25"
                >
                  <Video size={15} />
                  {showVideoCall ? 'Close Call' : 'Start Group Call'}
                </button>
                <span className={`shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-bold ${
                socketStatus === 'connected'
                  ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-300'
                  : 'border-amber-400/30 bg-amber-500/10 text-amber-200'
              }`}>
                {socketStatus === 'connected' ? 'LIVE' : socketStatus.toUpperCase()}
                </span>
              </div>
            </div>

            {showVideoCall && (
              <div className="px-3 sm:px-4">
                <RoomVideoCall
                  roomId={selectedRoom.id}
                  onLeave={() => setShowVideoCall(false)}
                />
              </div>
            )}

            <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
              {messages.length === 0 && (
                <div className="flex min-h-[320px] flex-col items-center justify-center text-center">
                  <div className="mb-4 rounded-2xl border border-violet-400/20 bg-violet-500/10 p-4">
                    <MessageCircle className="h-8 w-8 text-violet-300" />
                  </div>
                  <h3 className="font-bold text-white">Start the conversation</h3>
                  <p className="mt-2 max-w-xs text-xs text-slate-400">
                    Introduce yourself or share something useful with the room.
                  </p>
                </div>
              )}

              {messages.map((item) => {
                const ownMessage = String(item.sender || item.sender_id) === String(user?.id)

                return (
                  <div
                    key={item.id}
                    className={`flex ${ownMessage ? 'justify-end' : 'justify-start'}`}
                  >
                    <div className={`max-w-[85%] rounded-2xl px-4 py-3 ${
                      ownMessage
                        ? 'rounded-br-md border border-violet-400/25 bg-violet-600/20'
                        : 'rounded-bl-md border border-white/[0.08] bg-white/[0.04]'
                    }`}>
                      <div className="mb-1 flex items-center gap-3">
                        <span className="text-[11px] font-bold text-violet-200">
                          {ownMessage ? 'You' : item.sender_name}
                        </span>
                        <span className="text-[10px] text-slate-500">
                          {formatTime(item.created_at)}
                        </span>
                      </div>
                      <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-200">
                        {item.content}
                      </p>
                    </div>
                  </div>
                )
              })}
              {typingUsers.length > 0 && (
                <p className="px-2 text-xs font-medium text-violet-300">
                  {typingUsers.length === 1
                    ? `${typingUsers[0].name} is typing...`
                    : `${typingUsers.slice(0, 2).map((item) => item.name).join(', ')}${typingUsers.length > 2 ? ` and ${typingUsers.length - 2} others` : ''} are typing...`}
                </p>
              )}
              <div ref={bottomRef} />
            </div>

            <form onSubmit={sendMessage} className="flex gap-2 border-t border-white/[0.08] p-3 sm:p-4">
              <input
                value={message}
                onChange={(e) => handleRoomTyping(e.target.value)}
                maxLength={3000}
                placeholder="Share your thoughts..."
                style={{ backgroundColor: "#ffffff", color: "#000000", WebkitTextFillColor: "#000000", colorScheme: "light" }} className="min-w-0 flex-1 rounded-xl border border-gray-300 bg-white px-4 py-3 text-sm placeholder:text-gray-500 outline-none focus:border-violet-400"
              />
              <button
                type="submit"
                disabled={!message.trim()}
                aria-label="Send message"
                className="btn-primary !rounded-xl !px-4"
              >
                <Send size={17} />
              </button>
            </form>
          </section>

          <aside className="glass-panel h-fit rounded-3xl p-4">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="flex items-center gap-2 font-bold text-white">
                <Users size={17} className="text-violet-300" />
                Room Members
              </h3>
              <span className="rounded-full bg-violet-500/15 px-2 py-1 text-[10px] font-bold text-violet-200">
                {members.length}
              </span>
            </div>

            <div className="max-h-[360px] space-y-3 overflow-y-auto">
              {members.map((member) => (
                <div key={member.id} className="flex items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-violet-600/40 to-pink-500/40 text-xs font-bold text-white">
                    {member.profile_picture ? (
                      <img
                        src={member.profile_picture}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      (member.user_name || 'U')[0].toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-slate-200">
                      {member.user_name}
                    </p>
                    <p className="text-[10px] text-slate-500">
                      {String(member.user) === String(selectedRoom.host) ? 'Host' : 'Member'}
                    </p>
                  </div>
                  {String(member.user) === String(selectedRoom.host) && (
                    <Crown size={14} className="text-amber-300" />
                  )}
                </div>
              ))}
            </div>

            {String(selectedRoom.host) !== String(user?.id) && (
              <button
                type="button"
                disabled={busy}
                onClick={leaveRoom}
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl border border-rose-400/20 bg-rose-500/10 px-3 py-2.5 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/20"
              >
                <LogOut size={14} />
                Leave Room
              </button>
            )}
          </aside>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('discover')}
              className={`rounded-xl px-4 py-2.5 text-xs font-semibold transition ${
                activeTab === 'discover'
                  ? 'bg-violet-600/25 text-white ring-1 ring-violet-400/30'
                  : 'bg-white/[0.04] text-slate-400 hover:text-white'
              }`}
            >
              <Globe className="mr-2 inline h-4 w-4" />
              Discover Rooms
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('mine')}
              className={`rounded-xl px-4 py-2.5 text-xs font-semibold transition ${
                activeTab === 'mine'
                  ? 'bg-violet-600/25 text-white ring-1 ring-violet-400/30'
                  : 'bg-white/[0.04] text-slate-400 hover:text-white'
              }`}
            >
              <BookOpen className="mr-2 inline h-4 w-4" />
              My Rooms
            </button>
            <button
              type="button"
              onClick={loadRooms}
              className="ml-auto rounded-xl border border-white/10 p-2.5 text-slate-400 transition hover:text-white"
              aria-label="Refresh rooms"
            >
              <RefreshCw size={16} />
            </button>
          </div>

          {loading ? (
            <div className="glass-panel flex min-h-64 items-center justify-center rounded-3xl">
              <RefreshCw className="h-6 w-6 animate-spin text-violet-300" />
            </div>
          ) : visibleRooms.length === 0 ? (
            <div className="glass-panel flex min-h-72 flex-col items-center justify-center rounded-3xl p-8 text-center">
              <div className="mb-4 rounded-2xl border border-violet-400/20 bg-violet-500/10 p-4">
                <BookOpen className="h-8 w-8 text-violet-300" />
              </div>
              <h2 className="text-lg font-bold text-white">
                {activeTab === 'mine' ? 'No rooms joined yet' : 'No learning rooms found'}
              </h2>
              <p className="mt-2 max-w-sm text-xs leading-relaxed text-slate-400">
                Create a room or discover a community to start learning together.
              </p>
              <button
                type="button"
                onClick={() => setShowForm(true)}
                className="btn-primary mt-5 py-2.5 text-xs"
              >
                <Plus size={15} />
                Create Your First Room
              </button>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {visibleRooms.map((room, index) => (
                <motion.article
                  key={room.id}
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.04 }}
                  className="glass-card flex flex-col rounded-3xl p-5"
                >
                  <div className="mb-4 flex items-start justify-between gap-3">
                    <div className="rounded-xl border border-violet-400/20 bg-violet-500/10 p-3">
                      <BookOpen size={20} className="text-violet-300" />
                    </div>
                    <span className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-bold ${
                      room.visibility === 'PRIVATE'
                        ? 'border-amber-400/20 bg-amber-500/10 text-amber-200'
                        : 'border-emerald-400/20 bg-emerald-500/10 text-emerald-200'
                    }`}>
                      {room.visibility === 'PRIVATE' ? <Lock size={11} /> : <Globe size={11} />}
                      {room.visibility}
                    </span>
                  </div>

                  <h3 className="text-lg font-bold text-white">{room.name}</h3>
                  <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-pink-300">
                    <Hash size={13} />
                    {room.topic}
                  </p>
                  <p className="mt-3 min-h-10 line-clamp-2 text-xs leading-relaxed text-slate-400">
                    {room.description || 'A space to learn and share knowledge together.'}
                  </p>

                  <div className="mt-5 flex items-center justify-between border-t border-white/[0.08] pt-4">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Users size={14} />
                      {room.member_count}/{room.max_members}
                    </div>
                    <span className="max-w-[120px] truncate text-[10px] text-slate-500">
                      By {room.host_name}
                    </span>
                  </div>

                  {room.is_member ? (
                    <button
                      type="button"
                      onClick={() => openRoom(room)}
                      className="btn-primary mt-4 w-full py-2.5 text-xs"
                    >
                      <MessageCircle size={15} />
                      Open Room
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busy || room.visibility === 'PRIVATE' || room.member_count >= room.max_members}
                      onClick={() => joinRoom(room)}
                      className="btn-secondary mt-4 w-full py-2.5 text-xs disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {room.visibility === 'PRIVATE'
                        ? 'Private Room'
                        : room.member_count >= room.max_members
                          ? 'Room Full'
                          : 'Join Room'}
                    </button>
                  )}
                </motion.article>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}
