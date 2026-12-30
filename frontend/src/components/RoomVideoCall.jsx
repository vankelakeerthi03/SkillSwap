import { useEffect, useState } from 'react'
import {
  LiveKitRoom,
  RoomAudioRenderer,
  useParticipants,
  useTracks,
  useLocalParticipant,
  VideoTrack,
} from '@livekit/components-react'
import { Track } from 'livekit-client'
import {
  Mic, MicOff, Video, VideoOff, PhoneOff,
  LoaderCircle, AlertCircle, Users,
} from 'lucide-react'
import { learningRoomsApi, extractApiError } from '../services/api'

function ParticipantGrid() {
  const participants = useParticipants()
  const tracks = useTracks([Track.Source.Camera], { onlySubscribed: false })
  const {
    localParticipant,
    isMicrophoneEnabled,
    isCameraEnabled,
  } = useLocalParticipant()
  const [controlError, setControlError] = useState('')

  const toggleMic = async () => {
    try {
      await localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled)
      setControlError('')
    } catch {
      setControlError('Microphone could not be changed. Check browser permissions.')
    }
  }

  const toggleCamera = async () => {
    try {
      await localParticipant.setCameraEnabled(!isCameraEnabled)
      setControlError('')
    } catch {
      setControlError('Camera could not be changed. Check browser permissions.')
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="flex items-center gap-2 text-sm font-semibold text-white">
          <Users size={16} className="text-violet-300" />
          Group participants
        </p>
        <span className="rounded-full bg-violet-500/15 px-3 py-1 text-xs text-violet-200">
          {participants.length} connected
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {participants.map((participant) => {
          const cameraTrack = tracks.find(
            (track) =>
              track.participant.identity === participant.identity &&
              track.publication?.isSubscribed &&
              track.publication?.track
          )
          const cameraOn = Boolean(
            cameraTrack && participant.isCameraEnabled
          )

          return (
            <div
              key={participant.identity}
              className="relative min-h-[190px] overflow-hidden rounded-2xl border border-white/10 bg-slate-950"
            >
              {cameraOn ? (
                <VideoTrack
                  trackRef={cameraTrack}
                  className="h-full min-h-[190px] w-full object-cover"
                />
              ) : (
                <div className="flex min-h-[190px] flex-col items-center justify-center gap-3">
                  <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-violet-600 to-pink-500 text-xl font-bold text-white">
                    {(participant.name || participant.identity || 'U')[0].toUpperCase()}
                  </div>
                  <span className="text-xs text-slate-300">
                    Camera is off
                  </span>
                </div>
              )}

              <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-black/60 px-3 py-2">
                <span className="truncate text-xs font-semibold text-white">
                  {participant.name || participant.identity}
                  {participant.isLocal ? ' (You)' : ''}
                </span>
                <span className="text-slate-200">
                  {participant.isMicrophoneEnabled
                    ? <Mic size={14} />
                    : <MicOff size={14} />}
                </span>
              </div>
            </div>
          )
        })}
      </div>

      {controlError && (
        <p className="text-xs text-rose-300">{controlError}</p>
      )}

      <div className="flex flex-wrap items-center justify-center gap-3 border-t border-white/10 pt-4">
        <button
          type="button"
          onClick={toggleMic}
          className={`flex items-center gap-2 rounded-xl px-4 py-3 text-xs font-semibold ${
            isMicrophoneEnabled
              ? 'bg-white/10 text-white'
              : 'bg-rose-500/20 text-rose-200'
          }`}
        >
          {isMicrophoneEnabled ? <Mic size={17} /> : <MicOff size={17} />}
          {isMicrophoneEnabled ? 'Mute' : 'Unmute'}
        </button>

        <button
          type="button"
          onClick={toggleCamera}
          className={`flex items-center gap-2 rounded-xl px-4 py-3 text-xs font-semibold ${
            isCameraEnabled
              ? 'bg-white/10 text-white'
              : 'bg-rose-500/20 text-rose-200'
          }`}
        >
          {isCameraEnabled ? <Video size={17} /> : <VideoOff size={17} />}
          {isCameraEnabled ? 'Camera Off' : 'Camera On'}
        </button>
      </div>

      <RoomAudioRenderer />
    </div>
  )
}

export default function RoomVideoCall({ roomId, onLeave }) {
  const [credentials, setCredentials] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true

    const getToken = async () => {
      try {
        const response = await learningRoomsApi.getVideoToken(roomId)
        if (active) setCredentials(response.data)
      } catch (err) {
        if (active) {
          setError(extractApiError(err, 'Could not join the group call.'))
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    getToken()
    return () => { active = false }
  }, [roomId])

  if (loading) {
    return (
      <div className="my-4 flex items-center justify-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-8 text-sm text-slate-300">
        <LoaderCircle className="animate-spin" size={19} />
        Connecting to group call...
      </div>
    )
  }

  if (error || !credentials?.token || !credentials?.server_url) {
    return (
      <div className="my-4 flex items-center gap-3 rounded-2xl border border-rose-400/20 bg-rose-500/10 p-4 text-sm text-rose-200">
        <AlertCircle size={18} />
        <span className="flex-1">{error || 'Invalid group call credentials.'}</span>
        <button type="button" onClick={onLeave} className="underline">
          Close
        </button>
      </div>
    )
  }

  return (
    <div className="my-4 space-y-4 rounded-2xl border border-violet-400/20 bg-slate-950/50 p-3 sm:p-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="font-bold text-white">Live Group Call</p>
          <p className="text-xs text-slate-400">
            Everyone in this room can join and see connected participants.
          </p>
        </div>
        <button
          type="button"
          onClick={onLeave}
          className="flex shrink-0 items-center gap-2 rounded-xl bg-rose-600 px-3 py-2.5 text-xs font-semibold text-white hover:bg-rose-500"
        >
          <PhoneOff size={15} />
          Leave Call
        </button>
      </div>

      <LiveKitRoom
        serverUrl={credentials.server_url}
        token={credentials.token}
        connect={true}
        audio={true}
        video={true}
        options={{ adaptiveStream: true, dynacast: true }}
        onError={(err) => setError(err?.message || 'LiveKit connection error.')}
      >
        <ParticipantGrid />
      </LiveKitRoom>
    </div>
  )
}
