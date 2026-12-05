import Image from 'next/image'
import Link from 'next/link'

export default function Home() {
  return (
    <main className="flex flex-col items-center justify-center min-h-screen">
      <div className="text-center max-w-md">
        <h1 className="text-4xl font-bold text-secondary mb-4">
          Bem-vindo ao Portal Lar Fiorela
        </h1>
        <p className="text-lg mb-8">
          Gerencie clientes, vendas e insumos com facilidade
        </p>
        <div className="flex justify-center">
          <Link href="/login" className="bg-primary text-white px-6 py-3 rounded-lg font-medium hover:bg-secondary transition">
            Entrar
          </Link>
        </div>
      </div>
    </main>
  )
}