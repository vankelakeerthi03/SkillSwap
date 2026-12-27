import { motion } from 'framer-motion'
import { ArrowLeft, Camera, Save, ShieldCheck, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { extractApiError, profilesApi } from '../services/api'
import { AVAILABILITY_OPTIONS, DURATION_OPTIONS, LEARNING_STYLES } from '../utils/skillIcons'

const GENDER_OPTIONS = [
  { value: 'PREFER_NOT_TO_SAY', label: 'Prefer not to say' },
  { value: 'FEMALE', label: 'Female' },
  { value: 'MALE', label: 'Male' },
  { value: 'NON_BINARY', label: 'Non-binary' },
]

const EXPERIENCE_LEVELS = [
  { value: 'BEGINNER', label: 'Beginner' },
  { value: 'INTERMEDIATE', label: 'Intermediate' },
  { value: 'ADVANCED', label: 'Advanced' },
  { value: 'EXPERT', label: 'Expert' },
]

const TIMEZONES = [
  'UTC',
  'Asia/Kolkata',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Singapore',
  'Australia/Sydney',
]

export function EditProfile() {
  const { refreshUser } = useAuth()
  const { showToast } = useToast()
  const navigate = useNavigate()

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [avatarFile, setAvatarFile] = useState(null)
  const [avatarPreview, setAvatarPreview] = useState(null)
  const [languageInput, setLanguageInput] = useState('')
  const [form, setForm] = useState({
    full_name: '',
    gender: 'PREFER_NOT_TO_SAY',
    headline: '',
    bio: '',
    location: '',
    timezone: 'UTC',
    languages: [],
    learning_goals: '',
    teaching_experience: '',
    preferred_learning_style: 'FLEXIBLE',
    preferred_session_duration: 60,
    availability: [],
    experience_level: 'BEGINNER',
    is_public: true,
    show_location: true,
    show_learning_interests: true,
    show_gender_for_matching: true,
  })

  useEffect(() => {
    profilesApi
      .getMe()
      .then(({ data }) => {
        setForm({
          full_name: data.full_name || '',
          gender: data.gender || 'PREFER_NOT_TO_SAY',
          headline: data.headline || '',
          bio: data.bio || '',
          location: data.location || '',
          timezone: data.timezone || 'UTC',
          languages: data.languages || [],
          learning_goals: data.learning_goals || '',
          teaching_experience: data.teaching_experience || '',
          preferred_learning_style: data.preferred_learning_style || 'FLEXIBLE',
          preferred_session_duration: data.preferred_session_duration || 60,
          availability: data.availability || [],
          experience_level: data.experience_level || 'BEGINNER',
          is_public: Boolean(data.is_public),
          show_location: Boolean(data.show_location),
          show_learning_interests: Boolean(data.show_learning_interests),
          show_gender_for_matching: Boolean(data.show_gender_for_matching),
        })
        setAvatarPreview(data.profile_picture_url || null)
      })
      .catch((err) => showToast(extractApiError(err, 'Could not load profile.'), 'error'))
      .finally(() => setLoading(false))
  }, [showToast])

  const handleField = (e) => {
    const { name, value, type, checked } = e.target
    setForm((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }))
  }

  const handleAvatar = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 5 * 1024 * 1024) {
      showToast('Profile picture must be smaller than 5 MB.', 'error')
      return
    }
    setAvatarFile(file)
    setAvatarPreview(URL.createObjectURL(file))
  }

  const addLanguage = () => {
    const clean = languageInput.trim()
    if (!clean) return
    if (form.languages.some((l) => l.toLowerCase() === clean.toLowerCase())) {
      setLanguageInput('')
      return
    }
    setForm((prev) => ({ ...prev, languages: [...prev.languages, clean] }))
    setLanguageInput('')
  }

  const toggleAvailability = (slot) => {
    setForm((prev) => {
      const exists = prev.availability.includes(slot)
      return {
        ...prev,
        availability: exists
          ? prev.availability.filter((item) => item !== slot)
          : [...prev.availability, slot],
      }
    })
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSaving(true)
    try {
      const payload = new FormData()
      Object.entries(form).forEach(([key, value]) => {
        if (key === 'languages' || key === 'availability') {
          payload.append(key, JSON.stringify(value))
        } else {
          payload.append(key, value)
        }
      })
      if (avatarFile) {
        payload.append('profile_picture', avatarFile)
      }
      await profilesApi.updateMe(payload, true)
      await refreshUser()
      showToast('Profile updated successfully!', 'success')
      navigate('/profile')
    } catch (err) {
      showToast(extractApiError(err, 'Could not save profile changes.'), 'error')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="skeleton h-16 w-64 rounded-2xl" />
        <div className="skeleton h-[520px] w-full rounded-3xl" />
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            to="/profile"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-300 transition hover:text-pink-300"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Profile
          </Link>
          <h1 className="mt-2 font-display text-3xl font-extrabold text-white">
            Edit Profile &amp; Privacy
          </h1>
        </div>
      </div>

      <motion.form
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        onSubmit={handleSubmit}
        className="space-y-6"
      >
        {/* Basic Info + Avatar */}
        <section className="glass-panel rounded-3xl p-6 sm:p-8">
          <h2 className="font-display text-lg font-bold text-white">Identity &amp; Overview</h2>

          <div className="mt-5 flex flex-wrap items-center gap-5 rounded-2xl border border-white/[0.08] bg-navy-900/60 p-4">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-violet-400/30 bg-gradient-to-br from-violet-600/35 to-pink-500/35">
              {avatarPreview ? (
                <img src={avatarPreview} alt="Avatar preview" className="h-full w-full object-cover" />
              ) : (
                <Camera className="h-7 w-7 text-violet-200" />
              )}
            </div>
            <div>
              <p className="text-sm font-semibold text-white">Profile Picture</p>
              <p className="text-xs text-slate-400">JPG, PNG, or WEBP up to 5 MB.</p>
              <label
                htmlFor="edit-avatar-input"
                className="btn-secondary mt-2.5 cursor-pointer py-1.5 text-xs"
              >
                Upload New Photo
              </label>
              <input
                id="edit-avatar-input"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleAvatar}
                className="sr-only"
              />
            </div>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="edit-full-name" className="mb-1.5 block text-xs font-semibold text-slate-300">
                Full Name
              </label>
              <input
                id="edit-full-name"
                name="full_name"
                value={form.full_name}
                onChange={handleField}
                required
                className="input-field"
              />
            </div>
            <div>
              <label htmlFor="edit-gender" className="mb-1.5 block text-xs font-semibold text-slate-300">
                Gender (voluntary)
              </label>
              <select
                id="edit-gender"
                name="gender"
                value={form.gender}
                onChange={handleField}
                className="input-field"
              >
                {GENDER_OPTIONS.map((g) => (
                  <option key={g.value} value={g.value} className="bg-navy-900">
                    {g.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-4">
            <label htmlFor="edit-headline" className="mb-1.5 block text-xs font-semibold text-slate-300">
              Professional Headline
            </label>
            <input
              id="edit-headline"
              name="headline"
              maxLength={160}
              value={form.headline}
              onChange={handleField}
              placeholder="e.g. Python Developer & SQL Mentor helping beginners"
              className="input-field"
            />
          </div>

          <div className="mt-4">
            <label htmlFor="edit-bio" className="mb-1.5 block text-xs font-semibold text-slate-300">
              About Me
            </label>
            <textarea
              id="edit-bio"
              name="bio"
              rows={4}
              maxLength={1500}
              value={form.bio}
              onChange={handleField}
              placeholder="Share what you've built, what excites you, and how you like to collaborate..."
              className="input-field resize-y"
            />
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="edit-location" className="mb-1.5 block text-xs font-semibold text-slate-300">
                Location (optional)
              </label>
              <input
                id="edit-location"
                name="location"
                value={form.location}
                onChange={handleField}
                placeholder="City, Country"
                className="input-field"
              />
            </div>
            <div>
              <label htmlFor="edit-timezone" className="mb-1.5 block text-xs font-semibold text-slate-300">
                Time Zone
              </label>
              <select
                id="edit-timezone"
                name="timezone"
                value={form.timezone}
                onChange={handleField}
                className="input-field"
              >
                {TIMEZONES.map((tz) => (
                  <option key={tz} value={tz} className="bg-navy-900">
                    {tz}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        {/* Languages, Goals & Availability */}
        <section className="glass-panel rounded-3xl p-6 sm:p-8">
          <h2 className="font-display text-lg font-bold text-white">Learning &amp; Teaching Preferences</h2>

          <div className="mt-5">
            <label htmlFor="edit-lang-input" className="mb-1.5 block text-xs font-semibold text-slate-300">
              Languages
            </label>
            <div className="flex gap-2">
              <input
                id="edit-lang-input"
                value={languageInput}
                onChange={(e) => setLanguageInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    addLanguage()
                  }
                }}
                placeholder="e.g. English, Telugu, Hindi"
                className="input-field"
              />
              <button type="button" onClick={addLanguage} className="btn-secondary shrink-0 px-4">
                Add
              </button>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {form.languages.map((lang) => (
                <span
                  key={lang}
                  className="inline-flex items-center gap-1.5 rounded-full border border-violet-400/30 bg-violet-500/15 px-3 py-1 text-xs font-medium text-violet-200"
                >
                  {lang}
                  <button
                    type="button"
                    aria-label={`Remove ${lang}`}
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        languages: prev.languages.filter((l) => l !== lang),
                      }))
                    }
                  >
                    <X className="h-3 w-3 hover:text-pink-300" />
                  </button>
                </span>
              ))}
            </div>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="edit-exp" className="mb-1.5 block text-xs font-semibold text-slate-300">
                Experience Level
              </label>
              <select
                id="edit-exp"
                name="experience_level"
                value={form.experience_level}
                onChange={handleField}
                className="input-field"
              >
                {EXPERIENCE_LEVELS.map((l) => (
                  <option key={l.value} value={l.value} className="bg-navy-900">
                    {l.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="edit-style" className="mb-1.5 block text-xs font-semibold text-slate-300">
                Learning Style
              </label>
              <select
                id="edit-style"
                name="preferred_learning_style"
                value={form.preferred_learning_style}
                onChange={handleField}
                className="input-field"
              >
                {LEARNING_STYLES.map((s) => (
                  <option key={s.value} value={s.value} className="bg-navy-900">
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="edit-duration" className="mb-1.5 block text-xs font-semibold text-slate-300">
                Session Duration
              </label>
              <select
                id="edit-duration"
                name="preferred_session_duration"
                value={form.preferred_session_duration}
                onChange={handleField}
                className="input-field"
              >
                {DURATION_OPTIONS.map((d) => (
                  <option key={d} value={d} className="bg-navy-900">
                    {d} minutes
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-5">
            <p className="mb-2 text-xs font-semibold text-slate-300">Availability</p>
            <div className="flex flex-wrap gap-2">
              {AVAILABILITY_OPTIONS.map((slot) => {
                const active = form.availability.includes(slot)
                return (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => toggleAvailability(slot)}
                    className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                      active
                        ? 'border-pink-400/60 bg-gradient-to-r from-violet-600/35 to-pink-500/30 text-white shadow-glow-pink'
                        : 'border-white/10 bg-navy-900/60 text-slate-400 hover:border-violet-400/35 hover:text-white'
                    }`}
                  >
                    {slot}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="mt-5">
            <label htmlFor="edit-goals" className="mb-1.5 block text-xs font-semibold text-slate-300">
              Learning Goals
            </label>
            <textarea
              id="edit-goals"
              name="learning_goals"
              rows={3}
              maxLength={1000}
              value={form.learning_goals}
              onChange={handleField}
              placeholder="What do you hope to learn over the next 3–6 months?"
              className="input-field resize-y"
            />
          </div>

          <div className="mt-4">
            <label htmlFor="edit-teaching-exp" className="mb-1.5 block text-xs font-semibold text-slate-300">
              Teaching Experience (optional)
            </label>
            <textarea
              id="edit-teaching-exp"
              name="teaching_experience"
              rows={3}
              maxLength={1000}
              value={form.teaching_experience}
              onChange={handleField}
              placeholder="Share workshops, mentoring, projects, or peer tutoring you've done..."
              className="input-field resize-y"
            />
          </div>
        </section>

        {/* Privacy Controls */}
        <section className="glass-panel rounded-3xl p-6 sm:p-8">
          <h2 className="flex items-center gap-2 font-display text-lg font-bold text-white">
            <ShieldCheck className="h-5 w-5 text-emerald-400" />
            Privacy Settings
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Your email address and date of birth are always private and never shown to other members.
          </p>

          <div className="mt-5 space-y-3">
            {[
              {
                name: 'is_public',
                title: 'Public Profile',
                desc: 'Allow other members to discover your profile and mentor cards.',
              },
              {
                name: 'show_location',
                title: 'Show Location Publicly',
                desc: 'Display your optional city/country on your public profile.',
              },
              {
                name: 'show_learning_interests',
                title: 'Show Learning Interests',
                desc: 'Let mentors see which skills you want to learn.',
              },
              {
                name: 'show_gender_for_matching',
                title: 'Include in Optional Gender-Preference Matching',
                desc: 'Only used when a learner explicitly filters by Female/Male mentor preference.',
              },
            ].map((toggle) => (
              <label
                key={toggle.name}
                className="flex cursor-pointer items-center justify-between gap-4 rounded-2xl border border-white/[0.08] bg-navy-900/50 p-4 transition hover:border-violet-400/30"
              >
                <div>
                  <p className="text-sm font-semibold text-white">{toggle.title}</p>
                  <p className="text-xs text-slate-400">{toggle.desc}</p>
                </div>
                <input
                  type="checkbox"
                  name={toggle.name}
                  checked={form[toggle.name]}
                  onChange={handleField}
                  className="h-5 w-5 shrink-0 accent-pink-500"
                />
              </label>
            ))}
          </div>
        </section>

        <div className="flex flex-wrap justify-end gap-3 pb-8">
          <Link to="/profile" className="btn-secondary">
            Cancel
          </Link>
          <button id="save-profile-btn" type="submit" disabled={saving} className="btn-primary px-7">
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </motion.form>
    </div>
  )
}
