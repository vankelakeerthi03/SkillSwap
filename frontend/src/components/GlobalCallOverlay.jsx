import { useEffect, useRef } from 'react'
import {
  Camera,
  CameraOff,
  Mic,
  MicOff,
  Phone,
  PhoneCall,
  PhoneOff,
  X,
} from 'lucide-react'
import { useCalls } from '../context/CallContext'

export function GlobalCallOverlay() {
  const {
    call,
    localStream,
    remoteStream,
    muted,
    cameraOff,
    error,
    clearError,
    acceptCall,
    rejectCall,
    endCall,
    toggleMute,
    toggleCamera,
  } = useCalls()

  const localVideoRef = useRef(null)
  const remoteVideoRef = useRef(null)
  const remoteAudioRef = useRef(null)

  useEffect(() => {
    const video = localVideoRef.current
    if (!video) return

    video.srcObject = localStream || null
    if (localStream) {
      video.play().catch((playError) => {
        console.warn('[Call] Local video playback:', playError.message)
      })
    }
  }, [localStream, call?.status, call?.callType])

  useEffect(() => {
    const video = remoteVideoRef.current
    const audio = remoteAudioRef.current

    if (video) {
      video.srcObject = remoteStream || null
      if (remoteStream) {
        video.play().catch((playError) => {
          console.warn('[Call] Remote video playback:', playError.message)
        })
      }
    }

    if (audio) {
      audio.srcObject = remoteStream || null
      if (remoteStream) {
        audio.play().catch((playError) => {
          console.warn('[Call] Remote audio playback:', playError.message)
        })
      }
    }
  }, [remoteStream, call?.status, call?.callType])

  if (!call && !error) return null

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md">
      <section className="w-full max-w-md overflow-hidden rounded-3xl border border-violet-400/25 bg-slate-900 text-white shadow-2xl shadow-violet-950/50">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-violet-200">
            <PhoneCall className="h-4 w-4" />
            SkillSwap Call
          </div>
          <button
            type="button"
            onClick={clearError}
            className="rounded-full p-1 text-slate-400 hover:bg-white/10 hover:text-white"
            aria-label="Close call notification"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="m-4 rounded-xl border border-rose-400/20 bg-rose-500/10 p-3 text-sm text-rose-200">
            {error}
          </div>
        )}

        {call && (
          <div className="p-5 text-center">
            <div className="mb-4">
              <div className="mx-auto mb-3 flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-pink-500 text-2xl font-bold shadow-lg shadow-violet-950/40">
                {(call.peerName || 'M').slice(0, 1).toUpperCase()}
              </div>
              <h2 className="text-xl font-bold">{call.peerName}</h2>
              <p className="mt-1 text-sm text-slate-400">
                {call.status === 'incoming'
                  ? `Incoming ${call.callType === 'video' ? 'video' : 'voice'} call`
                  : call.status === 'calling'
                    ? 'Calling…'
                    : 'Connected'}
              </p>
            </div>

            {call.status !== 'incoming' && call.callType === 'video' && (
              <div className="relative mb-5 aspect-video overflow-hidden rounded-2xl bg-slate-950">
                <video
                  ref={remoteVideoRef}
                  autoPlay
                  playsInline
                  className="h-full w-full object-cover"
                />
                <video
                  ref={localVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className="absolute bottom-3 right-3 h-20 w-28 rounded-xl border border-white/30 bg-slate-800 object-cover"
                />
                {cameraOff && (
                  <span className="absolute bottom-3 left-3 rounded-lg bg-black/60 px-2 py-1 text-xs">
                    Camera off
                  </span>
                )}
              </div>
            )}

            <audio ref={remoteAudioRef} autoPlay />

            {call.status === 'incoming' ? (
              <div className="mt-6 flex justify-center gap-8">
                <button
                  type="button"
                  onClick={rejectCall}
                  className="flex h-14 w-14 items-center justify-center rounded-full bg-rose-600 text-white transition hover:bg-rose-500"
                  aria-label="Reject call"
                >
                  <PhoneOff className="h-6 w-6" />
                </button>
                <button
                  type="button"
                  onClick={acceptCall}
                  className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-600 text-white transition hover:bg-emerald-500"
                  aria-label="Accept call"
                >
                  <Phone className="h-6 w-6" />
                </button>
              </div>
            ) : (
              <div className="mt-5 flex items-center justify-center gap-4">
                <button
                  type="button"
                  onClick={toggleMute}
                  className={`flex h-12 w-12 items-center justify-center rounded-full ${muted ? 'bg-rose-600' : 'bg-slate-700 hover:bg-slate-600'}`}
                  aria-label={muted ? 'Unmute microphone' : 'Mute microphone'}
                >
                  {muted ? <MicOff /> : <Mic />}
                </button>
                {call.callType === 'video' && (
                  <button
                    type="button"
                    onClick={toggleCamera}
                    className={`flex h-12 w-12 items-center justify-center rounded-full ${cameraOff ? 'bg-rose-600' : 'bg-slate-700 hover:bg-slate-600'}`}
                    aria-label={cameraOff ? 'Turn camera on' : 'Turn camera off'}
                  >
                    {cameraOff ? <CameraOff /> : <Camera />}
                  </button>
                )}
                <button
                  type="button"
                  onClick={endCall}
                  className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-600 transition hover:bg-rose-500"
                  aria-label="End call"
                >
                  <PhoneOff />
                </button>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  )
}
