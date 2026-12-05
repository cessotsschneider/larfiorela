'use client'

import { useEffect, useSyncExternalStore } from 'react'
import { useRouter } from 'next/navigation'

const AUTH_KEY = 'larfiorela_auth'
const AUTH_EVENT = 'larfiorela-auth-change'

function subscribe(callback: () => void) {
  window.addEventListener('storage', callback)
  window.addEventListener(AUTH_EVENT, callback)
  return () => {
    window.removeEventListener('storage', callback)
    window.removeEventListener(AUTH_EVENT, callback)
  }
}

function getSnapshot(): boolean | null {
  return localStorage.getItem(AUTH_KEY) === 'true'
}

function getServerSnapshot(): boolean | null {
  return null
}

export function setAuthSession(authenticated: boolean) {
  if (authenticated) {
    localStorage.setItem(AUTH_KEY, 'true')
  } else {
    localStorage.removeItem(AUTH_KEY)
  }
  window.dispatchEvent(new Event(AUTH_EVENT))
}

export function useAuth() {
  const authState = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot
  )
  const router = useRouter()

  const loading = authState === null
  const isAuthenticated = authState === true

  useEffect(() => {
    if (authState === false) {
      router.replace('/login')
    }
  }, [authState, router])

  const logout = () => {
    setAuthSession(false)
    router.replace('/login')
  }

  return { isAuthenticated, loading, logout }
}
