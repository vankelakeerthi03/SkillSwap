import { AnimatePresence, motion } from 'framer-motion'
import { Edit2, Plus, Search, Sparkles, Trash2, X } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useToast } from '../context/ToastContext'
import { extractApiError, skillsApi } from '../services/api'
import { getCategoryIcon, PROFICIENCY_META } from '../utils/skillIcons'

const EMPTY_FORM = {
  category: '',
  name: '',
  skill_type: 'TEACH',
  proficiency_level: 'INTERMEDIATE',
  experience_duration: '',
  description: '',
  learning_goal: '',
}

export function MySkills() {
  const { showToast } = useToast()
  const [categories, setCategories] = useState([])
  const [skills, setSkills] = useState([])
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState('ALL')
  const [search, setSearch] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  const loadData = useCallback(async () => {
    try {
      const [catRes, skillRes] = await Promise.all([
        skillsApi.getCategories(),
        skillsApi.getMySkills(),
      ])
      setCategories(catRes.data)
      setSkills(skillRes.data)
    } catch (err) {
      showToast(extractApiError(err, 'Failed to load your skills.'), 'error')
    } finally {
      setLoading(false)
    }
  }, [showToast])

  useEffect(() => {
    loadData()
  }, [loadData])

  const openAdd = (skillType = 'TEACH') => {
    setEditing(null)
    setFormError('')
    setForm({
      ...EMPTY_FORM,
      skill_type: skillType,
      category: categories[0]?.id || '',
    })
    setModalOpen(true)
  }

  const openEdit = (skill) => {
    setEditing(skill)
    setFormError('')
    setForm({
      category: skill.category,
      name: skill.name,
      skill_type: skill.skill_type,
      proficiency_level: skill.proficiency_level,
      experience_duration: skill.experience_duration || '',
      description: skill.description || '',
      learning_goal: skill.learning_goal || '',
    })
    setModalOpen(true)
  }

  const handleSave = async (e) => {
    e.preventDefault()
    setFormError('')
    if (!form.category || !form.name.trim()) {
      setFormError('Please select a category and enter a skill name.')
      return
    }
    setSaving(true)
    try {
      if (editing) {
        await skillsApi.updateSkill(editing.id, form)
        showToast('Skill updated!', 'success')
      } else {
        await skillsApi.createSkill(form)
        showToast('Skill added to your profile!', 'success')
      }
      setModalOpen(false)
      await loadData()
    } catch (err) {
      setFormError(extractApiError(err, 'Could not save skill.'))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (skill) => {
    try {
      await skillsApi.deleteSkill(skill.id)
      setSkills((prev) => prev.filter((item) => item.id !== skill.id))
      showToast(`Removed ${skill.name}.`, 'info')
    } catch (err) {
      showToast(extractApiError(err, 'Could not delete skill.'), 'error')
    }
  }

  const filtered = skills.filter((s) => {
    if (activeTab !== 'ALL' && s.skill_type !== activeTab) return false
    if (search.trim()) {
      const q = search.trim().toLowerCase()
      return (
        s.name.toLowerCase().includes(q) ||
        s.category_name.toLowerCase().includes(q)
      )
    }
    return true
  })

  const teachCount = skills.filter((s) => s.skill_type === 'TEACH').length
  const learnCount = skills.filter((s) => s.skill_type === 'LEARN').length

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-pink-400">
            Skill Portfolio
          </p>
          <h1 className="mt-1 font-display text-3xl font-extrabold text-white">My Skills</h1>
          <p className="mt-1 text-sm text-slate-400">
            {teachCount} teaching · {learnCount} learning. Your skills power mentor discovery and matching.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            id="add-teach-skill-btn"
            type="button"
            onClick={() => openAdd('TEACH')}
            className="btn-primary py-2.5 text-xs sm:text-sm"
          >
            <Plus className="h-4 w-4" />
            Add Teaching Skill
          </button>
          <button
            id="add-learn-skill-btn"
            type="button"
            onClick={() => openAdd('LEARN')}
            className="btn-secondary py-2.5 text-xs sm:text-sm"
          >
            <Plus className="h-4 w-4" />
            Add Learning Skill
          </button>
        </div>
      </div>

      {/* Tabs & Search */}
      <div className="glass-panel flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-1.5">
          {[
            { id: 'ALL', label: `All (${skills.length})` },
            { id: 'TEACH', label: `Teaching (${teachCount})` },
            { id: 'LEARN', label: `Learning (${learnCount})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                activeTab === tab.id
                  ? 'bg-gradient-to-r from-violet-600/40 to-pink-500/30 text-white border border-violet-400/40'
                  : 'text-slate-400 hover:bg-white/[0.05] hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search your skills..."
            className="input-field py-2.5 pl-9 text-xs"
          />
        </div>
      </div>

      {/* Skills Grid */}
      {loading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="skeleton h-44 rounded-3xl" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-panel rounded-3xl p-12 text-center"
        >
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-500/20 text-violet-300">
            <Sparkles className="h-7 w-7" />
          </span>
          <h2 className="mt-4 font-display text-xl font-bold text-white">No skills found here yet</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
            Add a skill you can teach to help others, or list a skill you want to learn so mentors can find you.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button type="button" onClick={() => openAdd('TEACH')} className="btn-primary py-2.5 text-xs">
              Add Teaching Skill
            </button>
            <button type="button" onClick={() => openAdd('LEARN')} className="btn-secondary py-2.5 text-xs">
              Add Learning Skill
            </button>
          </div>
        </motion.div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <AnimatePresence>
            {filtered.map((skill) => {
              const Icon = getCategoryIcon(skill.category_icon)
              const meta = PROFICIENCY_META[skill.proficiency_level] || PROFICIENCY_META.BEGINNER
              const isTeach = skill.skill_type === 'TEACH'
              return (
                <motion.article
                  key={skill.id}
                  layout
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.94 }}
                  whileHover={{ y: -3 }}
                  className="glass-card flex flex-col rounded-3xl p-5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <span
                        className={`flex h-10 w-10 items-center justify-center rounded-2xl ${
                          isTeach ? 'bg-violet-500/20 text-violet-300' : 'bg-pink-500/20 text-pink-300'
                        }`}
                      >
                        <Icon className="h-5 w-5" />
                      </span>
                      <div>
                        <p className="font-display text-base font-bold text-white">{skill.name}</p>
                        <p className="text-[11px] text-slate-400">{skill.category_name}</p>
                      </div>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        isTeach
                          ? 'bg-violet-500/15 text-violet-200 border border-violet-400/30'
                          : 'bg-pink-500/15 text-pink-200 border border-pink-400/30'
                      }`}
                    >
                      {isTeach ? 'Teach' : 'Learn'}
                    </span>
                  </div>

                  <div className="mt-4 flex items-center justify-between text-xs">
                    <span className={`rounded-full border px-2.5 py-0.5 font-semibold ${meta.color}`}>
                      {meta.label}
                    </span>
                    {skill.experience_duration && (
                      <span className="text-slate-400">{skill.experience_duration}</span>
                    )}
                  </div>

                  <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-violet-500 to-pink-500"
                      style={{ width: `${meta.percent}%` }}
                    />
                  </div>

                  {(skill.description || skill.learning_goal) && (
                    <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-slate-400">
                      {skill.description || skill.learning_goal}
                    </p>
                  )}

                  <div className="mt-auto flex items-center justify-end gap-2 border-t border-white/[0.08] pt-3.5">
                    <button
                      type="button"
                      onClick={() => openEdit(skill)}
                      className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-white/[0.07] hover:text-white"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(skill)}
                      className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-medium text-rose-300 transition hover:bg-rose-500/15"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove
                    </button>
                  </div>
                </motion.article>
              )
            })}
          </AnimatePresence>
        </div>
      )}

      {/* Add/Edit Modal */}
      <AnimatePresence>
        {modalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setModalOpen(false)}
              className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              className="glass-panel relative z-10 w-full max-w-lg rounded-3xl p-6 sm:p-7"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-xl font-bold text-white">
                  {editing ? 'Edit Skill' : form.skill_type === 'TEACH' ? 'Add Teaching Skill' : 'Add Learning Skill'}
                </h2>
                <button
                  type="button"
                  aria-label="Close modal"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {formError && (
                <div className="mt-4 rounded-xl border border-rose-400/35 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
                  {formError}
                </div>
              )}

              <form onSubmit={handleSave} className="mt-5 space-y-4">
                <div className="grid grid-cols-2 gap-2 rounded-2xl border border-white/10 bg-navy-900/60 p-1">
                  {['TEACH', 'LEARN'].map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setForm((prev) => ({ ...prev, skill_type: type }))}
                      className={`rounded-xl py-2 text-xs font-semibold transition ${
                        form.skill_type === type
                          ? 'bg-gradient-to-r from-violet-600 to-pink-500 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {type === 'TEACH' ? 'I Can Teach' : 'I Want to Learn'}
                    </button>
                  ))}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="skill-category" className="mb-1.5 block text-xs font-semibold text-slate-300">
                      Category
                    </label>
                    <select
                      id="skill-category"
                      required
                      value={form.category}
                      onChange={(e) => setForm((prev) => ({ ...prev, category: e.target.value }))}
                      className="input-field"
                    >
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.id} className="bg-navy-900">
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="skill-proficiency" className="mb-1.5 block text-xs font-semibold text-slate-300">
                      Proficiency
                    </label>
                    <select
                      id="skill-proficiency"
                      value={form.proficiency_level}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, proficiency_level: e.target.value }))
                      }
                      className="input-field"
                    >
                      <option value="BEGINNER" className="bg-navy-900">Beginner</option>
                      <option value="INTERMEDIATE" className="bg-navy-900">Intermediate</option>
                      <option value="ADVANCED" className="bg-navy-900">Advanced</option>
                      <option value="EXPERT" className="bg-navy-900">Expert</option>
                    </select>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="skill-name" className="mb-1.5 block text-xs font-semibold text-slate-300">
                      Skill Name
                    </label>
                    <input
                      id="skill-name"
                      required
                      value={form.name}
                      onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                      placeholder="e.g. Python, SQL, React"
                      className="input-field"
                    />
                  </div>
                  <div>
                    <label htmlFor="skill-exp" className="mb-1.5 block text-xs font-semibold text-slate-300">
                      Experience (optional)
                    </label>
                    <input
                      id="skill-exp"
                      value={form.experience_duration}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, experience_duration: e.target.value }))
                      }
                      placeholder="e.g. 2 years"
                      className="input-field"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="skill-desc" className="mb-1.5 block text-xs font-semibold text-slate-300">
                    {form.skill_type === 'TEACH' ? 'What you can help with' : 'Context / Current level'}
                  </label>
                  <textarea
                    id="skill-desc"
                    rows={3}
                    value={form.description}
                    onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
                    placeholder="Briefly describe topics, projects, or teaching focus..."
                    className="input-field resize-y"
                  />
                </div>

                {form.skill_type === 'LEARN' && (
                  <div>
                    <label htmlFor="skill-goal" className="mb-1.5 block text-xs font-semibold text-slate-300">
                      Learning Goal
                    </label>
                    <input
                      id="skill-goal"
                      value={form.learning_goal}
                      onChange={(e) => setForm((prev) => ({ ...prev, learning_goal: e.target.value }))}
                      placeholder="e.g. Build REST APIs and pass SQL interviews"
                      className="input-field"
                    />
                  </div>
                )}

                <div className="flex justify-end gap-2.5 pt-2">
                  <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
                    Cancel
                  </button>
                  <button id="save-skill-btn" type="submit" disabled={saving} className="btn-primary">
                    {saving ? 'Saving...' : editing ? 'Update Skill' : 'Add Skill'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  )
}
