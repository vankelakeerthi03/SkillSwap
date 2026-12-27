import { useAuth } from '../context/AuthContext'
import { AppLayout } from './AppLayout'
import { MainLayout } from './MainLayout'

export function DiscoveryLayout() {
  const { isAuthenticated, loading } = useAuth()
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#070a18]">
        <div className="skeleton h-12 w-48 rounded-2xl" />
      </div>
    )
  }
  return isAuthenticated ? <AppLayout /> : <MainLayout />
}
