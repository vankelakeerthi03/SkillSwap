import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowRight,
  BellRing,
  BookOpen,
  CalendarClock,
  ChevronDown,
  Code2,
  Cpu,
  Database,
  Globe,
  HeartHandshake,
  Languages,
  Lock,
  MessageSquare,
  Palette,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Users,
  Video,
  Zap,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import communityNodesImg from '../assets/community-nodes.jpg'
import heroIllustration from '../assets/hero-skill-exchange.jpg'
import liveLearningImg from '../assets/live-learning-scene.jpg'
import { AnimatedCounter } from '../components/AnimatedCounter'
import { publicApi } from '../services/api'

const POPULAR_SKILLS = [
  { name: 'Python', group: 'Backend & AI', icon: Code2 },
  { name: 'Java', group: 'Engineering', icon: Code2 },
  { name: 'JavaScript', group: 'Web Dev', icon: Code2 },
  { name: 'React', group: 'Frontend', icon: Code2 },
  { name: 'Django', group: 'Backend', icon: Code2 },
  { name: 'HTML', group: 'Web Basics', icon: Globe },
  { name: 'CSS', group: 'Web Styling', icon: Palette },
  { name: 'SQL', group: 'Databases', icon: Database },
  { name: 'PostgreSQL', group: 'Databases', icon: Database },
  { name: 'Data Science', group: 'Analytics', icon: Cpu },
  { name: 'Artificial Intelligence', group: 'AI / ML', icon: Sparkles },
  { name: 'Machine Learning', group: 'AI / ML', icon: Cpu },
  { name: 'Communication', group: 'Soft Skills', icon: MessageSquare },
  { name: 'English', group: 'Languages', icon: Languages },
  { name: 'Telugu', group: 'Languages', icon: Languages },
  { name: 'UI/UX Design', group: 'Design', icon: Palette },
  { name: 'Graphic Design', group: 'Design', icon: Palette },
  { name: 'Interview Preparation', group: 'Career', icon: BookOpen },
  { name: 'Other Skills', group: 'Community', icon: HeartHandshake },
]

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'List what you teach & want',
    description:
      'Add the skills you can share and the ones you want to learn — or join purely as a learner for free volunteer mentorship.',
    icon: BookOpen,
  },
  {
    step: '02',
    title: 'Broadcast your request',
    description:
      'Post a learning goal once. SkillSwap alerts every eligible mentor matching skill, language, availability, and optional gender preference.',
    icon: BellRing,
  },
  {
    step: '03',
    title: 'First mentor to accept wins',
    description:
      'Atomic database transactions guarantee zero duplicate bookings. The moment one mentor accepts, the request closes for everyone else.',
    icon: Zap,
  },
  {
    step: '04',
    title: 'Book, chat & learn live',
    description:
      'Pick an available slot, message inside SkillSwap, and jump straight into real WebRTC voice, video, and screen-sharing rooms.',
    icon: Video,
  },
]

const FAQS = [
  {
    q: 'Is SkillSwap completely free?',
    a: 'Yes. SkillSwap has no course fees and no paid subscriptions. Members either exchange skills directly or join free volunteer sessions. Learning credits cannot be purchased.',
  },
  {
    q: 'Do I have to teach a skill to start learning?',
    a: 'No. While Skill Exchange lets members swap knowledge both ways, Free Volunteer Teaching lets beginners with zero teaching skills or zero credits learn from generous mentors.',
  },
  {
    q: 'How does the First-Accept-Wins request system work?',
    a: 'When you post a request, all eligible mentors receive an instant notification. On the backend, PostgreSQL transactional row locking ensures only the very first mentor who clicks Accept secures the booking, and all others are notified that it has closed.',
  },
  {
    q: 'Can I choose a preferred mentor gender?',
    a: 'Yes. Gender preference is completely optional. Learners can request Any mentor, a Female mentor, or a Male mentor, and broadcasts only notify matching eligible mentors.',
  },
  {
    q: 'Do I need WhatsApp, Zoom, or external apps?',
    a: 'No. Messaging, file sharing, voice calls, video calls, and screen sharing happen directly inside SkillSwap using Django Channels WebSockets and WebRTC.',
  },
]

const fadeUp = {
  hidden: { opacity: 0, y: 22 },
  visible: (delay = 0) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.55, delay, ease: [0.22, 1, 0.36, 1] },
  }),
}

export function LandingPage() {
  const [stats, setStats] = useState(null)
  const [statsError, setStatsError] = useState(false)
  const [openFaq, setOpenFaq] = useState(0)
  const [selectedSkill, setSelectedSkill] = useState(null)

  useEffect(() => {
    let active = true
    publicApi
      .getStats()
      .then((res) => {
        if (active) setStats(res.data)
      })
      .catch(() => {
        if (active) setStatsError(true)
      })
    return () => {
      active = false
    }
  }, [])

  return (
    <div className="relative overflow-x-clip">
      {/* HERO SECTION */}
      <section className="relative mx-auto max-w-7xl px-4 pb-16 pt-12 sm:px-6 md:pt-16 lg:px-8 lg:pb-24">
        <div className="grid items-center gap-12 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <motion.p
              initial="hidden"
              animate="visible"
              custom={0}
              variants={fadeUp}
              className="text-sm font-semibold uppercase tracking-[0.18em] text-pink-400"
            >
              Learn Without Money. Teach Without Limits.
            </motion.p>

            <motion.h1
              initial="hidden"
              animate="visible"
              custom={0.08}
              variants={fadeUp}
              className="mt-4 font-display text-4xl font-extrabold leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-[3.5rem]"
            >
              Your Skills Are Someone Else&apos;s Opportunity.
            </motion.h1>

            <motion.p
              initial="hidden"
              animate="visible"
              custom={0.16}
              variants={fadeUp}
              className="mt-6 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg"
            >
              Share what you know, learn what you don&apos;t, and grow together without spending
              money.
            </motion.p>

            <motion.div
              initial="hidden"
              animate="visible"
              custom={0.24}
              variants={fadeUp}
              className="mt-8 flex flex-wrap items-center gap-4"
            >
              <Link to="/register?intent=learn" id="hero-start-learning" className="btn-primary px-6 py-3.5 text-sm sm:text-base">
                <span>Start Learning</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/register?intent=mentor" id="hero-become-mentor" className="btn-secondary px-6 py-3.5 text-sm sm:text-base">
                <span>Become a Mentor</span>
              </Link>
            </motion.div>

            {/* Quick pillars */}
            <motion.div
              initial="hidden"
              animate="visible"
              custom={0.32}
              variants={fadeUp}
              className="mt-10 grid max-w-lg grid-cols-3 gap-4 border-t border-white/[0.08] pt-6 text-xs text-slate-400 sm:text-sm"
            >
              <div>
                <p className="font-display font-bold text-white">100% Free</p>
                <p className="mt-0.5">No course fees</p>
              </div>
              <div>
                <p className="font-display font-bold text-white">Real-Time</p>
                <p className="mt-0.5">Chat &amp; WebRTC</p>
              </div>
              <div>
                <p className="font-display font-bold text-white">Verified</p>
                <p className="mt-0.5">Atomic matching</p>
              </div>
            </motion.div>
          </div>

          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            className="relative lg:col-span-6"
          >
            <div className="relative overflow-hidden rounded-3xl border border-violet-400/20 bg-navy-900/70 p-2 shadow-glass">
              <div className="overflow-hidden rounded-2xl">
                <img
                  src={heroIllustration}
                  alt="Abstract visualization of peer-to-peer skill exchange cards and luminous connections"
                  className="aspect-[16/10] w-full object-cover"
                />
              </div>
            </div>

            {/* Subtle floating context card */}
            <motion.div
              animate={{ y: [0, -8, 0] }}
              transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
              className="glass-panel mt-4 flex items-center gap-3.5 rounded-2xl px-4 py-3 sm:absolute sm:-bottom-5 sm:-left-6 sm:mt-0 sm:max-w-[260px]"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-pink-500 text-white">
                <Zap className="h-5 w-5" />
              </span>
              <div>
                <p className="text-xs font-semibold text-white">First-Accept-Wins Broadcast</p>
                <p className="text-[11px] text-slate-400">PostgreSQL atomic locking</p>
              </div>
            </motion.div>
          </motion.div>
        </div>

        {/* LIVE DATABASE STATISTICS BAR */}
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.3 }}
          variants={fadeUp}
          className="glass-panel mt-16 rounded-3xl px-6 py-7 sm:px-10"
        >
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-sm font-semibold uppercase tracking-[0.14em] text-violet-200">
              Live Platform Pulse
            </h2>
            <span className="text-xs text-slate-400">
              {statsError ? 'Stats temporarily unavailable' : 'Real-time counts directly from PostgreSQL'}
            </span>
          </div>

          {!stats && !statsError ? (
            <div className="grid grid-cols-2 gap-6 md:grid-cols-4">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="space-y-2">
                  <div className="skeleton h-8 w-20 rounded-lg" />
                  <div className="skeleton h-4 w-28 rounded-lg" />
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-6 md:grid-cols-4">
              <div>
                <p className="font-display text-3xl font-extrabold text-white">
                  <AnimatedCounter value={stats?.total_members ?? 0} />
                </p>
                <p className="mt-1 text-xs text-slate-400 sm:text-sm">Registered Members</p>
              </div>
              <div>
                <p className="font-display text-3xl font-extrabold text-pink-300">
                  <AnimatedCounter value={stats?.verified_members ?? 0} />
                </p>
                <p className="mt-1 text-xs text-slate-400 sm:text-sm">Verified Accounts</p>
              </div>
              <div>
                <p className="font-display text-3xl font-extrabold text-violet-300">
                  <AnimatedCounter value={stats?.skill_categories ?? 0} />
                </p>
                <p className="mt-1 text-xs text-slate-400 sm:text-sm">Skill Categories</p>
              </div>
              <div>
                <p className="font-display text-3xl font-extrabold text-white">
                  <AnimatedCounter value={stats?.completed_sessions ?? 0} />
                </p>
                <p className="mt-1 text-xs text-slate-400 sm:text-sm">Completed Sessions</p>
              </div>
            </div>
          )}
        </motion.div>
      </section>

      {/* HOW SKILLSWAP WORKS */}
      <section id="how-it-works" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.25 }}
          variants={fadeUp}
          className="mx-auto max-w-2xl text-center"
        >
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-pink-400">
            How It Works
          </p>
          <h2 className="mt-3 font-display text-3xl font-bold text-white sm:text-4xl">
            From learning goal to live session in four steps
          </h2>
          <p className="mt-4 text-slate-400">
            Built for speed, fairness, and real human mentorship — without chasing DMs across external apps.
          </p>
        </motion.div>

        <div className="mt-14 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          {HOW_IT_WORKS.map((item, idx) => {
            const Icon = item.icon
            return (
              <motion.article
                key={item.step}
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true, amount: 0.2 }}
                custom={idx * 0.08}
                variants={fadeUp}
                className="glass-card flex flex-col rounded-3xl p-6"
              >
                <div className="flex items-center justify-between">
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-violet-500/15 text-violet-300">
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="font-display text-2xl font-extrabold text-white/20">
                    {item.step}
                  </span>
                </div>
                <h3 className="mt-6 font-display text-lg font-bold text-white">{item.title}</h3>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-400">{item.description}</p>
              </motion.article>
            )
          })}
        </div>
      </section>

      {/* POPULAR SKILLS */}
      <section id="popular-skills" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-end">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-300">
              Skill Directory Preview
            </p>
            <h2 className="mt-3 font-display text-3xl font-bold text-white sm:text-4xl">
              Popular skills waiting to be shared
            </h2>
            <p className="mt-3 text-slate-400">
              Click any category to preview it. Full searchable skill management launches next in Phase 2.
            </p>
          </div>
          <Link to="/register" className="btn-secondary shrink-0">
            <span>Add Your Skills</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="mt-10 grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {POPULAR_SKILLS.map((skill) => {
            const Icon = skill.icon
            const isSelected = selectedSkill === skill.name
            return (
              <button
                key={skill.name}
                type="button"
                onClick={() => setSelectedSkill(isSelected ? null : skill.name)}
                className={`group flex items-center gap-3 rounded-2xl border p-3.5 text-left transition-all duration-200 ${
                  isSelected
                    ? 'border-pink-400/60 bg-gradient-to-br from-violet-600/25 to-pink-500/20 shadow-glow-pink'
                    : 'border-white/[0.08] bg-navy-900/60 hover:border-violet-400/40 hover:bg-navy-800/80'
                }`}
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] text-violet-300 transition group-hover:text-pink-300">
                  <Icon className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-white">{skill.name}</p>
                  <p className="truncate text-[11px] text-slate-400">{skill.group}</p>
                </div>
              </button>
            )
          })}
        </div>

        <AnimatePresence>
          {selectedSkill && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-violet-400/25 bg-violet-500/10 px-5 py-4"
            >
              <p className="text-sm text-slate-200">
                Interested in <strong className="text-white">{selectedSkill}</strong>? Create your
                free account now so you can list it as a teaching or learning skill as soon as Phase 2 unlocks.
              </p>
              <Link to="/register" className="btn-primary py-2 text-xs">
                Join Free
              </Link>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {/* TWO LEARNING METHODS & ILLUSTRATIVE EXCHANGE EXAMPLES */}
      <section id="exchange-examples" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="grid items-center gap-12 lg:grid-cols-12">
          <motion.div
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.2 }}
            variants={fadeUp}
            className="lg:col-span-6"
          >
            <div className="overflow-hidden rounded-3xl border border-white/[0.1] bg-navy-900/70 p-2 shadow-glass">
              <img
                src={liveLearningImg}
                alt="Two peers teaching each other code and design inside a cozy live video call"
                className="aspect-[4/3] w-full rounded-2xl object-cover"
              />
            </div>
          </motion.div>

          <div className="space-y-6 lg:col-span-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-pink-400">
                Two Ways To Grow
              </p>
              <h2 className="mt-3 font-display text-3xl font-bold text-white sm:text-4xl">
                Skill Exchange or Free Volunteer Teaching
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-400 sm:text-base">
                Every learner deserves a seat at the table — whether you already have expertise to trade or you&apos;re starting from scratch.
              </p>
            </div>

            <div className="glass-card rounded-2xl p-5">
              <div className="flex items-start gap-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-500/20 text-violet-300">
                  <RefreshCw className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="font-display text-lg font-bold text-white">
                    Method A: Skill Exchange
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-400">
                    Illustrative example: Learner A teaches <strong className="text-slate-200">Python</strong> and
                    needs <strong className="text-slate-200">SQL</strong>. Mentor B teaches{' '}
                    <strong className="text-slate-200">SQL</strong> and wants{' '}
                    <strong className="text-slate-200">Python</strong>. Both earn fair credits on completed sessions.
                  </p>
                </div>
              </div>
            </div>

            <div className="glass-card rounded-2xl p-5">
              <div className="flex items-start gap-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-pink-500/20 text-pink-300">
                  <HeartHandshake className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="font-display text-lg font-bold text-white">
                    Method B: Free Volunteer Teaching
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-400">
                    Illustrative example: A student with no teaching skill yet wants to learn Python.
                    Volunteer mentors teach for free — zero credits required, zero barriers.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* FEATURED MENTORS (Honest live state) */}
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.25 }}
          variants={fadeUp}
          className="glass-panel mt-16 flex flex-col items-start justify-between gap-6 rounded-3xl p-8 md:flex-row md:items-center"
        >
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-violet-300">
              <Users className="h-4 w-4 text-pink-400" />
              <span>Featured Mentors</span>
            </div>
            <h3 className="mt-2 font-display text-2xl font-bold text-white">
              Be among the first verified mentors on SkillSwap
            </h3>
            <p className="mt-2 text-sm text-slate-400">
              We never display fabricated mentor profiles. As real community members register and
              publish their skills in Phase 2, verified mentors appear here automatically from PostgreSQL.
            </p>
          </div>
          <Link to="/register?intent=mentor" className="btn-primary shrink-0">
            Become a Founding Mentor
          </Link>
        </motion.div>
      </section>

      {/* COMMUNITY BENEFITS & SAFETY */}
      <section id="community" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="grid items-center gap-12 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-300">
              Community &amp; Safety
            </p>
            <h2 className="font-display text-3xl font-bold text-white sm:text-4xl">
              Built for trust, privacy, and focused learning
            </h2>
            <p className="text-slate-400">
              SkillSwap treats every peer interaction with production-grade security and respect.
            </p>

            <div className="grid gap-4 pt-2 sm:grid-cols-2">
              {[
                {
                  icon: Lock,
                  title: 'Private by Default',
                  desc: 'Emails and personal details are never exposed to other members publicly.',
                },
                {
                  icon: ShieldCheck,
                  title: 'Authorized Real-Time Rooms',
                  desc: 'Only matched participants can join private chats or WebRTC call signaling.',
                },
                {
                  icon: CalendarClock,
                  title: 'Zero Double Booking',
                  desc: 'Time-zone aware slots backed by strict PostgreSQL constraints.',
                },
                {
                  icon: HeartHandshake,
                  title: 'Optional Gender Preference',
                  desc: 'Choose Any, Female, or Male mentor preferences when broadcasting requests.',
                },
              ].map((benefit) => {
                const Icon = benefit.icon
                return (
                  <div key={benefit.title} className="glass-card rounded-2xl p-5">
                    <Icon className="h-5 w-5 text-pink-400" />
                    <h3 className="mt-3 font-display text-base font-bold text-white">
                      {benefit.title}
                    </h3>
                    <p className="mt-1.5 text-sm text-slate-400">{benefit.desc}</p>
                  </div>
                )
              })}
            </div>
          </div>

          <motion.div
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.25 }}
            variants={fadeUp}
            className="lg:col-span-5"
          >
            <div className="overflow-hidden rounded-3xl border border-violet-400/20 bg-navy-900/70 p-2 shadow-glass">
              <img
                src={communityNodesImg}
                alt="Glowing interconnected nodes representing global free knowledge sharing"
                className="aspect-square w-full rounded-2xl object-cover"
              />
            </div>
          </motion.div>
        </div>
      </section>

      {/* FAQS */}
      <section id="faqs" className="mx-auto max-w-4xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-pink-400">FAQs</p>
          <h2 className="mt-3 font-display text-3xl font-bold text-white sm:text-4xl">
            Common questions
          </h2>
        </div>

        <div className="mt-10 space-y-3">
          {FAQS.map((item, idx) => {
            const isOpen = openFaq === idx
            return (
              <div key={item.q} className="glass-card overflow-hidden rounded-2xl">
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left"
                >
                  <span className="font-display text-base font-semibold text-white">{item.q}</span>
                  <ChevronDown
                    className={`h-5 w-5 shrink-0 text-violet-300 transition-transform duration-200 ${
                      isOpen ? 'rotate-180 text-pink-400' : ''
                    }`}
                  />
                </button>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.22 }}
                      className="overflow-hidden"
                    >
                      <p className="px-6 pb-5 text-sm leading-relaxed text-slate-400">{item.a}</p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )
          })}
        </div>
      </section>

      {/* FINAL CTA */}
      <section className="mx-auto max-w-7xl px-4 pb-24 pt-6 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-3xl border border-violet-400/25 bg-gradient-to-br from-violet-950/90 via-[#17113b] to-pink-950/80 px-6 py-14 text-center shadow-glass sm:px-12">
          <h2 className="mx-auto max-w-2xl font-display text-3xl font-extrabold text-white sm:text-4xl">
            Ready to share your knowledge or learn something new for free?
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-sm text-slate-300 sm:text-base">
            Join SkillSwap today. Your account, verification email, and profile start live on our
            PostgreSQL-backed platform.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <Link to="/register" className="btn-primary px-7 py-3.5 text-sm sm:text-base">
              <span>Create Free Account</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link to="/login" className="btn-secondary px-7 py-3.5 text-sm sm:text-base">
              Sign In
            </Link>
          </div>
        </div>
      </section>
    </div>
  )
}
