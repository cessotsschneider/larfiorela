'use client'

import { useEffect, useState } from 'react'
import { useRouter, usePathname } from 'next/navigation'

const AUTH_KEY = 'larfiorela_auth'
const NEGOCIO_KEY = 'larfiorela_negocio'
const AUTH_EVENT = 'larfiorela-auth-change'

export function setAuthSession(authenticated: boolean) {
  if (typeof window === 'undefined') return
  if (authenticated) {
    localStorage.setItem(AUTH_KEY, 'true')
  } else {
    localStorage.removeItem(AUTH_KEY)
    localStorage.removeItem(NEGOCIO_KEY)
  }
  window.dispatchEvent(new Event(AUTH_EVENT))
}

export function setNegocioSession(negocioId: string | null) {
  if (typeof window === 'undefined') return
  if (negocioId) {
    localStorage.setItem(NEGOCIO_KEY, negocioId)
  } else {
    localStorage.removeItem(NEGOCIO_KEY)
  }
  window.dispatchEvent(new Event(AUTH_EVENT))
}

export function getNegocioId(): string | null {
  if (typeof window === 'undefined') return null
  return localStorage.getItem(NEGOCIO_KEY)
}

export function useAuth() {
  const [authState, setAuthState] = useState<boolean | null>(null)
  const [negocioId, setNegocioId] = useState<string | null>(null)
  const router = useRouter()
  const pathname = usePathname()

  // Initialize from localStorage on mount
  useEffect(() => {
    console.log('[useAuth] Initializing from localStorage')
    const auth = localStorage.getItem(AUTH_KEY) === 'true'
    const neg = localStorage.getItem(NEGOCIO_KEY)
    console.log('[useAuth] localStorage values:', { auth, neg })
    setAuthState(auth)
    setNegocioId(neg)

    // Listen for changes
    const handleChange = () => {
      const newAuth = localStorage.getItem(AUTH_KEY) === 'true'
      const newNeg = localStorage.getItem(NEGOCIO_KEY)
      console.log('[useAuth] Storage event:', { newAuth, newNeg })
      setAuthState(newAuth)
      setNegocioId(newNeg)
    }
    window.addEventListener('storage', handleChange)
    window.addEventListener(AUTH_EVENT, handleChange)
    return () => {
      window.removeEventListener('storage', handleChange)
      window.removeEventListener(AUTH_EVENT, handleChange)
    }
  }, [])

  const loading = authState === null
  const isAuthenticated = authState === true
  const hasNegocio = !!negocioId

  console.log('[useAuth] Render:', { loading, isAuthenticated, hasNegocio, negocioId, pathname })

  useEffect(() => {
    if (!loading && authState === false) {
      router.replace('/login')
    }
  }, [loading, authState, router])

  useEffect(() => {
    if (!loading && isAuthenticated && !hasNegocio && pathname !== '/negocios' && pathname !== '/login') {
      router.replace('/negocios')
    }
  }, [loading, isAuthenticated, hasNegocio, pathname, router])

  const logout = () => {
    setAuthSession(false)
    router.replace('/login')
  }

  const selectNegocio = (id: string) => {
    setNegocioSession(id)
    router.replace('/dashboard')
  }

  return { isAuthenticated, loading, logout, negocioId, hasNegocio, selectNegocio }
}