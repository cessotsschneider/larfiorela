import Image from 'next/image'
import Link from 'next/link'

export default function Home() {
  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* Header */}
      <header className="bg-secondary text-white py-5 px-4 shadow-sm sticky top-0 z-40">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full overflow-hidden border-2 border-primary bg-transparent shrink-0">
              <Image src="/logo.jpeg" alt="Lar Fiorela" width={40} height={40} className="w-full h-full object-cover scale-110" priority />
            </div>
            <div>
              <h1 className="text-sm font-bold text-white leading-tight">Lar Fiorela</h1>
              <p className="text-xs text-primary">Portal de Gestão</p>
            </div>
          </div>
          <Link
            href="/login"
            className="bg-white text-secondary px-4 py-2 rounded-lg font-medium hover:bg-gray-100 transition cursor-pointer whitespace-nowrap"
          >
            Entrar
          </Link>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative flex-1 flex items-center justify-center px-4 sm:px-6 lg:px-8">
        {/* Background gradient overlay */}
        <div className="absolute inset-0 bg-gradient-to-br from-secondary to-gray-900 z-0" />
        <div className="absolute inset-0 bg-secondary/20 z-0" />

        <div className="relative z-10 max-w-5xl mx-auto text-center">
          <div className="w-16 h-16 rounded-2xl bg-transparent backdrop-blur-sm flex items-center justify-center mx-auto mb-6 border border-white/10">
            <Image src="/logo.jpeg" alt="Lar Fiorela" width={64} height={64} className="w-full h-full object-cover scale-105" priority />
          </div>

          <h1 className="text-4xl sm:text-6xl font-extrabold text-white mb-4 tracking-tight">
            Seja bem-vindo ao controle de gestão financeira<br />
            <span className="text-primary">Lar Fiorela</span>
          </h1>

          <p className="text-lg sm:text-xl text-gray-200 mb-8 max-w-2xl mx-auto leading-relaxed">
            Controle clientes, vendas, parcelas, insumos e compras em um só lugar. Veja a saúde financeira da sua empresa em tempo real, do celular ou do computador.
          </p>

          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link
              href="/login"
              className="bg-primary text-white px-8 py-4 rounded-xl font-semibold hover:bg-secondary transition flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 19v-6a2 2 0 012-2h6a2 2 0 012 2v6a2 2 0 01-2 2H7a2 2 0 01-2-2zM12 12l-4 4m0 0l-4-4m4 4V4" /></svg>
              Acessar o Portal
            </Link>
          </div>

          {/* Stats bar */}
          <div className="mt-10 flex flex-wrap justify-center gap-6 opacity-90">
            <div className="px-4 py-2 bg-white/10 rounded-lg border border-white/10 backdrop-blur-sm">
              <div className="text-xs text-gray-300 uppercase tracking-wider font-semibold">Clientes</div>
              <div className="text-xl font-bold text-white" id="stat-clientes">—</div>
            </div>
            <div className="px-4 py-2 bg-white/10 rounded-lg border border-white/10 backdrop-blur-sm">
              <div className="text-xs text-gray-300 uppercase tracking-wider font-semibold">Vendas</div>
              <div className="text-xl font-bold text-white" id="stat-vendas">—</div>
            </div>
            <div className="px-4 py-2 bg-white/10 rounded-lg border border-white/10 backdrop-blur-sm">
              <div className="text-xs text-gray-300 uppercase tracking-wider font-semibold">Compras</div>
              <div className="text-xl font-bold text-white" id="stat-compras">—</div>
            </div>
            <div className="px-4 py-2 bg-white/10 rounded-lg border border-white/10 backdrop-blur-sm">
              <div className="text-xs text-gray-300 uppercase tracking-wider font-semibold">Lucro</div>
              <div className="text-xl font-bold text-white" id="stat-lucro">—</div>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="py-12 bg-white border-t border-gray-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-10">
            <h2 className="text-2xl font-bold text-secondary mb-3">Tudo que você precisa para gerenciar</h2>
            <p className="text-gray-500">Simples, rápido e acessível de qualquer lugar</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              { icon: '👥', title: 'Clientes', desc: 'Cadastre clientes e crie vendas direto no cadastro' },
              { icon: '🛍️', title: 'Vendas', desc: 'Registre vendas à vista ou parceladas com acompanhamento' },
              { icon: '📦', title: 'Compras', desc: 'Controle gastos com insumos e materiais' },
              { icon: '📊', title: 'Relatórios', desc: 'Veja a saúde financeira: vendas vs compras vs lucro' },
            ].map((feature, i) => (
              <div key={i} className="p-5 rounded-xl bg-gray-50 border border-gray-100 hover:border-primary/30 transition">
                <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center text-primary font-bold mb-3 text-xl">
                  {feature.icon}
                </div>
                <h3 className="text-sm font-bold text-secondary mb-1">{feature.title}</h3>
                <p className="text-xs text-gray-500 leading-relaxed">{feature.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-12 bg-secondary text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-8">
            <h2 className="text-2xl font-bold mb-3">Pronto para organizar seu negócio?</h2>
            <p className="text-primary/80">Acesse o portal e comece a gerenciar hoje mesmo</p>
          </div>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link
              href="/login"
              className="bg-white text-secondary px-8 py-4 rounded-xl font-semibold hover:bg-gray-100 transition flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 19v-6a2 2 0 012-2h6a2 2 0 012 2v6a2 2 0 01-2 2H7a2 2 0 01-2-2zM12 12l-4 4m0 0l-4-4m4 4V4" /></svg>
              Entrar no Portal
            </Link>
          </div>
        </div>
      </section>

      <footer className="bg-secondary text-white text-center py-6 text-xs">
        © 2026 Lar Fiorela. Todos os direitos reservados.
      </footer>
    </div>
  )
}