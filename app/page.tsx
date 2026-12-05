import Image from 'next/image'
import Link from 'next/link'

export default function Home() {
  return (
    <div className="min-h-screen flex flex-col bg-gray-50">
      <header className="bg-secondary text-white py-6 px-4 shadow">
        <div className="max-w-5xl mx-auto flex flex-col items-center gap-3">
          <div className="w-[110px] h-[110px] rounded-full overflow-hidden shadow-lg border-2 border-primary bg-white">
            <Image
              src="/logo.jpeg"
              alt="Lar Fiorela"
              width={110}
              height={110}
              className="w-full h-full object-cover scale-110"
              priority
            />
          </div>
        </div>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center px-6 py-12">
        <div className="text-center max-w-md bg-white p-8 rounded-2xl shadow-md border border-gray-100">
          <h1 className="text-3xl font-bold text-secondary mb-3">
            Bem-vindo ao Portal Lar Fiorela
          </h1>
          <p className="text-gray-600 mb-8">
            Gerencie clientes, vendas, parcelas e insumos com facilidade.
          </p>
          <Link
            href="/login"
            className="inline-block w-full bg-primary text-white px-6 py-3 rounded-lg font-medium hover:bg-secondary transition"
          >
            Entrar no Portal
          </Link>
        </div>
      </main>

      <footer className="bg-secondary text-white text-center py-4 text-sm">
        © 2026 Lar Fiorela. Todos os direitos reservados.
      </footer>
    </div>
  )
}
