import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Check, CheckCheck, MessageCircle, Send, UserCircle2, Phone, Video, PhoneOff, Mic, MicOff, VideoOff, Trash2 } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { extractApiError, messagingApi, tokenStorage } from '../services/api'

export function Chat() {
  const { conversationId } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const resolvingConnection = Boolean(location.state?.resolveConnection)
  const { user } = useAuth()
  const { showToast } = useToast()
  const [conversations, setConversations] = useState([])
  const [messages, setMessages] = useState([])
  const [content, setContent] = useState('')
  const [typingUser, setTypingUser] = useState('')
  const typingTimeoutRef = useRef(null)
  const typingActiveRef = useRef(false)
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [callStatus, setCallStatus] = useState('idle')
  const [callType, setCallType] = useState('audio')
  const [incomingCall, setIncomingCall] = useState(null)
  const [isMuted, setIsMuted] = useState(false)
  const [cameraEnabled, setCameraEnabled] = useState(true)
  const [remoteStream, setRemoteStream] = useState(null)
  const [localStream, setLocalStream] = useState(null)
  const peerConnectionRef = useRef(null)
  const localStreamRef = useRef(null)
  const remoteAudioRef = useRef(null)
  const remoteVideoRef = useRef(null)
  const localVideoRef = useRef(null)
  const pendingCandidatesRef = useRef([])
  const callTypeRef = useRef('audio')
  const callSignalHandlerRef = useRef(null)
  const socketRef = useRef(null)
  const currentUserIdRef = useRef(user?.id)
  currentUserIdRef.current = user?.id
  const bottomRef = useRef(null)

  const loadConversations = useCallback(async () => {
    const requestUserId = user?.id
    try {
      const response = await messagingApi.listConversations()
      if (currentUserIdRef.current !== requestUserId) return

      const loaded = response.data.results || response.data || []
      setConversations(loaded)
    } catch (error) {
      if (currentUserIdRef.current === requestUserId) {
        showToast(extractApiError(error, 'Could not load conversations.'), 'error')
      }
    }
  }, [showToast, user?.id])

  useEffect(() => {
    setConversations([])
    setMessages([])
    setContent('')
    setTypingUser('')
    setLoading(true)
    setSending(false)
    typingActiveRef.current = false
    clearTimeout(typingTimeoutRef.current)
  }, [user?.id])

  useEffect(() => {
    loadConversations()
  }, [loadConversations])

  useEffect(() => {
    if (!resolvingConnection || !conversationId) return undefined

    let mounted = true
    setLoading(true)
    setMessages([])

    const resolveConversation = async () => {
      try {
        const response = await messagingApi.getConversationByConnection(conversationId)
        if (!mounted) return

        const conversation = response.data
        setConversations((previous) => [
          conversation,
          ...previous.filter((item) => String(item.id) !== String(conversation.id)),
        ])
        navigate(`/chat/${conversation.id}`, { replace: true, state: null })
      } catch (error) {
        if (mounted) {
          showToast(extractApiError(error, 'Could not open this chat.'), 'error')
          setLoading(false)
          navigate('/chat', { replace: true, state: null })
        }
      }
    }

    resolveConversation()
    return () => {
      mounted = false
    }
  }, [conversationId, resolvingConnection, navigate, showToast, user?.id])

  useEffect(() => {
    if (resolvingConnection) {
      setLoading(true)
      setMessages([])
      return undefined
    }

    if (!conversationId) {
      setLoading(false)
      setMessages([])
      return
    }

    let mounted = true
    setLoading(true)

    const loadMessages = async () => {
      try {
        const response = await messagingApi.getMessages(conversationId)
        if (mounted) setMessages(response.data.results || response.data || [])
      } catch (error) {
        if (mounted) {
          showToast(extractApiError(error, 'Could not load messages.'), 'error')
        }
      } finally {
        if (mounted) setLoading(false)
      }
    }

    loadMessages()
    const refreshInterval = setInterval(loadMessages, 2500)

    return () => {
      mounted = false
      clearInterval(refreshInterval)
    }
  }, [conversationId, showToast, resolvingConnection, user?.id])

  useEffect(() => {
    if (!conversationId || resolvingConnection) return undefined

    const token = tokenStorage.getAccess()
    if (!token) return undefined

    const backendUrl = new URL(import.meta.env.VITE_API_BASE_URL || '/api', window.location.origin)
    backendUrl.pathname = backendUrl.pathname.replace(/\/api\/?$/, '')
    backendUrl.protocol = backendUrl.protocol === 'https:' ? 'wss:' : 'ws:'
    const socket = new WebSocket(
      `${backendUrl.origin}/ws/chat/${conversationId}/?token=${encodeURIComponent(token)}`
    )
    socketRef.current = socket
    console.log('[Chat WS] CREATED', socket.readyState, conversationId)

    socket.onopen = () => {
      console.log('[Chat WS] OPEN', socket.readyState)
      if (document.visibilityState === 'visible') {
        socket.send(JSON.stringify({ type: 'read' }))
      }
    }

    socket.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data)

        if (data.type === 'call_signal') {
          callSignalHandlerRef.current?.(data)
          return
        }

        if (data.type === 'typing') {
          setTypingUser(data.is_typing ? data.sender_name : '')
          return
        }

        if (data.type === 'read_receipt') {
          const ids = new Set(data.message_ids || [])
          setMessages((current) =>
            current.map((item) =>
              ids.has(item.id) ? { ...item, read_at: data.read_at } : item
            )
          )
          return
        }

        if (data.type === 'message_deleted') {
          setMessages((current) =>
            current.filter((item) => String(item.id) !== String(data.message_id))
          )
          return
        }

        if (data.type === 'chat_blocked') {
          cleanupCall()
          showToast('This chat is no longer available.', 'error')
          navigate('/connections')
          return
        }

        if (data.type === 'error') {
          showToast(data.detail || 'Message could not be sent.', 'error')
          return
        }

        const message = data.message || data
        if (!message.id) return

        setMessages((current) =>
          current.some((item) => item.id === message.id)
            ? current
            : [...current, message]
        )

        if (
          String(message.sender_id) !== String(user?.id) &&
          document.visibilityState === 'visible' &&
          socket.readyState === WebSocket.OPEN
        ) {
          socket.send(JSON.stringify({ type: 'read' }))
        }
      } catch {
        // Ignore invalid socket payloads.
      }
    }

    socket.onerror = () => {
      console.log('[Chat WS] ERROR', socket.readyState)
      console.warn('Chat WebSocket connection error.')
    }

    socket.onclose = (event) => {
      console.log('[Chat WS] CLOSED', event.code, event.reason, socket.readyState)
    }

    return () => {
      console.log('[Chat WS] CLEANUP', socket.readyState)
      socket.close()
      socketRef.current = null
    }
  }, [conversationId, showToast, user?.id, resolvingConnection])

  useEffect(() => {
    const incoming = Boolean(incomingCall)
    const ringing = incoming || callStatus === 'calling'
    if (!ringing) return undefined

    let audio
    let interval
    let stopped = false

    const playTone = async () => {
      try {
        const Audio = window.AudioContext || window.webkitAudioContext
        if (!Audio || stopped) return
        audio = audio || new Audio()
        if (audio.state === 'suspended') await audio.resume()
        if (stopped) return

        const now = audio.currentTime
        ;(incoming ? [660, 880] : [480, 620]).forEach((frequency, index) => {
          const oscillator = audio.createOscillator()
          const gain = audio.createGain()
          oscillator.frequency.value = frequency
          oscillator.type = 'sine'
          gain.gain.setValueAtTime(0.0001, now)
          gain.gain.exponentialRampToValueAtTime(0.12, now + 0.04)
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28)
          oscillator.connect(gain)
          gain.connect(audio.destination)
          oscillator.start(now + index * 0.32)
          oscillator.stop(now + index * 0.32 + 0.3)
        })
      } catch (error) {
        console.warn('Call ringtone unavailable:', error)
      }
    }

    playTone()
    interval = window.setInterval(playTone, incoming ? 1500 : 1800)

    return () => {
      stopped = true
      window.clearInterval(interval)
      if (audio && audio.state !== 'closed') audio.close().catch(() => {})
    }
  }, [incomingCall, callStatus])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const activeConversation = conversations.find(
    (item) => String(item.id) === String(conversationId)
  )
  const peer = activeConversation?.peer
  const isCallActive = callStatus !== 'idle' || Boolean(incomingCall)


  const sendCallSignal = (type, data = {}) => {
    const socket = socketRef.current
    if (socket?.readyState !== WebSocket.OPEN) {
      showToast('Chat connection unavailable. Please try again.', 'error')
      return false
    }
    socket.send(JSON.stringify({ type, data }))
    return true
  }

  const cleanupCall = () => {
    peerConnectionRef.current?.close()
    peerConnectionRef.current = null
    localStreamRef.current?.getTracks().forEach((track) => track.stop())
    localStreamRef.current = null
    setLocalStream(null)
    setRemoteStream(null)
    setIncomingCall(null)
    setCallStatus('idle')
    setIsMuted(false)
    setCameraEnabled(true)
    pendingCandidatesRef.current = []
  }

  const createPeerConnection = (stream) => {
    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
    })

    peerConnectionRef.current = pc

    if (stream) {
      stream.getTracks().forEach((track) => pc.addTrack(track, stream))
    }

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        sendCallSignal('ice_candidate', { candidate: event.candidate })
      }
    }

    pc.ontrack = (event) => {
      console.log('[WebRTC] Remote track received:', event.track.kind, event.track.readyState)

      const remote = event.streams?.[0]
      if (remote) {
        setRemoteStream(remote)
      } else if (event.track) {
        setRemoteStream((current) => {
          const stream = current || new MediaStream()
          if (!stream.getTracks().some((track) => track.id === event.track.id)) {
            stream.addTrack(event.track)
          }
          return stream
        })
      }
    }

    pc.onconnectionstatechange = () => {
      if (['failed', 'disconnected', 'closed'].includes(pc.connectionState)) {
        if (pc.connectionState !== 'disconnected') cleanupCall()
      }
    }

    return pc
  }

  const startCall = async (type) => {
    if (callStatus !== 'idle') return

    if (!navigator.mediaDevices?.getUserMedia) {
      showToast('Microphone and camera require HTTPS or localhost.', 'error')
      return
    }

    try {
      callTypeRef.current = type
      setCallType(type)
      setCallStatus('calling')

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: type === 'video',
      })

      localStreamRef.current = stream
      setLocalStream(stream)

      const pc = createPeerConnection(stream)
      const offer = await pc.createOffer()
      await pc.setLocalDescription(offer)

      if (!sendCallSignal('call_offer', {
        description: pc.localDescription,
        call_type: type,
      })) {
        cleanupCall()
      }
    } catch (error) {
      cleanupCall()
      showToast(error.message || 'Could not start the call. Check device permissions.', 'error')
    }
  }

  const acceptCall = async () => {
    if (!incomingCall) return

    try {
      const type = incomingCall.call_type || 'audio'
      callTypeRef.current = type
      setCallType(type)

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: type === 'video',
      })

      localStreamRef.current = stream
      setLocalStream(stream)

      const pc = createPeerConnection()
      await pc.setRemoteDescription(new RTCSessionDescription(incomingCall.description))

      // Attach B's media to the audio/video transceivers offered by A.
      for (const track of stream.getTracks()) {
        const transceiver = pc.getTransceivers().find(
          (item) => item.receiver?.track?.kind === track.kind && !item.stopped
        )

        if (transceiver) {
          await transceiver.sender.replaceTrack(track)
          transceiver.direction = 'sendrecv'
        } else {
          pc.addTrack(track, stream)
        }
      }

      for (const candidate of pendingCandidatesRef.current) {
        await pc.addIceCandidate(new RTCIceCandidate(candidate))
      }
      pendingCandidatesRef.current = []

      const answer = await pc.createAnswer()
      await pc.setLocalDescription(answer)

      if (sendCallSignal('call_answer', { description: pc.localDescription })) {
        setIncomingCall(null)
        setCallStatus('connected')
      } else {
        cleanupCall()
      }
    } catch (error) {
      cleanupCall()
      showToast(error.message || 'Could not accept the call.', 'error')
    }
  }

  const rejectCall = () => {
    sendCallSignal('call_reject')
    cleanupCall()
  }

  const endCall = () => {
    sendCallSignal('call_end')
    cleanupCall()
  }

  const toggleMute = () => {
    const next = !isMuted
    localStreamRef.current?.getAudioTracks().forEach((track) => {
      track.enabled = !next
    })
    setIsMuted(next)
  }

  const toggleCamera = () => {
    const next = !cameraEnabled
    localStreamRef.current?.getVideoTracks().forEach((track) => {
      track.enabled = !next
    })
    setCameraEnabled(next)
  }

  callSignalHandlerRef.current = async (signal) => {
    try {
      const { event_type: type, data = {} } = signal

      if (type === 'call_offer') {
        if (callStatus !== 'idle' || incomingCall) {
          sendCallSignal('call_reject')
          return
        }
        setIncomingCall({
          ...data,
          sender_id: signal.sender_id,
        })
        setCallType(data.call_type || 'audio')
        setCallStatus('incoming')
      } else if (type === 'call_answer') {
        const pc = peerConnectionRef.current
        if (pc && data.description) {
          await pc.setRemoteDescription(new RTCSessionDescription(data.description))
          for (const candidate of pendingCandidatesRef.current) {
            await pc.addIceCandidate(new RTCIceCandidate(candidate))
          }
          pendingCandidatesRef.current = []
          setCallStatus('connected')
        }
      } else if (type === 'ice_candidate') {
        const pc = peerConnectionRef.current
        if (data.candidate) {
          if (pc?.remoteDescription) {
            await pc.addIceCandidate(new RTCIceCandidate(data.candidate))
          } else {
            pendingCandidatesRef.current.push(data.candidate)
          }
        }
      } else if (type === 'call_reject') {
        cleanupCall()
        showToast('The other person declined the call.', 'info')
      } else if (type === 'call_end') {
        cleanupCall()
        showToast('Call ended.', 'info')
      }
    } catch (error) {
      cleanupCall()
      showToast(error.message || 'Call connection failed.', 'error')
    }
  }

  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream
      localVideoRef.current.play().catch((error) => {
        console.warn('[WebRTC] Local video playback:', error.message)
      })
    }
  }, [localStream, callStatus, callType])

  useEffect(() => {
    if (remoteAudioRef.current && remoteStream) {
      remoteAudioRef.current.srcObject = remoteStream
      remoteAudioRef.current.play().catch((error) => {
        console.warn('[WebRTC] Remote audio playback:', error.message)
      })
    }
    if (remoteVideoRef.current && remoteStream) {
      remoteVideoRef.current.srcObject = remoteStream
      remoteVideoRef.current.play().catch((error) => {
        console.warn('[WebRTC] Remote video playback:', error.message)
      })
    }
  }, [remoteStream, callStatus, callType])

  useEffect(() => {
    return () => {
      peerConnectionRef.current?.close()
      localStreamRef.current?.getTracks().forEach((track) => track.stop())
    }
  }, [])

  const handleTyping = (value) => {
    setContent(value)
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

  const stopTyping = () => {
    clearTimeout(typingTimeoutRef.current)
    const socket = socketRef.current
    if (typingActiveRef.current && socket?.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: 'typing', is_typing: false }))
    }
    typingActiveRef.current = false
    setTypingUser('')
  }

  const deleteMessage = async (messageId) => {
    if (!window.confirm('Delete this message for everyone?')) return

    try {
      await messagingApi.deleteMessage(messageId)
      setMessages((current) =>
        current.filter((item) => String(item.id) !== String(messageId))
      )
      showToast('Message deleted for everyone.', 'success')
    } catch (error) {
      showToast(extractApiError(error, 'Could not delete message.'), 'error')
    }
  }

  const sendMessage = async (event) => {
    event.preventDefault()
    const text = content.trim()
    if (!text || sending || !conversationId) return

    setSending(true)
    try {
      const socket = socketRef.current
      if (socket?.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ content: text }))
      } else {
        const response = await messagingApi.sendMessage(conversationId, text)
        const message = response.data
        setMessages((current) =>
          current.some((item) => item.id === message.id)
            ? current
            : [...current, message]
        )
      }
      setContent('')
      stopTyping()
    } catch (error) {
      showToast(extractApiError(error, 'Message could not be sent.'), 'error')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-pink-400">
          SkillSwap Community
        </p>
        <h1 className="mt-1 font-display text-3xl font-extrabold text-white">Messages</h1>
        <p className="mt-1 text-sm text-slate-400">
          Chat with your accepted learning connections.
        </p>
      </div>

      <div className={`glass-panel grid min-h-[620px] overflow-hidden rounded-3xl ${isCallActive ? "grid-cols-1" : "md:grid-cols-[320px_1fr]"}`}>
        <aside className={isCallActive ? "hidden" : "border-b border-white/[0.08] md:border-b-0 md:border-r"}>
          <div className="border-b border-white/[0.08] p-5">
            <h2 className="font-display text-lg font-bold text-white">Conversations</h2>
            <p className="mt-1 text-xs text-slate-400">
              {conversations.length} connected chats
            </p>
          </div>

          <div className="max-h-[520px] overflow-y-auto p-3">
            {conversations.length === 0 ? (
              <div className="p-5 text-center text-sm text-slate-400">
                No conversations yet. Connect with a learner or mentor to start chatting.
                <Link to="/explore-mentors" className="mt-3 block text-pink-300">
                  Explore mentors
                </Link>
              </div>
            ) : (
              conversations.map((conversation) => {
                const person = conversation.peer
                const active = String(conversation.id) === String(conversationId)
                return (
                  <button
                    key={conversation.id}
                    type="button"
                    onClick={() => navigate(`/chat/${conversation.id}`)}
                    className={`mb-2 flex w-full items-center gap-3 rounded-2xl p-3 text-left transition ${
                      active
                        ? 'border border-violet-400/30 bg-violet-500/15'
                        : 'border border-transparent hover:bg-white/[0.05]'
                    }`}
                  >
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-violet-600/40 to-pink-500/40 text-white">
                      {person?.profile_picture_url ? (
                        <img
                          src={person.profile_picture_url}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <UserCircle2 className="h-6 w-6" />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-white">
                        {person?.full_name || 'SkillSwap Member'}
                      </span>
                      <span className="mt-1 block truncate text-xs text-slate-400">
                        {conversation.last_message?.content || 'Start a conversation'}
                      </span>
                    </span>
                  </button>
                )
              })
            )}
          </div>
        </aside>

        <section className="flex min-h-[520px] flex-col">
          {!conversationId ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-violet-500/15 text-violet-300">
                <MessageCircle className="h-8 w-8" />
              </span>
              <h2 className="mt-5 font-display text-xl font-bold text-white">
                Your learning conversations
              </h2>
              <p className="mt-2 max-w-sm text-sm text-slate-400">
                Select a connection to start a private conversation.
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-3 border-b border-white/[0.08] p-4">
                <button
                  type="button"
                  onClick={() => navigate('/chat')}
                  className="rounded-xl p-2 text-slate-400 hover:bg-white/10 hover:text-white md:hidden"
                  aria-label="Back to conversations"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-violet-600/40 to-pink-500/40 text-white">
                  {peer?.profile_picture_url ? (
                    <img src={peer.profile_picture_url} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <UserCircle2 className="h-6 w-6" />
                  )}
                </div>
                <div className="min-w-0">
                  <h2 className="truncate font-semibold text-white">
                    {peer?.full_name || 'SkillSwap Chat'}
                  </h2>
                  <p className="text-xs text-emerald-400">Connected member</p>
                </div>
                <div className="ml-auto flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => startCall('audio')}
                  disabled={callStatus !== 'idle'}
                  title="Voice call"
                  aria-label="Start voice call"
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-violet-400/30 bg-gradient-to-r from-violet-600/20 to-pink-500/20 text-pink-200 transition hover:brightness-125 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Phone className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => startCall('video')}
                  disabled={callStatus !== 'idle'}
                  title="Video call"
                  aria-label="Start video call"
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-violet-400/20 bg-violet-500/10 text-violet-300 transition hover:bg-violet-500/20 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Video className="h-5 w-5" />
                  </button>
                </div>
              </div>

              {incomingCall && (
                <div className="m-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-violet-400/30 bg-violet-500/10 p-4">
                  <div>
                    <p className="font-semibold text-white">
                      Incoming {incomingCall.call_type === 'video' ? 'video' : 'voice'} call
                    </p>
                    <p className="text-sm text-slate-400">Someone is calling you.</p>
                  </div>
                  <div className="flex gap-2">
                    <button type="button" onClick={acceptCall} className="rounded-xl bg-gradient-to-r from-violet-600 to-pink-600 px-4 py-2 text-sm font-semibold text-white hover:brightness-110">
                      Accept
                    </button>
                    <button type="button" onClick={rejectCall} className="rounded-xl bg-gradient-to-r from-violet-600 to-pink-600 px-4 py-2 text-sm font-semibold text-white hover:brightness-110">
                      Decline
                    </button>
                  </div>
                </div>
              )}

              {['calling', 'connected'].includes(callStatus) && (
                <div className="m-4 space-y-4 rounded-2xl border border-violet-400/20 bg-slate-900/80 p-4">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold text-white">
                      {callStatus === 'calling' ? 'Calling...' : `${callType === 'video' ? 'Video' : 'Voice'} call connected`}
                    </p>
                    <span className="text-xs text-pink-300">{callStatus === 'connected' ? 'Connected' : 'Waiting'}</span>
                  </div>

                  {callType === 'video' && (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <video ref={remoteVideoRef} autoPlay playsInline className="aspect-video w-full rounded-xl bg-black object-cover" />
                      <video ref={localVideoRef} autoPlay muted playsInline className="aspect-video w-full rounded-xl bg-black object-cover" />
                    </div>
                  )}
                  <audio ref={remoteAudioRef} autoPlay />

                  <div className="flex flex-wrap justify-center gap-3">
                    <button type="button" onClick={toggleMute} className="flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2 text-sm text-white hover:bg-white/20">
                      {isMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                      {isMuted ? 'Unmute' : 'Mute'}
                    </button>
                    {callType === 'video' && (
                      <button type="button" onClick={toggleCamera} className="flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2 text-sm text-white hover:bg-white/20">
                        <VideoOff className="h-4 w-4" />
                        {cameraEnabled ? 'Camera Off' : 'Camera On'}
                      </button>
                    )}
                    <button type="button" onClick={endCall} className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-pink-600 px-4 py-2 text-sm font-semibold text-white hover:brightness-110">
                      <PhoneOff className="h-4 w-4" />
                      End Call
                    </button>
                  </div>
                </div>
              )}

              {!isCallActive && (
                <>
              <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
                {loading ? (
                  <p className="text-center text-sm text-slate-400">Loading messages...</p>
                ) : messages.length === 0 ? (
                  <p className="pt-16 text-center text-sm text-slate-400">
                    No messages yet. Say hello!
                  </p>
                ) : (
                  messages.map((message) => {
                    const mine = String(message.sender_id || message.sender?.id) === String(user?.id)
                    return (
                      <div key={message.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                        <div
                          className={`max-w-[85%] rounded-2xl px-4 py-3 sm:max-w-[75%] ${
                            mine
                              ? 'rounded-br-md bg-gradient-to-r from-violet-600 to-pink-500 text-white shadow-lg shadow-violet-950/30'
                              : 'rounded-bl-md border border-white/10 bg-white/[0.06] text-slate-100'
                          }`}
                        >
                          <p className="whitespace-pre-wrap break-words text-sm">{message.content}</p>
                          <div className="mt-1 flex items-center justify-end gap-2">
                            {mine && (
                              <button
                                type="button"
                                title="Delete for everyone"
                                aria-label="Delete message for everyone"
                                onClick={() => deleteMessage(message.id)}
                                className="rounded p-1 text-pink-100/70 transition hover:bg-white/10 hover:text-white"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                            <span className={`text-[10px] ${mine ? 'text-pink-100/90' : 'text-slate-500'}`}>
                              {message.created_at
                                ? new Date(message.created_at).toLocaleTimeString([], {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })
                                : ''}
                            </span>
                            {mine && (
                              message.read_at
                                ? <CheckCheck className="h-3.5 w-3.5 text-sky-300" />
                                : <Check className="h-3.5 w-3.5 text-pink-100/90" />
                            )}
                          </div>
                        </div>
                      </div>
                    )
                  })
                )}
                <div ref={bottomRef} />
              </div>

              {typingUser && (
                <p className="px-5 pb-2 text-xs font-medium text-violet-300">
                  {typingUser} is typing...
                </p>
              )}

              <form onSubmit={sendMessage} className="flex gap-3 border-t border-white/[0.08] p-4">
                <input
                  value={content}
                  onChange={(event) => handleTyping(event.target.value)}
                  maxLength={5000}
                  placeholder="Write a message..."
                  className="min-w-0 flex-1 rounded-xl border border-white/10 bg-white/[0.05] px-4 py-3 text-sm text-white outline-none placeholder:text-slate-500 focus:border-violet-400/50"
                />
                <button
                  type="submit"
                  disabled={!content.trim() || sending}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-pink-600 px-4 py-3 text-sm font-semibold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                  <span className="hidden sm:inline">Send</span>
                </button>
              </form>
                </>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  )
}
