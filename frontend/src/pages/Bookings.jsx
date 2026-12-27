import { motion } from 'framer-motion'
import {
  CalendarDays,
  Check,
  Clock,
  Plus,
  RefreshCw,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useToast } from '../context/ToastContext'
import { useAuth } from '../context/AuthContext'
import { bookingsApi, reviewsApi, extractApiError } from '../services/api'

const EMPTY_SLOT = { starts_at: '', ends_at: '' }

const STATUS_STYLES = {
  PENDING: 'border-amber-400/30 bg-amber-500/10 text-amber-200',
  ACCEPTED: 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200',
  REJECTED: 'border-rose-400/30 bg-rose-500/10 text-rose-200',
  CANCELLED: 'border-slate-400/30 bg-slate-500/10 text-slate-300',
  COMPLETED: 'border-violet-400/30 bg-violet-500/10 text-violet-200',
}

function formatDate(value) {
  return new Date(value).toLocaleString([], {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
}

function StatusBadge({ status }) {
  return (
    <span className={`rounded-full border px-2.5 py-1 text-[10px] font-bold tracking-wide ${STATUS_STYLES[status] || STATUS_STYLES.PENDING}`}>
      {status}
    </span>
  )
}

export function Bookings() {
  const { showToast } = useToast()
  const { user } = useAuth()
  const [tab, setTab] = useState('available')
  const [slots, setSlots] = useState([])
  const [bookings, setBookings] = useState([])
  const [reviews, setReviews] = useState([])
  const [reviewDrafts, setReviewDrafts] = useState({})
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState(null)
  const [slotForm, setSlotForm] = useState(EMPTY_SLOT)
  const [showSlotForm, setShowSlotForm] = useState(false)
  const [selectedSkills, setSelectedSkills] = useState({})
  const [messages, setMessages] = useState({})

  const loadData = useCallback(async () => {
    try {
      const [slotRes, bookingRes, reviewRes] = await Promise.all([
        bookingsApi.getSlots(),
        bookingsApi.getBookings(),
        reviewsApi.getReviews(),
      ])
      setSlots(slotRes.data.results || slotRes.data || [])
      setBookings(bookingRes.data.results || bookingRes.data || [])
      setReviews(reviewRes.data.results || reviewRes.data || [])
    } catch (err) {
      showToast(extractApiError(err, 'Could not load booking information.'), 'error')
    } finally {
      setLoading(false)
    }
  }, [showToast])

  useEffect(() => {
    loadData()
  }, [loadData])

  const mySlots = useMemo(
    () => slots.filter((slot) => bookings.some((booking) => booking.slot === slot.id)),
    [slots, bookings]
  )

  const createSlot = async (event) => {
    event.preventDefault()
    setBusyId('slot')
    try {
      await bookingsApi.createSlot({
        starts_at: new Date(slotForm.starts_at).toISOString(),
        ends_at: new Date(slotForm.ends_at).toISOString(),
      })
      showToast('Availability slot created!', 'success')
      setSlotForm(EMPTY_SLOT)
      setShowSlotForm(false)
      await loadData()
    } catch (err) {
      showToast(extractApiError(err, 'Could not create availability.'), 'error')
    } finally {
      setBusyId(null)
    }
  }

  const requestBooking = async (slot) => {
    const skill = selectedSkills[slot.id]
    if (!skill) {
      showToast('Choose the skill you want to learn first.', 'error')
      return
    }
    setBusyId(slot.id)
    try {
      await bookingsApi.createBooking({
        slot: slot.id,
        skill,
        message: messages[slot.id] || '',
      })
      showToast('Booking request sent to mentor!', 'success')
      await loadData()
    } catch (err) {
      showToast(extractApiError(err, 'Could not request this session.'), 'error')
    } finally {
      setBusyId(null)
    }
  }

  const handleAction = async (booking, action) => {
    setBusyId(booking.id)
    try {
      const response = messages[booking.id] || ''
      if (action === 'accept') await bookingsApi.accept(booking.id, response)
      if (action === 'reject') await bookingsApi.reject(booking.id, response)
      if (action === 'cancel') await bookingsApi.cancel(booking.id)
      showToast(`Booking ${action}ed successfully.`, 'success')
      await loadData()
    } catch (err) {
      showToast(extractApiError(err, 'Booking action failed.'), 'error')
    } finally {
      setBusyId(null)
    }
  }

  const confirmCompletion = async (booking) => {
    setBusyId(booking.id)
    try {
      await bookingsApi.complete(booking.id)
      showToast('Session completion confirmed!', 'success')
      await loadData()
    } catch (err) {
      showToast(extractApiError(err, 'Could not confirm session completion.'), 'error')
    } finally {
      setBusyId(null)
    }
  }

  const submitReview = async (booking) => {
    const draft = reviewDrafts[booking.id] || { rating: 5, comment: '' }
    setBusyId(booking.id)
    try {
      await reviewsApi.createReview({
        booking: booking.id,
        rating: draft.rating,
        comment: draft.comment,
      })
      showToast('Review submitted successfully!', 'success')
      setReviewDrafts((prev) => {
        const next = { ...prev }
        delete next[booking.id]
        return next
      })
      await loadData()
    } catch (err) {
      showToast(extractApiError(err, 'Could not submit your review.'), 'error')
    } finally {
      setBusyId(null)
    }
  }

  const cancelAvailabilitySlot = async (slot) => {
    if (!window.confirm('Cancel this availability slot?')) return
    setBusyId(slot.id)
    try {
      await bookingsApi.cancelSlot(slot.id)
      showToast('Availability slot cancelled successfully.', 'success')
      await loadData()
    } catch (err) {
      showToast(extractApiError(err, 'Could not cancel this availability slot.'), 'error')
    } finally {
      setBusyId(null)
    }
  }

  const currentUserId = user?.id

  const incoming = bookings.filter(
    (booking) =>
      booking.status === 'PENDING' &&
      String(booking.mentor_id || '') === String(currentUserId || '')
  )

  const mySessions = bookings

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-pink-400">
            Peer Learning
          </p>
          <h1 className="mt-1 font-display text-3xl font-extrabold text-white">
            Session Bookings
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Schedule learning sessions, share your availability, and manage requests.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowSlotForm((value) => !value)}
          className="btn-primary py-2.5 text-xs"
        >
          <Plus className="h-4 w-4" />
          Add Availability
        </button>
      </div>

      {showSlotForm && (
        <motion.form
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          onSubmit={createSlot}
          className="glass-panel space-y-4 rounded-3xl p-5"
        >
          <h2 className="font-display text-lg font-bold text-white">Create an available time slot</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-2 text-xs text-slate-300">
              Start time
              <input
                required
                type="datetime-local"
                value={slotForm.starts_at}
                onChange={(event) => setSlotForm({ ...slotForm, starts_at: event.target.value })}
                className="input-field"
              />
            </label>
            <label className="space-y-2 text-xs text-slate-300">
              End time
              <input
                required
                type="datetime-local"
                value={slotForm.ends_at}
                onChange={(event) => setSlotForm({ ...slotForm, ends_at: event.target.value })}
                className="input-field"
              />
            </label>
          </div>
          <div className="flex gap-2">
            <button disabled={busyId === 'slot'} className="btn-primary py-2 text-xs">
              {busyId === 'slot' ? 'Saving...' : 'Save Availability'}
            </button>
            <button type="button" onClick={() => setShowSlotForm(false)} className="btn-secondary py-2 text-xs">
              Cancel
            </button>
          </div>
        </motion.form>
      )}

      <div className="glass-panel flex flex-wrap gap-1.5 rounded-2xl p-2">
        {[
          { id: 'available', label: `Available Slots (${slots.length})`, icon: CalendarDays },
          { id: 'requests', label: `Booking Requests (${incoming.length})`, icon: Clock },
          { id: 'sessions', label: `My Sessions (${mySessions.length})`, icon: Check },
        ].map((item) => {
          const Icon = item.icon
          const active = tab === item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition ${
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

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[0, 1, 2, 3].map((item) => <div key={item} className="skeleton h-44 rounded-3xl" />)}
        </div>
      ) : tab === 'available' ? (
        slots.length === 0 ? (
          <div className="glass-panel rounded-3xl p-12 text-center">
            <CalendarDays className="mx-auto h-10 w-10 text-violet-300" />
            <h2 className="mt-4 font-display text-xl font-bold text-white">No available slots</h2>
            <p className="mt-2 text-sm text-slate-400">Mentors have not published any upcoming availability yet.</p>
            <button onClick={loadData} className="btn-secondary mt-5 py-2 text-xs">
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </button>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {slots.map((slot) => (
              <motion.article
                key={slot.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="glass-card space-y-4 rounded-3xl p-5"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="rounded-xl bg-violet-500/15 p-2.5 text-violet-300">
                    <CalendarDays className="h-5 w-5" />
                  </span>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={slot.status} />
                    {String(slot.mentor) === String(currentUserId) && slot.status === 'AVAILABLE' && (
                      <button
                        type="button"
                        disabled={busyId === slot.id}
                        onClick={() => cancelAvailabilitySlot(slot)}
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-[10px] font-semibold text-rose-200"
                      >
                        <X className="h-3 w-3" />
                        {busyId === slot.id ? 'Cancelling...' : 'Cancel Slot'}
                      </button>
                    )}
                  </div>
                </div>
                <div>
                  <p className="font-display text-lg font-bold text-white">
                    {slot.mentor_name || 'SkillSwap Mentor'}
                  </p>
                  <p className="mt-1 text-sm text-slate-400">{formatDate(slot.starts_at)}</p>
                  <p className="mt-1 text-xs text-slate-500">Until {formatDate(slot.ends_at)}</p>
                </div>
                {slot.mentor_skills?.length > 0 ? (
                  <>
                    <select
                      value={selectedSkills[slot.id] || ''}
                      onChange={(event) => setSelectedSkills((prev) => ({ ...prev, [slot.id]: event.target.value }))}
                      className="input-field text-xs"
                    >
                      <option value="">Select a skill to learn</option>
                      {slot.mentor_skills.map((skill) => (
                        <option key={skill.id} value={skill.id}>{skill.name}</option>
                      ))}
                    </select>
                    <textarea
                      rows={2}
                      value={messages[slot.id] || ''}
                      onChange={(event) => setMessages((prev) => ({ ...prev, [slot.id]: event.target.value }))}
                      placeholder="Add a short message (optional)"
                      maxLength={500}
                      className="input-field resize-none text-xs"
                    />
                    <button
                      type="button"
                      disabled={busyId === slot.id}
                      onClick={() => requestBooking(slot)}
                      className="btn-primary w-full py-2.5 text-xs"
                    >
                      {busyId === slot.id ? 'Sending...' : 'Request Session'}
                    </button>
                  </>
                ) : (
                  <p className="text-xs text-amber-300">
                    This mentor has not added a teaching skill yet.
                  </p>
                )}
              </motion.article>
            ))}
          </div>
        )
      ) : tab === 'requests' ? (
        incoming.length === 0 ? (
          <div className="glass-panel rounded-3xl p-12 text-center">
            <Clock className="mx-auto h-10 w-10 text-violet-300" />
            <h2 className="mt-4 font-display text-xl font-bold text-white">No pending requests</h2>
            <p className="mt-2 text-sm text-slate-400">New learner requests will appear here.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {incoming.map((booking) => (
              <article key={booking.id} className="glass-card space-y-3 rounded-2xl p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display font-bold text-white">{booking.learner_name}</h3>
                    <p className="text-xs text-slate-400">{booking.skill_name} · {formatDate(booking.starts_at)}</p>
                  </div>
                  <StatusBadge status={booking.status} />
                </div>
                {booking.message && <p className="text-sm text-slate-300">{booking.message}</p>}
                <input
                  value={messages[booking.id] || ''}
                  onChange={(event) => setMessages((prev) => ({ ...prev, [booking.id]: event.target.value }))}
                  placeholder="Optional response to learner"
                  maxLength={500}
                  className="input-field text-xs"
                />
                <div className="flex flex-wrap gap-2">
                  <button disabled={busyId === booking.id} onClick={() => handleAction(booking, 'accept')} className="btn-primary py-2 text-xs">
                    <Check className="h-3.5 w-3.5" /> Accept
                  </button>
                  <button disabled={busyId === booking.id} onClick={() => handleAction(booking, 'reject')} className="inline-flex items-center gap-1 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-200">
                    <X className="h-3.5 w-3.5" /> Reject
                  </button>
                </div>
              </article>
            ))}
          </div>
        )
      ) : (
        mySessions.length === 0 ? (
          <div className="glass-panel rounded-3xl p-12 text-center">
            <CalendarDays className="mx-auto h-10 w-10 text-violet-300" />
            <h2 className="mt-4 font-display text-xl font-bold text-white">No sessions yet</h2>
            <p className="mt-2 text-sm text-slate-400">Your booking history will appear here.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {mySessions.map((booking) => (
              <article key={booking.id} className="glass-card flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display font-bold text-white">{booking.skill_name}</h3>
                    <StatusBadge status={booking.status} />
                  </div>
                  <p className="mt-1 text-xs text-slate-400">
                    Mentor: {booking.mentor_name} · Learner: {booking.learner_name}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">{formatDate(booking.starts_at)} – {formatDate(booking.ends_at)}</p>
                  {booking.mentor_response && <p className="mt-2 text-xs text-violet-200">Mentor response: {booking.mentor_response}</p>}

                  {booking.status === 'ACCEPTED' && (
                    <div className="mt-3 space-y-2">
                      <p className="text-xs text-slate-400">
                        Completion: Mentor {booking.mentor_confirmed_completed ? '✓' : 'pending'} · Learner {booking.learner_confirmed_completed ? '✓' : 'pending'}
                      </p>
                      {new Date(booking.ends_at).getTime() <= Date.now() && (
                        <button
                          type="button"
                          disabled={busyId === booking.id || (String(booking.mentor_id) === String(currentUserId) ? booking.mentor_confirmed_completed : booking.learner_confirmed_completed)}
                          onClick={() => confirmCompletion(booking)}
                          className="btn-primary py-2 text-xs"
                        >
                          {busyId === booking.id ? 'Confirming...' : 'Confirm Session Completion'}
                        </button>
                      )}
                    </div>
                  )}

                  {booking.status === 'COMPLETED' && !reviews.some(
                    (review) => review.booking === booking.id && String(review.reviewer) === String(currentUserId)
                  ) && (
                    <div className="mt-4 space-y-3 rounded-2xl border border-violet-400/20 bg-violet-500/5 p-4">
                      <p className="text-sm font-semibold text-white">Rate this session</p>
                      <div className="flex gap-1">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            type="button"
                            onClick={() => setReviewDrafts((prev) => ({
                              ...prev,
                              [booking.id]: {
                                rating: star,
                                comment: prev[booking.id]?.comment || '',
                              },
                            }))}
                            className={`text-2xl transition ${
                              star <= (reviewDrafts[booking.id]?.rating || 5)
                                ? 'text-amber-300'
                                : 'text-slate-600'
                            }`}
                            aria-label={`${star} star${star > 1 ? 's' : ''}`}
                          >
                            ★
                          </button>
                        ))}
                      </div>
                      <textarea
                        rows={3}
                        maxLength={1000}
                        value={reviewDrafts[booking.id]?.comment || ''}
                        onChange={(event) => setReviewDrafts((prev) => ({
                          ...prev,
                          [booking.id]: {
                            rating: prev[booking.id]?.rating || 5,
                            comment: event.target.value,
                          },
                        }))}
                        placeholder="Share your experience (optional)"
                        className="input-field resize-none text-xs"
                      />
                      <button
                        type="button"
                        disabled={busyId === booking.id}
                        onClick={() => submitReview(booking)}
                        className="btn-primary py-2 text-xs"
                      >
                        {busyId === booking.id ? 'Submitting...' : 'Submit Review'}
                      </button>
                    </div>
                  )}
                </div>
                {['PENDING', 'ACCEPTED'].includes(booking.status) && (
                  <button
                    disabled={busyId === booking.id}
                    onClick={() => handleAction(booking, 'cancel')}
                    className="inline-flex shrink-0 items-center justify-center gap-1 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-200"
                  >
                    <X className="h-3.5 w-3.5" /> Cancel Booking
                  </button>
                )}
              </article>
            ))}
          </div>
        )
      )}
    </div>
  )
}
