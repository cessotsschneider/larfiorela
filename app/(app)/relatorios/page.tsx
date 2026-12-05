'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabaseClient'
import { useAuth } from '@/lib/auth'
import {
  formatBRL,
  formatDateBR,
  formatSupabaseError,
  getLocalTodayISO,
  toDateInputValue,
  whatsappLink,
} from '@/lib/format'

interface VendaRelatorio {
  id: string
  valor_total: number | string
  metodo_pagamento: 'a_vista' | 'parcela'
  data_venda: string
  clientes: { nome: string; telefone?: string | null } | { nome: string; telefone?: string | null }[] | null
}

interface CompraRelatorio {
  id: string
  valor_total: number | string
  data_compra: string
  nome_insumo?: string | null
}

interface ParcelaPendente {
  id: string
  numero_parcela: number
  total_parcelas: number
  valor: number | string
  data_vencimento: string
  status: string
  vendas:
    | { clientes: { nome: string } | { nome: string }[] | null }
    | { clientes: { nome: string } | { nome: string }[] | null }[]
    | null
}

interface MesResumo {
  mes: string
  vendas: number
  compras: number
  lucro: number
  margem: number
}

function getClienteNome(
  clientes: { nome: string } | { nome: string }[] | null | undefined
): string {
  if (!clientes) return '-'
  return Array.isArray(clientes) ? clientes[0]?.nome || '-' : clientes.nome || '-'
}

function getClienteTelefone(
  clientes: { nome: string; telefone?: string | null } | { nome: string; telefone?: string | null }[] | null | undefined
): string | null {
  if (!clientes) return null
  const c = Array.isArray(clientes) ? clientes[0] : clientes
  return c?.telefone || null
}

function getMesAnoLabel(date: Date): string {
  return date.toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' })
}

function getUltimos12Meses(): Date[] {
  const meses: Date[] = []
  const hoje = new Date()
  for (let i = 11; i >= 0; i--) {
    const d = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1)
    meses.push(d)
  }
  return meses
}

async function queryRelatoriosData(negocioId: string) {
  const hoje = new Date()
  const inicioMes = new Date(hoje.getFullYear(), hoje.getMonth(), 1)
  const fimMes = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0, 23, 59, 59)
  const inicioMesISO = inicioMes.toISOString()
  const fimMesISO = fimMes.toISOString()
  const inicioMesCompra = inicioMes.toISOString().split('T')[0]
  const fimMesCompra = fimMes.toISOString().split('T')[0]
  const todayISO = getLocalTodayISO()

  const [vendasRes, comprasRes, parcelasRes, todasParcelasMes] = await Promise.all([
    supabase
      .from('vendas')
      .select('id, valor_total, metodo_pagamento, data_venda, clientes(nome, telefone)')
      .eq('negocio_id', negocioId)
      .gte('data_venda', inicioMesISO)
      .lte('data_venda', fimMesISO)
      .order('data_venda', { ascending: false }),
    supabase
      .from('compras_insumos')
      .select('id, valor_total, data_compra')
      .eq('negocio_id', negocioId)
      .gte('data_compra', inicioMesCompra)
      .lte('data_compra', fimMesCompra),
    supabase
      .from('parcelas')
      .select('id, numero_parcela, total_parcelas, valor, data_vencimento, status, vendas(clientes(nome, telefone))')
      .eq('negocio_id', negocioId)
      .neq('status', 'pago')
      .order('data_vencimento', { ascending: true }),
    supabase
      .from('parcelas')
      .select('id, numero_parcela, total_parcelas, valor, data_vencimento, status, metodo_pagamento, vendas(id, cliente_id, clientes(nome, telefone))')
      .eq('negocio_id', negocioId)
      .gte('data_vencimento', inicioMesCompra)
      .lte('data_vencimento', fimMesCompra),
  ])

  const firstError = vendasRes.error || comprasRes.error || parcelasRes.error || todasParcelasMes.error
  if (firstError) {
    return {
      error: formatSupabaseError('Erro ao carregar dados de relatórios', firstError),
      vendas: [],
      compras: [],
      parcelas: [],
      resumo: { totalVendas: 0, totalCompras: 0, lucroMes: 0, margemMes: 0, vendasHoje: 0, totalVendasParceladas: 0, valorVendasParceladas: 0, totalVendasAVista: 0 },
    }
  }

  const vendasData = (vendasRes.data || []) as VendaRelatorio[]
  const comprasData = (comprasRes.data || []) as CompraRelatorio[]
  const parcelasData = (parcelasRes.data || []) as ParcelaPendente[]
  const parcelasMes = (todasParcelasMes.data || []) as ParcelaPendente[]

  // Faturamento do mês = soma das parcelas que vencem neste mês (não o valor_total da venda)
  const faturamentoMes = parcelasMes.reduce((sum, p) => sum + (Number(p.valor) || 0), 0)
  const totalCompras = comprasData.reduce((sum, c) => sum + (Number(c.valor_total) || 0), 0)

  // Vendas de hoje = parcelas vencendo hoje (não pagas)
  const vendasHoje = parcelasMes.filter((p) => toDateInputValue(p.data_vencimento) === todayISO && p.status !== 'pago').length

  // Lucro = faturamento - compras
  const lucroMes = faturamentoMes - totalCompras
  const margemMes = faturamentoMes > 0 ? (lucroMes / faturamentoMes) * 100 : 0

  // Estatísticas de vendas parceladas (contagem de vendas, não parcelas)
  const vendasParceladas = vendasData.filter((v) => v.metodo_pagamento === 'parcela')
  const vendasAVista = vendasData.filter((v) => v.metodo_pagamento === 'a_vista')

  return {
    error: '',
    vendas: vendasData,
    compras: comprasData,
    parcelas: parcelasData,
    resumo: {
      totalVendas: faturamentoMes,
      totalCompras,
      lucroMes,
      margemMes,
      vendasHoje,
      totalVendasParceladas: vendasParceladas.length,
      valorVendasParceladas: vendasParceladas.reduce((s, v) => s + (Number(v.valor_total) || 0), 0),
      totalVendasAVista: vendasAVista.length,
    },
  }
}

export default function RelatoriosPage() {
  const { negocioId } = useAuth()
  const [vendas, setVendas] = useState<VendaRelatorio[]>([])
  const [compras, setCompras] = useState<CompraRelatorio[]>([])
  const [parcelasPendentes, setParcelasPendentes] = useState<ParcelaPendente[]>([])
  const [loading, setLoading] = useState(true)
  const [feedbackError, setFeedbackError] = useState('')
  const [resumo, setResumo] = useState({
    totalVendas: 0,
    totalCompras: 0,
    lucroMes: 0,
    margemMes: 0,
    vendasHoje: 0,
    totalVendasParceladas: 0,
    valorVendasParceladas: 0,
    totalVendasAVista: 0,
  })
  const [historicoMeses, setHistoricoMeses] = useState<MesResumo[]>([])

  useEffect(() => {
    if (!negocioId) return

    let active = true

    const carregarRelatorios = async () => {
      const res = await queryRelatoriosData(negocioId)
      if (!active) return
      if (res.error) {
        setFeedbackError(res.error)
      } else {
        setFeedbackError('')
        setVendas(res.vendas)
        setCompras(res.compras)
        setParcelasPendentes(res.parcelas)
        setResumo(res.resumo)
      }
      setLoading(false)

      const meses = getUltimos12Meses()
      const historico: MesResumo[] = []

      for (const mes of meses) {
        const inicio = new Date(mes.getFullYear(), mes.getMonth(), 1).toISOString()
        const fim = new Date(mes.getFullYear(), mes.getMonth() + 1, 0, 23, 59, 59).toISOString()
        const inicioCompra = new Date(mes.getFullYear(), mes.getMonth(), 1).toISOString().split('T')[0]
        const fimCompra = new Date(mes.getFullYear(), mes.getMonth() + 1, 0).toISOString().split('T')[0]

        const [vendasM, comprasM, parcelasMes] = await Promise.all([
          supabase
            .from('vendas')
            .select('valor_total')
            .eq('negocio_id', negocioId)
            .gte('data_venda', inicio)
            .lte('data_venda', fim),
          supabase
            .from('compras_insumos')
            .select('valor_total')
            .eq('negocio_id', negocioId)
            .gte('data_compra', inicioCompra)
            .lte('data_compra', fimCompra),
          supabase
            .from('parcelas')
            .select('valor, data_vencimento')
            .eq('negocio_id', negocioId)
            .gte('data_vencimento', inicioCompra)
            .lte('data_vencimento', fimCompra),
        ])

        const comprasMes = (comprasM.data || []) as CompraRelatorio[]
        const parcelasMesData = (parcelasMes.data || []) as any[]

        // Faturamento do mês = soma das parcelas que vencem neste mês
        const v = parcelasMesData.reduce((s, p) => s + (Number(p.valor) || 0), 0)
        const cp = comprasMes.reduce((s, c) => s + (Number(c.valor_total) || 0), 0)
        const l = v - cp
        const m = v > 0 ? (l / v) * 100 : 0

        historico.push({
          mes: getMesAnoLabel(mes),
          vendas: v,
          compras: cp,
          lucro: l,
          margem: m,
        })
      }

      if (active) setHistoricoMeses(historico)
    }

    carregarRelatorios()
    return () => {
      active = false
    }
  }, [negocioId])

  if (loading) return <div className="min-h-screen flex items-center justify-center bg-gray-50">Carregando relatórios...</div>

  const isPositive = resumo.lucroMes >= 0
  const saudeColor = isPositive ? 'text-green-600 bg-green-50 border-green-200' : 'text-red-600 bg-red-50 border-red-200'
  const saudeLabel = isPositive ? 'Saudável' : 'Prejuízo'
  const saudeIcon = isPositive ? (
    <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" /></svg>
  ) : (
    <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" /></svg>
  )

  return (
    <div className="min-h-screen bg-gray-50 py-6 px-4 sm:px-6 lg:px-8">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-secondary">Relatórios Financeiros</h1>
          <p className="text-sm text-gray-500 mt-0.5">Acompanhe a saúde do seu negócio</p>
        </div>
      </div>

      {feedbackError && (
        <div className="mb-6 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm" role="alert">
          {feedbackError}
        </div>
      )}

      {/* Saúde financeira */}
      <div className="mb-6 p-4 rounded-xl border flex items-center justify-between gap-4 flex-wrap"
        style={{ backgroundColor: isPositive ? '#f0fdf4' : '#fef2f2', borderColor: isPositive ? '#bbf7d0' : '#fecaca' }}
      >
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-lg" style={{ backgroundColor: isPositive ? '#dcfce7' : '#fee2e2' }}>
            {saudeIcon}
          </div>
          <div>
            <p className="text-sm font-medium" style={{ color: isPositive ? '#166534' : '#991b1b' }}>
              Saúde Financeira do Mês: <span className="font-bold">{saudeLabel}</span>
            </p>
            <p className="text-xs" style={{ color: isPositive ? '#15803d' : '#b91c1c' }}>
              Lucro líquido: {formatBRL(resumo.lucroMes)} | Margem: {resumo.margemMes.toFixed(1)}%
            </p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-2xl font-bold" style={{ color: isPositive ? '#166534' : '#991b1b' }}>
            {formatBRL(resumo.lucroMes)}
          </p>
          <p className="text-xs text-gray-500">Lucro Líquido (Vendas - Compras de Insumos)</p>
        </div>
      </div>

      {/* Cards principais */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-100 border-l-4 border-primary">
          <p className="text-xs text-gray-500 font-medium uppercase tracking-wider">Faturamento do Mês</p>
          <p className="text-2xl font-bold text-secondary mt-1">{formatBRL(resumo.totalVendas)}</p>
          <p className="text-xs text-gray-400 mt-2">Total de vendas realizadas</p>
        </div>
        <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-100 border-l-4 border-blue-500">
          <p className="text-xs text-gray-500 font-medium uppercase tracking-wider">Compras de Insumos</p>
          <p className="text-2xl font-bold text-secondary mt-1">{formatBRL(resumo.totalCompras)}</p>
          <p className="text-xs text-gray-400 mt-2">Gastos com reposição no mês</p>
        </div>
        <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-100 border-l-4 border-purple-500">
          <p className="text-xs text-gray-500 font-medium uppercase tracking-wider">Vendas Parceladas</p>
          <p className="text-2xl font-bold text-secondary mt-1 flex items-center gap-1">
            {resumo.totalVendasParceladas}
            <span className="text-xs font-medium text-gray-400">vendas</span>
          </p>
          <p className="text-xs text-gray-400 mt-2">{formatBRL(resumo.valorVendasParceladas)} total</p>
        </div>
        <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-100 border-l-4 border-green-500">
          <p className="text-xs text-gray-500 font-medium uppercase tracking-wider">Lucro Líquido do Mês</p>
          <p className="text-2xl font-bold text-secondary mt-1" style={{ color: isPositive ? '#16a34a' : '#dc2626' }}>
            {formatBRL(resumo.lucroMes)}
          </p>
        </div>
      </div>

      {/* Evolução */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5 mb-8">
        <h2 className="text-lg font-bold text-secondary mb-4">Evolução dos Últimos 12 Meses</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-gray-200">
                <th className="pb-3 font-medium text-gray-600">Mês</th>
                <th className="pb-3 font-medium text-gray-600 text-right">Vendas</th>
                <th className="pb-3 font-medium text-gray-600 text-right">Compras</th>
                <th className="pb-3 font-medium text-gray-600 text-right">Lucro</th>
                <th className="pb-3 font-medium text-gray-600 text-right">Margem</th>
              </tr>
            </thead>
            <tbody>
              {historicoMeses.map((m, idx) => (
                <tr key={idx} className={`border-b border-gray-100 ${idx === historicoMeses.length - 1 ? 'font-medium bg-gray-50' : 'hover:bg-gray-50'}`}>
                  <td className="py-3">{m.mes}</td>
                  <td className="py-3 text-right">{formatBRL(m.vendas)}</td>
                  <td className="py-3 text-right text-blue-600">{formatBRL(m.compras)}</td>
                  <td className="py-3 text-right font-medium" style={{ color: m.lucro >= 0 ? '#16a34a' : '#dc2626' }}>
                    {formatBRL(m.lucro)}
                  </td>
                  <td className="py-3 text-right font-medium" style={{ color: m.margem >= 0 ? '#16a34a' : '#dc2626' }}>
                    {m.margem.toFixed(1)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Últimas vendas */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        <div className="bg-white rounded-xl shadow-sm border border-gray-100">
          <div className="p-4 border-b border-gray-100">
            <h2 className="text-lg font-bold text-secondary">Últimas Vendas</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-100">
                  <th className="p-4 text-xs font-semibold text-gray-600 uppercase tracking-wider">Cliente</th>
                  <th className="p-4 text-xs font-semibold text-gray-600 uppercase tracking-wider text-right">Valor</th>
                  <th className="p-4 text-xs font-semibold text-gray-600 uppercase tracking-wider">Data</th>
                  <th className="p-4 text-xs font-semibold text-gray-600 uppercase tracking-wider">Método</th>
                  <th className="p-4 text-xs font-semibold text-gray-600 uppercase tracking-wider text-right">Contato</th>
                </tr>
              </thead>
              <tbody>
                {vendas.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-6 text-center text-gray-500">Nenhuma venda registrada.</td>
                  </tr>
                ) : (
                  vendas.slice(0, 10).map((venda) => {
                    const total = Number(venda.valor_total) || 0
                    const telefone = getClienteTelefone(venda.clientes)
                    const waLink = whatsappLink(telefone)
                    return (
                      <tr key={venda.id} className="border-b hover:bg-gray-50">
                        <td className="p-4">{getClienteNome(venda.clientes)}</td>
                        <td className="p-4 text-right">{formatBRL(total)}</td>
                        <td className="p-4">{formatDateBR(venda.data_venda)}</td>
                        <td className="p-4">{venda.metodo_pagamento === 'parcela' ? 'Parcelado' : 'À vista'}</td>
                        <td className="p-4 text-right">
                          {waLink ? (
                            <a
                              href={waLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-primary hover:underline"
                              title="WhatsApp"
                            >
                              <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24"><path fillRule="evenodd" d="M2.016 11.494A4.5 4.5 0 013.25 9.75c0-.805.332-1.58.917-2.167a4.5 4.5 0 012.167-2.166c.805 0 1.58.332 2.167.917a4.5 4.5 0 012.166 2.166c.586.586.917 1.362.917 2.167 0 .805-.331 1.58-.916 2.166a4.5 4.5 0 01-2.167 2.167c-.805 0-1.58-.331-2.167-.916a4.5 4.5 0 01-2.166-.916zM9.75 9.75a.75.75 0 100 1.5.75.75 0 000-1.5zM12 3.25a8.75 8.75 0 110 17.5 8.75 8.75 0 010-17.5z" clipRule="evenodd" /></svg>
                            </a>
                          ) : (
                            <span className="text-gray-400 text-xs">—</span>
                          )}
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-100">
          <div className="p-4 border-b border-gray-100">
            <h2 className="text-lg font-bold text-secondary">Compras do Mês</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-100">
                  <th className="p-4 text-xs font-semibold text-gray-600 uppercase tracking-wider">Insumo</th>
                  <th className="p-4 text-xs font-semibold text-gray-600 uppercase tracking-wider text-right">Valor</th>
                  <th className="p-4 text-xs font-semibold text-gray-600 uppercase tracking-wider">Data</th>
                </tr>
              </thead>
              <tbody>
                {compras.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="p-6 text-center text-gray-500">Nenhuma compra registrada este mês.</td>
                  </tr>
                ) : (
                  compras.slice(0, 10).map((compra) => (
                    <tr key={compra.id} className="border-b hover:bg-gray-50">
                      <td className="p-4">{compra.nome_insumo || 'Insumo não cadastrado'}</td>
                      <td className="p-4 text-right text-blue-600 font-medium">{formatBRL(Number(compra.valor_total) || 0)}</td>
                      <td className="p-4">{formatDateBR(compra.data_compra)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Parcelas a receber */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100">
        <div className="p-4 border-b border-gray-100">
          <h2 className="text-lg font-bold text-secondary">Parcelas a Receber ({parcelasPendentes.length})</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-100">
                <th className="p-4 text-xs font-semibold text-gray-600 uppercase tracking-wider">Cliente</th>
                <th className="p-4 text-xs font-semibold text-gray-600 uppercase tracking-wider">Parcela</th>
                <th className="p-4 text-xs font-semibold text-gray-600 uppercase tracking-wider text-right">Valor</th>
                <th className="p-4 text-xs font-semibold text-gray-600 uppercase tracking-wider">Vencimento</th>
                <th className="p-4 text-xs font-semibold text-gray-600 uppercase tracking-wider">Status</th>
                <th className="p-4 text-xs font-semibold text-gray-600 uppercase tracking-wider text-right">Contato</th>
              </tr>
            </thead>
            <tbody>
              {parcelasPendentes.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-gray-500">Nenhuma parcela pendente.</td>
                </tr>
              ) : (
                parcelasPendentes.slice(0, 15).map((parcela) => {
                  const vencida = toDateInputValue(parcela.data_vencimento) < getLocalTodayISO()
                  const vendaInfo = Array.isArray(parcela.vendas) ? parcela.vendas[0] : parcela.vendas
                  const telefone = getClienteTelefone(vendaInfo?.clientes)
                  const waLink = whatsappLink(telefone)
                  return (
                    <tr key={parcela.id} className="border-b hover:bg-gray-50">
                      <td className="p-4">{getClienteNome(vendaInfo?.clientes)}</td>
                      <td className="p-4">{parcela.numero_parcela}/{parcela.total_parcelas}</td>
                      <td className="p-4 text-right">{formatBRL(parcela.valor)}</td>
                      <td className="p-4">{formatDateBR(parcela.data_vencimento)}</td>
                      <td className="p-4">
                        <span
                          className={`px-2 py-0.5 rounded text-xs font-medium ${
                            vencida ? 'bg-red-100 text-red-700' : 'bg-yellow-100 text-yellow-800'
                          }`}
                        >
                          {vencida ? 'Atrasada' : 'Pendente'}
                        </span>
                      </td>
                      <td className="p-4 text-right">
                        {waLink ? (
                          <a
                            href={waLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-primary hover:underline flex items-center justify-end gap-1"
                            title="WhatsApp"
                          >
                            <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24"><path fillRule="evenodd" d="M2.016 11.494A4.5 4.5 0 013.25 9.75c0-.805.332-1.58.917-2.167a4.5 4.5 0 012.167-2.166c.805 0 1.58.332 2.167.917a4.5 4.5 0 012.166 2.166c.586.586.917 1.362.917 2.167 0 .805-.331 1.58-.916 2.166a4.5 4.5 0 01-2.167 2.167c-.805 0-1.58-.331-2.167-.916a4.5 4.5 0 01-2.166-.916zM9.75 9.75a.75.75 0 100 1.5.75.75 0 000-1.5zM12 3.25a8.75 8.75 0 110 17.5 8.75 8.75 0 010-17.5z" clipRule="evenodd" /></svg>
                            WhatsApp
                          </a>
                        ) : (
                          <span className="text-gray-400 text-xs">—</span>
                        )}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}