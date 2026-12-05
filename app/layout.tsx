import './globals.css'
import { Inter } from 'next/font/google'
import { Primitive } from 'react-use-frame'
import Image from 'next/image'

const inter = Inter()

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="pt-BR" className="h-full">
      <body className="bg-primary text-white min-h-full flex flex-col">
        <header className="bg-secondary text-white p-6">
          <div className="max-w-7xl mx-auto flex justify-center">
            <Image
              src="/logo.png"
              alt="Lar Fiorela"
              width={120}
              height={120}
              className="rounded-full shadow-lg"
            />
          </div>
        </header>
        <main className="flex-1 max-w-7xl mx-auto p-6">
          {children}
        </main>
        <footer className="bg-secondary text-white text-center p-4">
          © 2026 Lar Fiorela. Todos os direitos reservados.
        </footer>
      </body>
    </html>
  )
}