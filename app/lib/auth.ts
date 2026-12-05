'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'

const AUTH_KEY = 'larfiorela_auth'

export function useAuth() {
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [loading, setLoading] = useState(true)
  const router = useRouter()

  useEffect(() => {
    const auth = localStorage.getItem(AUTH_KEY) === 'true'
    setIsAuthenticated(auth)
    setLoading(false)

    if (!auth) {
      router.replace('/login')
    }
  }, [router])

  const logout = () => {
    localStorage.removeItem(AUTH_KEY)
    setIsAuthenticated(false)
    router.replace('/login')
  }

  return { isAuthenticated, loading, logout }
}
