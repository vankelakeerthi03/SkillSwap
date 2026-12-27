import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { authApi, tokenStorage } from '../services/api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  const refreshUser = useCallback(async () => {
    const token = tokenStorage.getAccess()
    if (!token) {
      setUser(null)
      setLoading(false)
      return null
    }
    try {
      const { data } = await authApi.me()
      setUser(data)
      return data
    } catch {
      tokenStorage.clear()
      setUser(null)
      return null
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refreshUser()
  }, [refreshUser])

  const login = useCallback(async (credentials) => {
    const { data } = await authApi.login(credentials)
    tokenStorage.setTokens(data.tokens)
    setUser(data.user)
    return data
  }, [])

  const register = useCallback(async (formData) => {
    const { data } = await authApi.register(formData)
    tokenStorage.setTokens(data.tokens)
    setUser(data.user)
    return data
  }, [])

  const logout = useCallback(async () => {
    const refresh = tokenStorage.getRefresh()
    try {
      if (refresh) {
        await authApi.logout(refresh)
      }
    } catch {
      // Clear local session even if token was already expired/blacklisted
    } finally {
      tokenStorage.clear()
      setUser(null)
    }
  }, [])

  const value = {
    user,
    setUser,
    isAuthenticated: Boolean(user),
    loading,
    login,
    register,
    logout,
    refreshUser,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider')
  }
  return ctx
}
