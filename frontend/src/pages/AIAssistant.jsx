import { Bot, BrainCircuit, ShieldCheck, Sparkles } from 'lucide-react'
import { AIChatPanel } from '../components/ai/AIChatPanel'

const features = [
  {
    icon: BrainCircuit,
    title: 'Personal learning guidance',
    description: 'Get help choosing skills and building your learning path.',
  },
  {
    icon: Sparkles,
    title: 'Mentor discovery',
    description: 'Explore mentors, teaching skills and available opportunities.',
  },
  {
    icon: ShieldCheck,
    title: 'Private by design',
    description: 'Your account-specific information is handled through authenticated access.',
  },
]

export function AIAssistant() {
  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <section className="relative overflow-hidden rounded-3xl border border-violet-400/20 bg-gradient-to-br from-violet-950/60 via-[#10132c] to-pink-950/30 p-6 sm:p-8">
        <div className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-violet-500/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-28 right-1/3 h-56 w-56 rounded-full bg-pink-500/10 blur-3xl" />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-pink-500 shadow-xl shadow-violet-900/40">
            <Bot className="h-7 w-7 text-white" />
          </div>
          <div>
            <p className="mb-1 text-xs font-bold uppercase tracking-[0.24em] text-pink-300">
              Your AI-powered companion
            </p>
            <h1 className="text-3xl font-black tracking-tight text-white sm:text-4xl">
              Meet <span className="text-gradient">SkillSwap AI</span>
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300">
              Discover skills, get learning guidance and explore your SkillSwap workspace.
              Ask questions naturally in Telugu or English.
            </p>
          </div>
        </div>
      </section>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        <section className="h-[min(680px,72vh)] min-h-[480px]">
          <AIChatPanel />
        </section>

        <aside className="space-y-3">
          <h2 className="px-1 text-sm font-bold text-white">How AI can help</h2>
          {features.map(({ icon: Icon, title, description }) => (
            <div key={title} className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4">
              <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300">
                <Icon size={18} />
              </div>
              <h3 className="text-sm font-semibold text-slate-100">{title}</h3>
              <p className="mt-1 text-xs leading-5 text-slate-400">{description}</p>
            </div>
          ))}
          <div className="rounded-2xl border border-pink-400/15 bg-pink-500/[0.05] p-4">
            <p className="text-xs font-semibold text-pink-200">A quick note</p>
            <p className="mt-1 text-xs leading-5 text-slate-400">
              Live availability and room participation are only reported when verified by the platform.
            </p>
          </div>
        </aside>
      </div>
    </div>
  )
}
