'use client'

import { useState, useEffect } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useAuth } from '@/lib/auth'

interface SidebarProps {
  negocioId: string
}

const navItems = [
  { href: '/dashboard', label: 'Dashboard', icon: '📊' },
  { href: '/clientes', label: 'Clientes', icon: '👥' },
  { href: '/produtos', label: 'Produtos', icon: '🧶' },
  { href: '/vendas', label: 'Vendas', icon: '🛍️' },
  { href: '/compras', label: 'Compras de Insumos', icon: '📦' },
  { href: '/relatorios', label: 'Relatórios', icon: '📈' },
]

export default function Sidebar({ negocioId }: SidebarProps) {
  const pathname = usePathname()
  const { logout, selectNegocio } = useAuth()
  const [isOpen, setIsOpen] = useState(false)
  const [negocio, setNegocio] = useState<{ nome: string; cor_tema: string } | null>(null)

  useEffect(() => {
    const fetchNegocio = async () => {
      const { supabase } = await import('@/lib/supabaseClient')
      const { data } = await supabase.from('negocios').select('nome, cor_tema').eq('id', negocioId).single()
      if (data) setNegocio(data)
    }
    fetchNegocio()
  }, [negocioId])

  const toggleSidebar = () => setIsOpen(!isOpen)
  const closeSidebar = () => setIsOpen(false)

  const handleSwitchNegocio = () => {
    closeSidebar()
    window.location.href = '/negocios'
  }

  const handleLogout = () => {
    closeSidebar()
    logout()
  }

  return (
    <>
      {/* Mobile menu button */}
      <button
        type="button"
        onClick={toggleSidebar}
        className="lg:hidden fixed top-4 left-4 z-50 p-2 bg-white rounded-lg shadow-lg border border-gray-200"
        aria-label={isOpen ? 'Fechar menu' : 'Abrir menu'}
        aria-expanded={isOpen}
      >
        <svg className="w-6 h-6 text-secondary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          {isOpen ? (
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          ) : (
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
          )}
        </svg>
      </button>

      {/* Mobile overlay */}
      {isOpen && (
        <div
          className="lg:hidden fixed inset-0 bg-black/50 z-40"
          onClick={closeSidebar}
          aria-hidden="true"
        />
      )}

      {/* Desktop sidebar - compact and elegant */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-50 w-[260px] bg-white text-gray-900 flex flex-col shrink-0 transform transition-transform duration-300 ease-in-out lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        } shadow-sm border-r border-gray-200`}
        aria-label="Navegação principal"
      >
        <div className="p-4 border-b border-gray-100 flex items-center gap-3">
          <div className="w-10 h-10 rounded-full overflow-hidden border border-primary bg-white shrink-0">
            <Image src="/logo.png" alt="Lar Fiorela" width={40} height={40} className="w-full h-full object-cover scale-110" priority />
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="text-sm font-bold text-secondary leading-tight truncate">Lar Fiorela</h1>
            <p className="text-xs text-gray-500">Gestão de Crochê</p>
          </div>
        </div>

        {negocio && (
          <div className="px-4 py-3 border-b border-gray-100">
            <button
              type="button"
              onClick={handleSwitchNegocio}
              className="w-full flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-gray-50 transition text-left cursor-pointer"
            >
              <div
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: negocio.cor_tema }}
              />
              <span className="text-xs font-medium text-secondary truncate">{negocio.nome}</span>
              <svg className="ml-auto w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7h12m0 0l-4 4m4-4l-4-4M3 21h18M3 13h18m-9 4v4m-5-4v4" />
              </svg>
            </button>
            <p className="text-[10px] text-gray-400 mt-1 px-3">Toque para trocar</p>
          </div>
        )}

        <nav className="flex-1 p-2 space-y-1 overflow-y-auto" role="navigation" aria-label="Menu principal">
          {navItems.map((item) => {
            const active = pathname === item.href
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={closeSidebar}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg transition ${
                  active
                    ? 'bg-primary text-white font-medium'
                    : 'text-gray-600 hover:bg-gray-50 hover:text-secondary'
                }`}
                aria-current={active ? 'page' : undefined}
              >
                <span aria-hidden="true" className="w-5 text-center">{item.icon}</span>
                <span className="text-sm">{item.label}</span>
              </Link>
            )
          })}
        </nav>

        <div className="p-3 border-t border-gray-100 space-y-2">
          {negocio && (
            <button
              type="button"
              onClick={handleSwitchNegocio}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg hover:bg-gray-50 text-secondary transition cursor-pointer text-sm"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7h12m0 0l-4 4m4-4l-4-4M3 21h18M3 13h18m-9 4v4m-5-4v4" />
              </svg>
              Trocar Negócio
            </button>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg hover:bg-red-50 text-red-600 transition cursor-pointer text-sm"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
            </svg>
            Sair
          </button>
        </div>
      </aside>
    </>
  )
}