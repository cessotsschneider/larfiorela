'use client'

import { useEffect, useSyncExternalStore } from 'react'
import { useRouter, usePathname } from 'next/navigation'

const AUTH_KEY = 'larfiorela_auth'
const NEGOCIO_KEY = 'larfiorela_negocio'
const AUTH_EVENT = 'larfiorela-auth-change'

function subscribe(callback: () => void) {
  window.addEventListener('storage', callback)
  window.addEventListener(AUTH_EVENT, callback)
  return () => {
    window.removeEventListener('storage', callback)
    window.removeEventListener(AUTH_EVENT, callback)
  }
}

function getAuthSnapshot(): boolean | null {
  return localStorage.getItem(AUTH_KEY) === 'true'
}

function getNegocioSnapshot(): string | null {
  return localStorage.getItem(NEGOCIO_KEY)
}

function getServerSnapshot(): boolean | null {
  return null
}

function getNegocioServerSnapshot(): string | null {
  return null
}

export function setAuthSession(authenticated: boolean) {
  if (authenticated) {
    localStorage.setItem(AUTH_KEY, 'true')
  } else {
    localStorage.removeItem(AUTH_KEY)
    localStorage.removeItem(NEGOCIO_KEY)
  }
  window.dispatchEvent(new Event(AUTH_EVENT))
}

export function setNegocioSession(negocioId: string | null) {
  if (negocioId) {
    localStorage.setItem(NEGOCIO_KEY, negocioId)
  } else {
    localStorage.removeItem(NEGOCIO_KEY)
  }
  window.dispatchEvent(new Event(AUTH_EVENT))
}

export function getNegocioId(): string | null {
  return localStorage.getItem(NEGOCIO_KEY)
}

export function useAuth() {
  const authState = useSyncExternalStore(subscribe, getAuthSnapshot, getServerSnapshot)
  const negocioId = useSyncExternalStore(subscribe, getNegocioSnapshot, getNegocioServerSnapshot)
  const router = useRouter()
  const pathname = usePathname()

  const loading = authState === null
  const isAuthenticated = authState === true
  const hasNegocio = !!negocioId

  useEffect(() => {
    if (authState === false) {
      router.replace('/login')
    }
  }, [authState, router])

  useEffect(() => {
    if (isAuthenticated && !hasNegocio && pathname !== '/negocios' && pathname !== '/login') {
      router.replace('/negocios')
    }
  }, [isAuthenticated, hasNegocio, pathname, router])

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