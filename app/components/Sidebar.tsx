'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useAuth } from '@/lib/auth'

const navItems = [
  { href: '/dashboard', label: 'Dashboard', icon: '📊' },
  { href: '/clientes', label: 'Clientes', icon: '👥' },
  { href: '/vendas', label: 'Vendas', icon: '🛍️' },
  { href: '/insumos', label: 'Insumos', icon: '🧵' },
  { href: '/relatorios', label: 'Relatórios', icon: '📈' },
]

export default function Sidebar() {
  const pathname = usePathname()
  const { logout } = useAuth()

  return (
    <aside className="w-64 min-h-screen bg-secondary text-white flex flex-col">
      <div className="p-5 border-b border-white/20">
        <h1 className="text-xl font-bold">Lar Fiorela</h1>
        <p className="text-xs text-primary mt-1">Gestão de Crochê</p>
      </div>
      <nav className="flex-1 p-3 space-y-1">
        {navItems.map((item) => {
          const active = pathname === item.href
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 px-4 py-2.5 rounded-lg transition ${
                active
                  ? 'bg-primary text-white font-medium'
                  : 'hover:bg-white/10'
              }`}
            >
              <span>{item.icon}</span>
              <span>{item.label}</span>
            </Link>
          )
        })}
      </nav>
      <div className="p-3 border-t border-white/20">
        <button
          onClick={logout}
          className="w-full text-left px-4 py-2 rounded-lg hover:bg-red-500/20 text-red-200 transition"
        >
          ↪ Sair
        </button>
      </div>
    </aside>
  )
}