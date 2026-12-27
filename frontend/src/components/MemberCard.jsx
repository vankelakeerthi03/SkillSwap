import { motion } from 'framer-motion'
import { BadgeCheck, Clock, Globe, UserCheck, UserPlus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { PROFICIENCY_META } from '../utils/skillIcons'

export function MemberCard({ member, onConnect, connectingId, index = 0 }) {
  const conn = member.connection_status
  const isConnecting = connectingId === member.user_id

  const connectAction = () => {
    if (conn?.status === 'ACCEPTED') {
      return <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-300"><UserCheck className="h-3.5 w-3.5" />Connected</span>
    }
    if (conn?.status === 'PENDING') {
      return <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-200"><Clock className="h-3.5 w-3.5" />{conn.direction === 'INCOMING' ? 'Respond' : 'Pending'}</span>
    }
    return (
      <button type="button" disabled={isConnecting} onClick={() => onConnect(member)} className="btn-primary px-3.5 py-2 text-xs disabled:opacity-50">
        <UserPlus className="h-3.5 w-3.5" />{isConnecting ? 'Sending...' : 'Connect'}
      </button>
    )
  }

  return (
    <motion.article
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: Math.min(index * 0.05, 0.3) }}
      whileHover={{ y: -4 }}
      className="glass-card flex h-full flex-col rounded-3xl p-5"
    >
      <div className="flex items-start gap-3.5">
        <Link to={`/mentors/${member.id}`} className="group h-14 w-14 shrink-0 overflow-hidden rounded-2xl border border-violet-400/30 bg-gradient-to-br from-violet-600/40 to-pink-500/40">
          {member.profile_picture_url ? (
            <img src={member.profile_picture_url} alt={member.full_name} className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
          ) : (
            <div className="flex h-full w-full items-center justify-center font-display text-lg font-bold text-white">{(member.full_name || 'M')[0].toUpperCase()}</div>
          )}
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <Link to={`/mentors/${member.id}`} className="truncate font-display text-base font-bold text-white transition hover:text-pink-300">{member.full_name}</Link>
            {member.is_email_verified && <BadgeCheck className="h-4 w-4 shrink-0 text-emerald-400" title="Verified account" />}
          </div>
          <p className="mt-0.5 line-clamp-2 text-xs text-slate-400">{member.headline || 'SkillSwap community member'}</p>
        </div>
      </div>

      <div className="mt-4">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-violet-300">Skills they want to learn</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {(member.learn_skills || []).slice(0, 4).map((skill) => {
            const meta = PROFICIENCY_META[skill.proficiency_level] || PROFICIENCY_META.BEGINNER
            return <span key={skill.id} className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold ${meta.color}`}>{skill.name}</span>
          })}
          {(member.learn_skills || []).length === 0 && <span className="text-xs text-slate-500">Learning interests not listed</span>}
          {(member.learn_skills || []).length > 4 && <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-slate-300">+{member.learn_skills.length - 4}</span>}
        </div>
      </div>

      <div className="mt-4 space-y-1.5 text-xs text-slate-400">
        {member.languages?.length > 0 && <p className="flex items-center gap-1.5 truncate"><Globe className="h-3.5 w-3.5 shrink-0 text-violet-300" /><span className="truncate">{member.languages.join(', ')}</span></p>}
        {member.availability?.length > 0 && <p className="flex items-center gap-1.5 truncate"><Clock className="h-3.5 w-3.5 shrink-0 text-pink-300" /><span className="truncate">{member.availability.slice(0, 2).join(' · ')}</span></p>}
      </div>

      <div className="mt-auto flex items-center justify-between gap-2 border-t border-white/[0.08] pt-4">
        <Link to={`/mentors/${member.id}`} className="text-xs font-semibold text-violet-300 transition hover:text-pink-300">View Profile</Link>
        {connectAction()}
      </div>
    </motion.article>
  )
}
