import { Heart, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { BrandLogo } from './BrandLogo'

export function Footer() {
  return (
    <footer className="border-t border-white/[0.08] bg-[#050814]">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-4">
          <div className="md:col-span-2">
            <BrandLogo />
            <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-400">
              Your Skills Are Someone Else&apos;s Opportunity. A free, community-driven peer-to-peer
              learning platform where anyone can teach, exchange knowledge, or volunteer to help
              learners grow without spending money.
            </p>
            <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-violet-400/20 bg-violet-500/10 px-3.5 py-1.5 text-xs font-medium text-violet-200">
              <ShieldCheck className="h-3.5 w-3.5 text-pink-400" />
              <span>Learn Without Money. Teach Without Limits.</span>
            </div>
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-slate-200">
              Platform
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-400">
              <li>
                <a href="/#how-it-works" className="transition hover:text-white">
                  How It Works
                </a>
              </li>
              <li>
                <a href="/#popular-skills" className="transition hover:text-white">
                  Popular Skills
                </a>
              </li>
              <li>
                <a href="/#exchange-examples" className="transition hover:text-white">
                  Skill Exchange &amp; Volunteering
                </a>
              </li>
              <li>
                <a href="/#faqs" className="transition hover:text-white">
                  FAQs
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-slate-200">
              Account
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-400">
              <li>
                <Link to="/register" className="transition hover:text-white">
                  Create Free Account
                </Link>
              </li>
              <li>
                <Link to="/login" className="transition hover:text-white">
                  Sign In
                </Link>
              </li>
              <li>
                <Link to="/forgot-password" className="transition hover:text-white">
                  Reset Password
                </Link>
              </li>
              <li>
                <Link to="/dashboard" className="transition hover:text-white">
                  Dashboard
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-white/[0.06] pt-8 text-xs text-slate-500 sm:flex-row">
          <p>&copy; {new Date().getFullYear()} SkillSwap. Free peer-to-peer knowledge sharing.</p>
          <p className="inline-flex items-center gap-1.5">
            Built with <Heart className="h-3.5 w-3.5 text-pink-400" /> for accessible learning
          </p>
        </div>
      </div>
    </footer>
  )
}
