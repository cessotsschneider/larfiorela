import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Lar Fiorela — Portal de Gerenciamento',
  description: 'Gestão de clientes, vendas, parcelas e insumos para o Lar Fiorela.',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="pt-BR" className="h-full">
      <body className="min-h-full bg-gray-50 text-secondary antialiased">
        {children}
      </body>
    </html>
  )
}
