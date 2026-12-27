import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router-dom'

export function NotFoundPage() {
  return (
    <div className="mx-auto flex min-h-[70vh] max-w-lg flex-col items-center justify-center px-4 text-center">
      <p className="font-display text-7xl font-extrabold text-gradient">404</p>
      <h1 className="mt-4 font-display text-2xl font-bold text-white">Page not found</h1>
      <p className="mt-2 text-sm text-slate-400">
        The page you are looking for doesn&apos;t exist or hasn&apos;t been unlocked yet.
      </p>
      <Link to="/" className="btn-primary mt-7">
        <ArrowLeft className="h-4 w-4" />
        Return Home
      </Link>
    </div>
  )
}
