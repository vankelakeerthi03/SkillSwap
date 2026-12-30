import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react'
import { useAuth } from './AuthContext'
import { tokenStorage } from '../services/api'

const CallContext = createContext(null)

const rtcConfig = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
}

export function CallProvider({ children }) {
  const { user, loading } = useAuth()
  const [socketReady, setSocketReady] = useState(false)
  const [call, setCall] = useState(null)
  const [localStream, setLocalStream] = useState(null)
  const [remoteStream, setRemoteStream] = useState(null)
  const [muted, setMuted] = useState(false)
  const [cameraOff, setCameraOff] = useState(false)
  const [error, setError] = useState('')

  const socketRef = useRef(null)
  const pcRef = useRef(null)
  const callRef = useRef(null)
  const localStreamRef = useRef(null)
  const remoteStreamRef = useRef(null)
  const pendingRemoteCandidatesRef = useRef([])
  const pendingLocalCandidatesRef = useRef([])
  const remoteReadyRef = useRef(false)
  const reconnectTimerRef = useRef(null)

  const updateCall = useCallback((next) => {
    const resolved = typeof next === 'function' ? next(callRef.current) : next
    callRef.current = resolved
    setCall(resolved)
  }, [])

  const send = useCallback((payload) => {
    const socket = socketRef.current
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      throw new Error('Calling connection is not ready. Please try again.')
    }
    socket.send(JSON.stringify(payload))
  }, [])

  const cleanupCall = useCallback(() => {
    if (pcRef.current) {
      pcRef.current.ontrack = null
      pcRef.current.onicecandidate = null
      pcRef.current.close()
      pcRef.current = null
    }

    localStreamRef.current?.getTracks().forEach((track) => track.stop())
    remoteStreamRef.current?.getTracks().forEach((track) => track.stop())

    localStreamRef.current = null
    remoteStreamRef.current = null
    pendingRemoteCandidatesRef.current = []
    pendingLocalCandidatesRef.current = []
    remoteReadyRef.current = false

    setLocalStream(null)
    setRemoteStream(null)
    setMuted(false)
    setCameraOff(false)
    updateCall(null)
  }, [updateCall])

  const flushRemoteCandidates = useCallback(async () => {
    const pc = pcRef.current
    if (!pc?.remoteDescription) return

    const candidates = pendingRemoteCandidatesRef.current.splice(0)
    for (const candidate of candidates) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate))
      } catch {
        // Ignore invalid ICE candidates.
      }
    }
  }, [])

  const flushLocalCandidates = useCallback(() => {
    const callId = callRef.current?.callId
    if (!callId) return

    const candidates = pendingLocalCandidatesRef.current.splice(0)
    candidates.forEach((candidate) => {
      try {
        send({
          type: 'ice_candidate',
          call_id: callId,
          data: { candidate },
        })
      } catch {
        pendingLocalCandidatesRef.current.push(candidate)
      }
    })
  }, [send])

  const createPeerConnection = useCallback((stream, role) => {
    const pc = new RTCPeerConnection(rtcConfig)
    const remote = new MediaStream()

    pcRef.current = pc
    remoteStreamRef.current = remote
    setRemoteStream(remote)

    stream.getTracks().forEach((track) => pc.addTrack(track, stream))

    pc.ontrack = (event) => {
      event.streams[0]?.getTracks().forEach((track) => {
        if (!remote.getTracks().some((item) => item.id === track.id)) {
          remote.addTrack(track)
        }
      })
      setRemoteStream(new MediaStream(remote.getTracks()))
    }

    pc.onicecandidate = (event) => {
      if (!event.candidate) return

      const candidate = event.candidate.toJSON()

      if (role === 'caller' && !callRef.current?.callId) {
        pendingLocalCandidatesRef.current.push(candidate)
        return
      }

      if (!callRef.current?.callId) return

      try {
        send({
          type: 'ice_candidate',
          call_id: callRef.current.callId,
          data: { candidate },
        })
      } catch {
        pendingLocalCandidatesRef.current.push(candidate)
      }
    }

    return pc
  }, [send])

  const startCall = useCallback(async (
    recipientId,
    callType = 'audio',
    recipientName = 'SkillSwap member',
  ) => {
    if (!recipientId) {
      setError('Could not identify this connection.')
      return
    }
    if (callRef.current) {
      setError('You already have an active call.')
      return
    }
    if (!socketRef.current || socketRef.current.readyState !== WebSocket.OPEN) {
      setError('Calling connection is not ready. Please try again.')
      return
    }

    setError('')

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: callType === 'video',
      })

      localStreamRef.current = stream
      setLocalStream(stream)

      updateCall({
        role: 'caller',
        status: 'calling',
        callId: null,
        peerId: String(recipientId),
        peerName: recipientName,
        callType,
      })

      const pc = createPeerConnection(stream, 'caller')
      const offer = await pc.createOffer()
      await pc.setLocalDescription(offer)

      send({
        type: 'call_offer',
        recipient_id: String(recipientId),
        call_type: callType,
        description: pc.localDescription.toJSON(),
      })
    } catch (err) {
      cleanupCall()
      setError(
        err?.name === 'NotAllowedError'
          ? 'Microphone or camera permission was denied.'
          : err?.message || 'Could not start the call.',
      )
    }
  }, [cleanupCall, createPeerConnection, send, updateCall])

  const acceptCall = useCallback(async () => {
    const incoming = callRef.current
    if (!incoming || incoming.status !== 'incoming') return

    try {
      setError('')
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: incoming.callType === 'video',
      })

      localStreamRef.current = stream
      setLocalStream(stream)

      const pc = createPeerConnection(stream, 'receiver')
      await pc.setRemoteDescription(
        new RTCSessionDescription(incoming.description),
      )
      remoteReadyRef.current = true
      await flushRemoteCandidates()

      const answer = await pc.createAnswer()
      await pc.setLocalDescription(answer)

      send({
        type: 'call_answer',
        call_id: incoming.callId,
        data: { description: pc.localDescription.toJSON() },
      })

      updateCall({ ...incoming, status: 'connected' })
    } catch (err) {
      setError(
        err?.name === 'NotAllowedError'
          ? 'Microphone or camera permission was denied.'
          : err?.message || 'Could not accept the call.',
      )
      try {
        send({
          type: 'call_reject',
          call_id: incoming.callId,
          data: { reason: 'media_error' },
        })
      } catch {
        // Socket may be disconnected.
      }
      cleanupCall()
    }
  }, [cleanupCall, createPeerConnection, flushRemoteCandidates, send, updateCall])

  const rejectCall = useCallback(() => {
    const current = callRef.current
    if (!current?.callId) return

    try {
      send({
        type: 'call_reject',
        call_id: current.callId,
        data: { reason: 'rejected' },
      })
    } catch {
      // Continue local cleanup.
    }
    cleanupCall()
  }, [cleanupCall, send])

  const endCall = useCallback(() => {
    const current = callRef.current
    if (current?.callId) {
      try {
        send({
          type: 'call_end',
          call_id: current.callId,
          data: {},
        })
      } catch {
        // Continue local cleanup.
      }
    }
    cleanupCall()
  }, [cleanupCall, send])

  const toggleMute = useCallback(() => {
    const tracks = localStreamRef.current?.getAudioTracks() || []
    if (!tracks.length) return

    const next = !muted
    tracks.forEach((track) => { track.enabled = !next })
    setMuted(next)
  }, [muted])

  const toggleCamera = useCallback(() => {
    const tracks = localStreamRef.current?.getVideoTracks() || []
    if (!tracks.length) return

    const next = !cameraOff
    tracks.forEach((track) => { track.enabled = !next })
    setCameraOff(next)
  }, [cameraOff])

  useEffect(() => {
    if (loading || !user?.id) {
      setSocketReady(false)
      return undefined
    }

    let disposed = false
    let retryDelay = 2000

    const connect = () => {
      if (disposed) return

      const token = tokenStorage.getAccess()
      if (!token) return

      const apiUrl = new URL(
        import.meta.env.VITE_API_BASE_URL || '/api',
        window.location.origin,
      )
      const protocol = apiUrl.protocol === 'https:' ? 'wss:' : 'ws:'
      const basePath = apiUrl.pathname.replace(/\/api\/?$/, '').replace(/\/$/, '')
      const url = `${protocol}//${apiUrl.host}${basePath}/ws/calls/?token=${encodeURIComponent(token)}`
      const socket = new WebSocket(url)
      socketRef.current = socket

      socket.onopen = () => {
        if (disposed) return
        retryDelay = 2000
        setSocketReady(true)
      }

      socket.onmessage = async (message) => {
        let event
        try {
          event = JSON.parse(message.data)
        } catch {
          return
        }

        if (event.type === 'call_socket_ready') return

        if (event.type === 'incoming_call') {
          if (callRef.current) {
            try {
              send({
                type: 'call_reject',
                call_id: event.call_id,
                data: { reason: 'busy' },
              })
            } catch {
              // Socket may be closing.
            }
            return
          }

          updateCall({
            role: 'receiver',
            status: 'incoming',
            callId: event.call_id,
            peerId: event.caller_id,
            peerName: event.caller_name || 'SkillSwap member',
            callType: event.call_type,
            description: event.description,
          })
          return
        }

        if (event.type === 'call_started') {
          updateCall((current) => current ? {
            ...current,
            callId: event.call_id,
            status: 'calling',
          } : current)
          flushLocalCandidates()
          return
        }

        if (event.type === 'call_answer') {
          try {
            const description = event.data?.description
            if (description && pcRef.current) {
              await pcRef.current.setRemoteDescription(
                new RTCSessionDescription(description),
              )
              remoteReadyRef.current = true
              await flushRemoteCandidates()
              flushLocalCandidates()
              updateCall((current) => current ? {
                ...current,
                status: 'connected',
              } : current)
            }
          } catch {
            setError('Could not establish the call connection.')
            cleanupCall()
          }
          return
        }

        if (event.type === 'ice_candidate') {
          const candidate = event.data?.candidate
          if (!candidate) return

          if (pcRef.current?.remoteDescription) {
            try {
              await pcRef.current.addIceCandidate(
                new RTCIceCandidate(candidate),
              )
            } catch {
              // Ignore invalid ICE candidate.
            }
          } else {
            pendingRemoteCandidatesRef.current.push(candidate)
          }
          return
        }

        if (event.type === 'call_reject') {
          setError(
            event.data?.reason === 'busy'
              ? 'The member is busy.'
              : 'Call was declined.',
          )
          cleanupCall()
          return
        }

        if (event.type === 'call_end') {
          cleanupCall()
          return
        }

        if (event.type === 'error') {
          setError(event.detail || 'Calling error.')
          if (callRef.current?.status === 'calling' && !callRef.current?.callId) {
            cleanupCall()
          }
        }
      }

      socket.onerror = () => setSocketReady(false)

      socket.onclose = () => {
        if (socketRef.current === socket) socketRef.current = null
        setSocketReady(false)

        if (!disposed) {
          if (callRef.current) {
            cleanupCall()
            setError('Calling connection was interrupted. The call has ended. Please try again.')
          }

          reconnectTimerRef.current = window.setTimeout(connect, retryDelay)
          retryDelay = Math.min(retryDelay * 2, 15000)
        }
      }
    }

    connect()

    return () => {
      disposed = true
      window.clearTimeout(reconnectTimerRef.current)
      setSocketReady(false)
      socketRef.current?.close()
      socketRef.current = null
      cleanupCall()
    }
  }, [
    user?.id,
    loading,
    cleanupCall,
    flushLocalCandidates,
    flushRemoteCandidates,
    send,
    updateCall,
  ])

  const value = {
    call,
    socketReady,
    localStream,
    remoteStream,
    muted,
    cameraOff,
    error,
    clearError: () => setError(''),
    startCall,
    acceptCall,
    rejectCall,
    endCall,
    toggleMute,
    toggleCamera,
  }

  return (
    <CallContext.Provider value={value}>
      {children}
    </CallContext.Provider>
  )
}

export function useCalls() {
  const context = useContext(CallContext)
  if (!context) {
    throw new Error('useCalls must be used inside CallProvider')
  }
  return context
}
