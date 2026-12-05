import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'

export function useAuth() {
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [loading, setLoading] = useState(true)
  const router = useRouter()

  useEffect(() => {
    checkAuth()
  }, [])

  const checkAuth = () => {
    const auth = localStorage.getItem('larfiorela_auth')
    setIsAuthenticated(auth === 'true')
    setLoading(false)

    if (!auth) {
      router.push('/login')
    }
  }

  const logout = () => {
    localStorage.removeItem('larfiorela_auth')
    setIsAuthenticated(false)
    router.push('/login')
  }

  return { isAuthenticated, loading, logout }
}

export function requireAuth() {
  const auth = localStorage.getItem('larfiorela_auth')
  if (auth !== 'true') {
    window.location.href = '/login'
  }
}