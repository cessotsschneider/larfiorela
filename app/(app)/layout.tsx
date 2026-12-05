'use client'

import Sidebar from '@/components/Sidebar'
import { useAuth } from '@/lib/auth'

export default function AppLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const { isAuthenticated, loading, negocioId, hasNegocio } = useAuth()

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 text-secondary">
        <div className="animate-spin rounded-full h-10 w-10 border-3 border-primary border-t-transparent"></div>
      </div>
    )
  }

  if (!isAuthenticated) {
    return null
  }

  return (
    <div className="flex min-h-screen bg-gray-50">
      {hasNegocio && (
        <Sidebar negocioId={negocioId!} />
      )}
      <main className={`flex-1 lg:ml-0 min-w-0 ${hasNegocio ? 'lg:ml-64' : ''}`}>{children}</main>
    </div>
  )
}