import { Link } from 'react-router-dom'

export function BrandLogo({ className = '', showText = true }) {
  return (
    <Link
      to="/"
      id="nav-brand-logo"
      className={`group inline-flex items-center gap-2.5 select-none ${className}`}
    >
      <span className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 via-purple-600 to-pink-500 shadow-glow transition-transform duration-200 group-hover:scale-105">
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className="text-white"
        >
          <path
            d="M7 8H17M17 8L14 5M17 8L14 11"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M17 16H7M7 16L10 13M7 16L10 19"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.92"
          />
        </svg>
      </span>
      {showText && (
        <span className="font-display text-lg font-extrabold tracking-tight text-white">
          Skill<span className="text-pink-400">Swap</span>
        </span>
      )}
    </Link>
  )
}
