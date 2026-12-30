import { motion } from 'framer-motion'
import { BadgeCheck, Check, Clock, UserCheck, Users, UserPlus, X, Phone, Video } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useToast } from '../context/ToastContext'
import { connectionsApi, extractApiError, messagingApi, profilesApi } from '../services/api'
import { useCalls } from '../context/CallContext'

export function Connections() {
  const { showToast } = useToast()
  const { startCall, socketReady } = useCalls()
  const navigate = useNavigate()
  const [tab, setTab] = useState('accepted')
  const [accepted, setAccepted] = useState([])
  const [incoming, setIncoming] = useState([])
  const [outgoing, setOutgoing] = useState([])
  const [blocked, setBlocked] = useState([])
  const [profiles, setProfiles] = useState([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState(null)

  const loadAll = useCallback(async () => {
    setLoading(true)
    try {
      const [accRes, incRes, outRes, profileRes, blockedRes] = await Promise.all([
        connectionsApi.listAccepted(),
        connectionsApi.listIncoming(),
        connectionsApi.listOutgoing(),
        profilesApi.directory(),
        connectionsApi.listBlocked(),
      ])
      setAccepted(accRes.data.results || accRes.data || [])
      setIncoming(incRes.data.results || incRes.data || [])
      setOutgoing(outRes.data.results || outRes.data || [])
      setBlocked(blockedRes.data.results || blockedRes.data || [])
      setProfiles(profileRes.data.results || profileRes.data || [])
    } catch (err) {
      showToast(extractApiError(err, 'Could not load connections.'), 'error')
    } finally {
      setLoading(false)
    }
  }, [showToast])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  const handleAction = async (id, action) => {
    setBusyId(id)
    try {
      if (action === 'accept') await connectionsApi.accept(id)
      if (action === 'reject') await connectionsApi.reject(id)
      if (action === 'cancel') await connectionsApi.cancel(id)
      showToast(`Connection request ${action}ed.`, 'success')
      await loadAll()
    } catch (err) {
      showToast(extractApiError(err, 'Action failed.'), 'error')
    } finally {
      setBusyId(null)
    }
  }

  const sendProfileRequest = async (userId) => {
    setBusyId(userId)
    try {
      await connectionsApi.sendRequest(userId)
      showToast('Connection request sent.', 'success')
      await loadAll()
    } catch (err) {
      showToast(extractApiError(err, 'Could not send connection request.'), 'error')
    } finally {
      setBusyId(null)
    }
  }

  const removeConnection = async (connectionId) => {
    if (!window.confirm(
      'Remove this connection? Its conversation and all messages will also be permanently deleted.'
    )) return

    setBusyId(connectionId)
    try {
      await connectionsApi.remove(connectionId)
      showToast('Connection removed.', 'success')
      await loadAll()
    } catch (err) {
      showToast(extractApiError(err, 'Could not remove connection.'), 'error')
    } finally {
      setBusyId(null)
    }
  }

  const blockUser = async (userId) => {
    if (!window.confirm('Block this member? They will not be able to send you connection requests or chat.')) return

    setBusyId(userId)
    try {
      await connectionsApi.block(userId)
      showToast('Member blocked.', 'success')
      await loadAll()
    } catch (err) {
      showToast(extractApiError(err, 'Could not block member.'), 'error')
    } finally {
      setBusyId(null)
    }
  }

  const unblockUser = async (userId) => {
    setBusyId(userId)
    try {
      await connectionsApi.unblock(userId)
      showToast('Member unblocked.', 'success')
      await loadAll()
    } catch (err) {
      showToast(extractApiError(err, 'Could not unblock member.'), 'error')
    } finally {
      setBusyId(null)
    }
  }

  const openChat = (connectionId) => {
    navigate(`/chat/${connectionId}`, {
      state: { resolveConnection: true },
    })
  }

  const currentList =
    tab === 'accepted' ? accepted : tab === 'incoming' ? incoming : outgoing

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-pink-400">
            Learning Network
          </p>
          <h1 className="mt-1 font-display text-3xl font-extrabold text-white">Connections</h1>
          <p className="mt-1 text-sm text-slate-400">
            Manage your accepted peers, incoming invites, and outgoing connection requests.
          </p>
        </div>
        <Link to="/explore-mentors" className="btn-primary py-2.5 text-xs">
          Find Mentors
        </Link>
      </div>

      {/* Tabs */}
      <div className="glass-panel inline-flex flex-wrap gap-1.5 rounded-2xl p-2">
        {[
          { id: 'directory', label: `All Profiles (${profiles.length})`, icon: UserPlus },
          { id: 'accepted', label: `Connected (${accepted.length})`, icon: UserCheck },
          { id: 'incoming', label: `Incoming (${incoming.length})`, icon: Users },
          { id: 'outgoing', label: `Sent (${outgoing.length})`, icon: Clock },
          { id: 'blocked', label: `Blocked (${blocked.length})`, icon: X },
        ].map((item) => {
          const Icon = item.icon
          const active = tab === item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                active
                  ? 'border border-violet-400/40 bg-gradient-to-r from-violet-600/35 to-pink-500/25 text-white'
                  : 'text-slate-400 hover:bg-white/[0.05] hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          )
        })}
      </div>

      {/* List */}
      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="skeleton h-24 rounded-2xl" />
          ))}
        </div>
      ) : (tab === 'directory' ? profiles.length === 0 : tab === 'blocked' ? blocked.length === 0 : currentList.length === 0) ? (
        <div className="glass-panel rounded-3xl p-12 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-500/20 text-violet-300">
            <Users className="h-7 w-7" />
          </span>
          <h2 className="mt-4 font-display text-xl font-bold text-white">
            {tab === 'directory'
              ? 'No profiles available'
              : tab === 'accepted'
              ? 'No connections yet'
              : tab === 'incoming'
              ? 'No incoming requests'
              : tab === 'outgoing'
              ? 'No pending sent requests'
              : 'No blocked members'}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
            Explore mentors and peers who share your learning goals to start building your SkillSwap circle.
          </p>
          <Link to="/explore-mentors" className="btn-secondary mt-6 py-2.5 text-xs">
            Explore Mentors
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {tab === 'blocked' ? blocked.map((item) => {
            const peer = item.user
            const isBusy = busyId === peer?.id
            return (
              <motion.article
                key={peer?.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="glass-card flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center"
              >
                <div>
                  <p className="font-semibold text-white">{peer?.full_name || 'SkillSwap Member'}</p>
                  <p className="text-xs text-slate-400">{peer?.headline || 'Blocked member'}</p>
                </div>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => unblockUser(peer.id)}
                  className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-200 disabled:opacity-50"
                >
                  Unblock
                </button>
              </motion.article>
            )
          }) : tab === 'directory' ? profiles.map((profile) => {
            const connection = profile.connection_status
            const status = connection?.status?.toUpperCase()
            const direction = connection?.direction?.toUpperCase()
            const isBusy = busyId === profile.user_id

            return (
              <motion.article
                key={profile.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="glass-card flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center"
              >
                <div className="flex items-center gap-4">
                  <Link
                    to={`/profiles/${profile.id}`}
                    className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-violet-400/30 bg-gradient-to-br from-violet-600/35 to-pink-500/35 font-display font-bold text-white"
                  >
                    {profile.profile_picture_url ? (
                      <img
                        src={profile.profile_picture_url}
                        alt={profile.full_name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      (profile.full_name || 'M')[0].toUpperCase()
                    )}
                  </Link>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <Link
                        to={`/profiles/${profile.id}`}
                        className="truncate font-display text-base font-bold text-white hover:text-pink-300"
                      >
                        {profile.full_name}
                      </Link>
                      {profile.is_email_verified && (
                        <BadgeCheck className="h-4 w-4 shrink-0 text-emerald-400" />
                      )}
                    </div>
                    <p className="truncate text-xs text-slate-400">
                      {profile.headline || 'SkillSwap Member'}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Link to={`/profiles/${profile.id}`} className="btn-secondary py-2 text-xs">
                    View Profile
                  </Link>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => blockUser(profile.user_id)}
                    className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-200 disabled:opacity-50"
                  >
                    Block
                  </button>

                  {status === 'ACCEPTED' ? (
                    <>
                      <span className="inline-flex items-center gap-1 rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-300">
                        <UserCheck className="h-3.5 w-3.5" />
                        Connected
                      </span>
                      <button
                        type="button"
                        onClick={() => openChat(connection.id)}
                        className="btn-primary py-2 text-xs"
                      >
                        Chat
                      </button>
                    </>
                  ) : status === 'PENDING' && direction === 'OUTGOING' ? (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleAction(connection.id, 'cancel')}
                      className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs font-semibold text-slate-300 transition hover:bg-rose-500/15 hover:text-rose-200"
                    >
                      <Clock className="h-3.5 w-3.5" />
                      Request Sent · Cancel
                    </button>
                  ) : status === 'PENDING' && direction === 'INCOMING' ? (
                    <button
                      type="button"
                      onClick={() => setTab('incoming')}
                      className="btn-primary py-2 text-xs"
                    >
                      Respond to Request
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => sendProfileRequest(profile.user_id)}
                      className="btn-primary py-2 text-xs"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      Send Request
                    </button>
                  )}
                </div>
              </motion.article>
            )
          }) : currentList.map((conn) => {
            const peer = conn.peer || (tab === 'incoming' ? conn.requester : conn.receiver)
            const isBusy = busyId === conn.id
            return (
              <motion.article
                key={conn.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="glass-card flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center"
              >
                <div className="flex items-center gap-4">
                  <Link
                    to={`/profiles/${peer?.id}`}
                    className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-violet-400/30 bg-gradient-to-br from-violet-600/35 to-pink-500/35 font-display font-bold text-white"
                  >
                    {peer?.profile_picture_url ? (
                      <img
                        src={peer.profile_picture_url}
                        alt={peer.full_name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      (peer?.full_name || 'M')[0].toUpperCase()
                    )}
                  </Link>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <Link
                        to={`/profiles/${peer?.id}`}
                        className="truncate font-display text-base font-bold text-white hover:text-pink-300"
                      >
                        {peer?.full_name}
                      </Link>
                      {peer?.is_email_verified && (
                        <BadgeCheck className="h-4 w-4 shrink-0 text-emerald-400" />
                      )}
                    </div>
                    <p className="truncate text-xs text-slate-400">
                      {peer?.headline || 'SkillSwap Member'}
                    </p>
                    {conn.message && (
                      <p className="mt-1 text-xs italic text-slate-300">&ldquo;{conn.message}&rdquo;</p>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap gap-2">
                  <Link to={`/profiles/${peer?.id}`} className="btn-secondary py-2 text-xs">
                    View Profile
                  </Link>
                  {tab === 'accepted' && (
                    <>
                      <button
                        type="button"
                        onClick={() => openChat(conn.id)}
                        className="btn-primary py-2 text-xs"
                      >
                        Chat
                      </button>
                      <button type="button" disabled={!socketReady} onClick={() => startCall(peer?.id, 'audio', peer?.full_name)} title="Start voice call">
                        <Phone className="mr-1 inline h-3.5 w-3.5" />Voice
                      </button>
                      <button type="button" disabled={!socketReady} onClick={() => startCall(peer?.id, 'video', peer?.full_name)} title="Start video call">
                        <Video className="mr-1 inline h-3.5 w-3.5" />Video
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => removeConnection(conn.id)}
                        className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-200 disabled:opacity-50"
                      >
                        Remove
                      </button>
                    </>
                  )}
                  {tab !== 'blocked' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => blockUser(peer?.id)}
                      className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-200 disabled:opacity-50"
                    >
                      Block
                    </button>
                  )}
                  {tab === 'incoming' && (
                    <>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleAction(conn.id, 'accept')}
                        className="btn-primary py-2 text-xs"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Accept
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleAction(conn.id, 'reject')}
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/20"
                      >
                        <X className="h-3.5 w-3.5" />
                        Reject
                      </button>
                    </>
                  )}
                  {tab === 'outgoing' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleAction(conn.id, 'cancel')}
                      className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs font-semibold text-slate-300 transition hover:bg-rose-500/15 hover:text-rose-200"
                    >
                      <X className="h-3.5 w-3.5" />
                      Cancel
                    </button>
                  )}
                </div>
              </motion.article>
            )
          })}
        </div>
      )}
    </div>
  )
}
