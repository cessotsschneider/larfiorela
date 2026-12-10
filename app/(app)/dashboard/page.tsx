'use client'

import { useEffect, useState, useCallback } from 'react'
import { supabase } from '@/lib/supabaseClient'
import { useAuth } from '@/lib/auth'
import {
  formatBRL,
  formatDateBR,
  formatSupabaseError,
  getLocalTodayISO,
  toDateInputValue,
  whatsappLink,
  parcelaStatusColor,
  entregaStatusColor,
} from '@/lib/format'
import { formatItensResumo } from '@/lib/vendaItens'

interface VendaResumoRow {
  id: string
  valor_total: number | string
  metodo_pagamento: 'a_vista' | 'parcela'
  data_venda: string
  data_entrega_prevista: string | null
  status: 'a_fazer' | 'produzindo' | 'produzido' | 'entregue'
  observacoes?: string | null
  clientes: { nome: string; telefone?: string | null } | { nome: string; telefone?: string | null }[] | null
}

interface CompraInsumoRow {
  valor_total: number | string
  data_compra: string
}

interface ParcelaRow {
  id: string
  venda_id: string
  numero_parcela: number
  total_parcelas: number
  valor: number | string
  data_vencimento: string
  status: 'pendente' | 'pago' | 'atrasado'
  data_pagamento?: string | null
  vendas:
    | {
        id: string
        cliente_id: string
        clientes:
          | { nome: string; telefone?: string | null }
          | { nome: string; telefone?: string | null }[]
          | null
      }
    | {
        id: string
        cliente_id: string
        clientes:
          | { nome: string; telefone?: string | null }
          | { nome: string; telefone?: string | null }[]
          | null
      }[]
    | null
}

interface EntregaItem {
  id: string
  clienteNome: string
  clienteTelefone: string | null
  valor: number
  dataEntrega: string | null
  status: 'a_fazer' | 'produzindo' | 'produzido' | 'entregue'
  produtosResumo: string
  observacoes: string
}

interface TopProdutoItem {
  nome: string
  quantidade: number
  total: number
}

interface MesResumo {
  mes: string
  vendas: number
  compras: number
  lucro: number
  margem: number
}

async function queryDashboardData(negocioId: string) {
  const hoje = new Date()
  const inicioMes = new Date(hoje.getFullYear(), hoje.getMonth(), 1)
  const fimMes = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0, 23, 59, 59)
  const inicioMesISO = inicioMes.toISOString()
  const fimMesISO = fimMes.toISOString()
  const todayISO = getLocalTodayISO()

  const [vendasRes, comprasRes, parcelasRes, pendingRes, clientsRes, insumosRes, itensRes, produtosRes] = await Promise.all([
    supabase
      .from('vendas')
      .select('id, valor_total, metodo_pagamento, data_venda, data_entrega_prevista, status, observacoes, clientes(nome, telefone)')
      .eq('negocio_id', negocioId)
      .order('data_venda', { ascending: false }),
    supabase
      .from('compras_insumos')
      .select('valor_total, data_compra')
      .eq('negocio_id', negocioId)
      .gte('data_compra', inicioMesISO.split('T')[0])
      .lte('data_compra', fimMesISO.split('T')[0]),
    supabase
      .from('parcelas')
      .select(
        'id, venda_id, numero_parcela, total_parcelas, valor, data_vencimento, status, data_pagamento, vendas(id, cliente_id, clientes(nome, telefone))'
      )
      .eq('negocio_id', negocioId)
      .order('data_vencimento', { ascending: true }),
    supabase
      .from('parcelas')
      .select('id', { count: 'exact', head: true })
      .eq('negocio_id', negocioId)
      .neq('status', 'pago')
      .is('data_pagamento', null),
    supabase
      .from('clientes')
      .select('id', { count: 'exact', head: true })
      .eq('negocio_id', negocioId),
    supabase
      .from('insumos')
      .select('id', { count: 'exact', head: true })
      .eq('negocio_id', negocioId),
    supabase
      .from('venda_itens')
      .select('venda_id, nome_produto, quantidade, subtotal')
      .eq('negocio_id', negocioId),
    supabase
      .from('produtos')
      .select('id', { count: 'exact', head: true })
      .eq('negocio_id', negocioId)
      .eq('ativo', true),
  ])

  const firstError =
    vendasRes.error || comprasRes.error || parcelasRes.error || pendingRes.error || clientsRes.error || insumosRes.error
  if (firstError) {
    return {
      error: formatSupabaseError('Erro ao buscar métricas do dashboard', firstError),
      data: null,
    }
  }

  const vendas = (vendasRes.data || []) as VendaResumoRow[]
  const compras = (comprasRes.data || []) as CompraInsumoRow[]
  const parcelas = (parcelasRes.data || []) as ParcelaRow[]
  const itensList = (itensRes.data || []) as {
    venda_id: string
    nome_produto: string
    quantidade: number
    subtotal: number
  }[]

  const produtoMap = new Map<string, TopProdutoItem>()
  for (const item of itensList) {
    const key = item.nome_produto
    const current = produtoMap.get(key) || { nome: key, quantidade: 0, total: 0 }
    current.quantidade += Number(item.quantidade) || 1
    current.total += Number(item.subtotal) || 0
    produtoMap.set(key, current)
  }
  const topProdutos = Array.from(produtoMap.values())
    .sort((a, b) => b.quantidade - a.quantidade || b.total - a.total)
    .slice(0, 5)

  // Faturamento do mês = soma das parcelas que vencem neste mês
  const inicioMesCompra = inicioMes.toISOString().split('T')[0]
  const fimMesCompra = fimMes.toISOString().split('T')[0]
  const faturamentoMes = parcelas
    .filter((p) => {
      const v = toDateInputValue(p.data_vencimento)
      return v >= inicioMesCompra && v <= fimMesCompra
    })
    .reduce((sum, p) => sum + (Number(p.valor) || 0), 0)

  // Total compras do mês
  const totalCompras = compras.reduce((sum, c) => sum + (Number(c.valor_total) || 0), 0)

  // Lucro = faturamento - compras
  const lucroMes = faturamentoMes - totalCompras

  // Margem
  const margemMes = faturamentoMes > 0 ? (lucroMes / faturamentoMes) * 100 : 0

  // Vendas de hoje (parcelas vencendo hoje)
  const hojeISO = todayISO
  const vendasHoje = parcelas.filter((p) => toDateInputValue(p.data_vencimento) === hojeISO).length

  // Vendas parceladas (vendas com metodo_pagamento = parcela)
  const vendasParceladas = vendas.filter((v) => v.metodo_pagamento === 'parcela')
  const totalVendasParceladas = vendasParceladas.length
  const valorVendasParceladas = vendasParceladas.reduce((sum, v) => sum + (Number(v.valor_total) || 0), 0)

  // Vendas à vista
  const vendasAVista = vendas.filter((v) => v.metodo_pagamento === 'a_vista')
  const totalVendasAVista = vendasAVista.length

  // Todas as parcelas (incluindo quitadas para mostrar situação)
  const parcelasPendentes = parcelas.filter((p) => !p.data_pagamento)

  return {
    error: '',
    data: {
      totalRevenue: faturamentoMes,
      totalCompras,
      lucroMes,
      margemMes,
      todaySales: vendasHoje,
      pendingParcels: pendingRes.count ?? 0,
      activeClients: clientsRes.count ?? 0,
      totalInsumos: insumosRes.count ?? 0,
      totalProdutos: produtosRes.count ?? 0,
      totalVendasParceladas,
      valorVendasParceladas,
      totalVendasAVista,
      parcelasPendentes: parcelasPendentes.slice(0, 10),
      topProdutos,
      entregas: vendas
        .filter((v) => v.data_entrega_prevista)
        .map((v) => {
          const vi = itensList.filter((i) => i.venda_id === v.id)
          return {
            id: v.id,
            clienteNome: Array.isArray(v.clientes)
              ? v.clientes[0]?.nome || '-'
              : v.clientes?.nome || '-',
            clienteTelefone: Array.isArray(v.clientes)
              ? v.clientes[0]?.telefone || null
              : v.clientes?.telefone || null,
            valor: Number(v.valor_total) || 0,
            dataEntrega: v.data_entrega_prevista,
            status: v.status,
            produtosResumo: vi.length > 0 ? formatItensResumo(vi) : '',
            observacoes: v.observacoes || '',
          }
        })
        .sort((a, b) => (a.dataEntrega || '').localeCompare(b.dataEntrega || '')),
    },
  }
}

function getMesAnoLabel(date: Date): string {
  return date.toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' })
}

function getUltimos6Meses(): Date[] {
  const meses: Date[] = []
  const hoje = new Date()
  for (let i = 5; i >= 0; i--) {
    const d = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1)
    meses.push(d)
  }
  return meses
}

async function queryHistorico6Meses(negocioId: string): Promise<MesResumo[]> {
  const meses = getUltimos6Meses()
  const historico: MesResumo[] = []

  for (const mes of meses) {
    const inicio = new Date(mes.getFullYear(), mes.getMonth(), 1).toISOString()
    const fim = new Date(mes.getFullYear(), mes.getMonth() + 1, 0, 23, 59, 59).toISOString()
    const inicioCompra = new Date(mes.getFullYear(), mes.getMonth(), 1).toISOString().split('T')[0]
    const fimCompra = new Date(mes.getFullYear(), mes.getMonth() + 1, 0).toISOString().split('T')[0]

    const [vendasM, comprasM] = await Promise.all([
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
    ])

    const vendasMes = (vendasM.data || []) as VendaResumoRow[]
    const comprasMes = (comprasM.data || []) as CompraInsumoRow[]

    const v = vendasMes.reduce((s, item) => s + (Number(item.valor_total) || 0), 0)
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

  return historico
}

export default function DashboardPage() {
  const { negocioId } = useAuth()
  const [loading, setLoading] = useState(true)
  const [feedbackError, setFeedbackError] = useState('')
  const [data, setData] = useState({
    totalRevenue: 0,
    totalCompras: 0,
    lucroMes: 0,
    margemMes: 0,
    todaySales: 0,
    pendingParcels: 0,
    activeClients: 0,
    totalInsumos: 0,
    totalProdutos: 0,
    totalVendasParceladas: 0,
    valorVendasParceladas: 0,
    totalVendasAVista: 0,
    parcelasPendentes: [] as ParcelaRow[],
    topProdutos: [] as TopProdutoItem[],
    entregas: [] as EntregaItem[],
  })
  const [historicoMeses, setHistoricoMeses] = useState<MesResumo[]>([])

  const carregarDashboard = useCallback(async () => {
    if (!negocioId) return
    const [res, historico] = await Promise.all([
      queryDashboardData(negocioId),
      queryHistorico6Meses(negocioId),
    ])

    if (res.error) {
      setFeedbackError(res.error)
    } else if (res.data) {
      setFeedbackError('')
      setData(res.data)
    }
    setHistoricoMeses(historico)
    setLoading(false)
  }, [negocioId])

  useEffect(() => {
    if (!negocioId) return
    let active = true

    queryDashboardData(negocioId).then((res) => {
      if (!active) return
      if (res.error) {
        setFeedbackError(res.error)
      } else if (res.data) {
        setFeedbackError('')
        setData(res.data)
      }
      setLoading(false)
    })

    queryHistorico6Meses(negocioId).then((historico) => {
      if (active) setHistoricoMeses(historico)
    })

    return () => {
      active = false
    }
  }, [negocioId])

  const handleUpdateVendaStatus = async (vendaId: string, novoStatus: 'a_fazer' | 'produzindo' | 'produzido' | 'entregue') => {
    const { error } = await supabase.from('vendas').update({ status: novoStatus, updated_at: new Date().toISOString() }).eq('id', vendaId)

    if (error) {
      setFeedbackError('Erro ao atualizar status da venda: ' + error.message)
      return
    }
    await carregarDashboard()
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="animate-spin rounded-full h-10 w-10 border-3 border-primary border-t-transparent"></div>
      </div>
    )
  }

  const isPositive = data.lucroMes >= 0
  const saudeLabel = isPositive ? 'Saudável' : 'Atenção'
  const saudeIcon = isPositive ? (
    <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" /></svg>
  ) : (
    <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" /></svg>
  )

  return (
    <div className="min-h-screen bg-gray-50 py-6 px-4 sm:px-6 lg:px-8">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-secondary">Dashboard</h1>
          <p className="text-sm text-gray-500 mt-0.5">Visão geral da saúde financeira do mês</p>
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
              Lucro líquido: {formatBRL(data.lucroMes)} | Margem: {data.margemMes.toFixed(1)}%
            </p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-2xl font-bold" style={{ color: isPositive ? '#166534' : '#991b1b' }}>
            {formatBRL(data.lucroMes)}
          </p>
          <p className="text-xs text-gray-500">Lucro Líquido (Faturamento - Compras de Insumos)</p>
        </div>
      </div>

      {/* Cards principais */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-100 border-l-4 border-primary">
          <p className="text-xs text-gray-500 font-medium uppercase tracking-wider">Faturamento do Mês</p>
          <p className="text-2xl font-bold text-secondary mt-1">{formatBRL(data.totalRevenue)}</p>
          <p className="text-xs text-gray-400 mt-2">Soma das parcelas que vencem neste mês</p>
        </div>
        <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-100 border-l-4 border-blue-500">
          <p className="text-xs text-gray-500 font-medium uppercase tracking-wider">Compras de Insumos</p>
          <p className="text-2xl font-bold text-secondary mt-1">{formatBRL(data.totalCompras)}</p>
          <p className="text-xs text-gray-400 mt-2">Gastos com reposição no mês</p>
        </div>
        <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-100 border-l-4 border-accent">
          <p className="text-xs text-gray-500 font-medium uppercase tracking-wider">Vendas Parceladas</p>
          <p className="text-2xl font-bold text-secondary mt-1 flex items-center gap-1">
            {data.totalVendasParceladas}
            <span className="text-xs font-medium text-gray-400">vendas</span>
          </p>
          <p className="text-xs text-gray-400 mt-2">{formatBRL(data.valorVendasParceladas)} total</p>
        </div>
        <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-100 border-l-4 border-green-500">
          <p className="text-xs text-gray-500 font-medium uppercase tracking-wider">Vendas à Vista</p>
          <p className="text-2xl font-bold text-secondary mt-1 flex items-center gap-1">
            {data.totalVendasAVista}
            <span className="text-xs font-medium text-gray-400">vendas</span>
          </p>
          <p className="text-xs text-gray-400 mt-2">Pagamento único</p>
        </div>
      </div>

      {/* Cards secundários */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-8">
        <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-100 border-l-4 border-purple-500">
          <p className="text-xs text-gray-500 font-medium uppercase tracking-wider">Parcelas Pendentes</p>
          <p className="text-2xl font-bold text-secondary mt-1 flex items-center gap-1">
            {data.pendingParcels}
            <span className="text-xs font-medium text-gray-400">un</span>
          </p>
          <p className="text-xs text-gray-400 mt-2">A receber</p>
        </div>
        <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-100 border-l-4 border-green-500">
          <p className="text-xs text-gray-500 font-medium uppercase tracking-wider">Clientes Cadastrados</p>
          <p className="text-2xl font-bold text-secondary mt-1 flex items-center gap-1">
            {data.activeClients}
            <span className="text-xs font-medium text-gray-400">clientes</span>
          </p>
          <p className="text-xs text-gray-400 mt-2">Base de clientes ativa</p>
        </div>
        <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-100 border-l-4 border-gray-500">
          <p className="text-xs text-gray-500 font-medium uppercase tracking-wider">Insumos Cadastrados</p>
          <p className="text-2xl font-bold text-secondary mt-1 flex items-center gap-1">
            {data.totalInsumos}
            <span className="text-xs font-medium text-gray-400">itens</span>
          </p>
          <p className="text-xs text-gray-400 mt-2">Catálogo de materiais</p>
        </div>
      </div>

      {/* Parcelas próximas do vencimento */}
      {data.parcelasPendentes.length > 0 && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 mb-8">
          <div className="p-4 border-b border-gray-100">
            <h2 className="text-lg font-bold text-secondary flex items-center gap-2">
              <svg className="w-4 h-4 text-secondary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              Parcelas Próximas do Vencimento
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>
                  <th className="p-3 text-xs font-semibold text-gray-600 uppercase tracking-wider">Cliente</th>
                  <th className="p-3 text-xs font-semibold text-gray-600 uppercase tracking-wider text-right">Valor</th>
                  <th className="p-3 text-xs font-semibold text-gray-600 uppercase tracking-wider">Parcela</th>
                  <th className="p-3 text-xs font-semibold text-gray-600 uppercase tracking-wider">Vencimento</th>
                  <th className="p-3 text-xs font-semibold text-gray-600 uppercase tracking-wider">Status</th>
                  <th className="p-3 text-xs font-semibold text-gray-600 uppercase tracking-wider text-right">Contato</th>
                </tr>
              </thead>
              <tbody>
                {data.parcelasPendentes.map((p: ParcelaRow) => {
                  const venda = Array.isArray(p.vendas) ? p.vendas[0] : p.vendas
                  const clienteNome = venda?.clientes
                    ? Array.isArray(venda.clientes)
                      ? venda.clientes[0]?.nome || '-'
                      : venda.clientes.nome || '-'
                    : '-'
                  const clienteTelefone = venda?.clientes
                    ? Array.isArray(venda.clientes)
                      ? venda.clientes[0]?.telefone || null
                      : venda.clientes.telefone || null
                    : null
                  const color = parcelaStatusColor(p.status, p.data_vencimento, p.data_pagamento)
                  const waLink = whatsappLink(clienteTelefone)

                  return (
                    <tr key={p.id} className="border-b border-gray-50 hover:bg-gray-50 transition-colors">
                      <td className="p-3 font-medium text-secondary">{clienteNome}</td>
                      <td className="p-3 text-right font-medium text-secondary">{formatBRL(Number(p.valor) || 0)}</td>
                      <td className="p-3 text-center">{p.numero_parcela}/{p.total_parcelas}</td>
                      <td className="p-3">{formatDateBR(p.data_vencimento)}</td>
                      <td className="p-3">
                        <span
                          className={`px-2 py-0.5 rounded text-xs font-medium ${color.bg} ${color.text} ${color.border}`}
                        >
                          {color.label}
                        </span>
                      </td>
                      <td className="p-3 text-right">
                        {waLink ? (
                          <a
                            href={waLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-primary hover:underline flex items-center justify-end gap-1"
                            title="Contatar pelo WhatsApp"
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
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Entregas previstas */}
      {data.entregas.length > 0 && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 mb-8">
          <div className="p-4 border-b border-gray-100">
            <h2 className="text-lg font-bold text-secondary flex items-center gap-2">
              <svg className="w-4 h-4 text-secondary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 19v-6a2 2 0 012-2h6a2 2 0 012 2v6a2 2 0 01-2 2H7a2 2 0 01-2-2zM5 5v10l5-5-5-5z" />
              </svg>
              Entregas Previstas
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>
                  <th className="p-3 text-xs font-semibold text-gray-600 uppercase tracking-wider">Cliente</th>
                  <th className="p-3 text-xs font-semibold text-gray-600 uppercase tracking-wider text-right">Valor</th>
                  <th className="p-3 text-xs font-semibold text-gray-600 uppercase tracking-wider">Previsão</th>
                  <th className="p-3 text-xs font-semibold text-gray-600 uppercase tracking-wider">Situação</th>
                  <th className="p-3 text-xs font-semibold text-gray-600 uppercase tracking-wider">Status Entrega</th>
                  <th className="p-3 text-xs font-semibold text-gray-600 uppercase tracking-wider text-right">Contato</th>
                </tr>
              </thead>
              <tbody>
                {data.entregas.map((e: EntregaItem) => {
                  const color = entregaStatusColor(e.status, e.dataEntrega)
                  const waLink = whatsappLink(e.clienteTelefone)
                  return (
                    <tr key={e.id} className="border-b border-gray-50 hover:bg-gray-50 transition-colors">
                      <td className="p-3">
                        <div className="font-medium text-secondary">{e.clienteNome}</div>
                        {e.produtosResumo && (
                          <div className="text-xs text-gray-600 mt-0.5">🧶 {e.produtosResumo}</div>
                        )}
                        {e.observacoes && (
                          <div className="text-xs text-amber-700 mt-0.5 truncate max-w-[260px]" title={e.observacoes}>
                            📝 {e.observacoes}
                          </div>
                        )}
                      </td>
                      <td className="p-3 text-right font-medium text-secondary">{formatBRL(e.valor)}</td>
                      <td className="p-3 text-gray-600">{formatDateBR(e.dataEntrega)}</td>
                      <td className="p-3">
                        <select
                          value={e.status}
                          onChange={(ev) => handleUpdateVendaStatus(e.id, ev.target.value as 'a_fazer' | 'produzindo' | 'produzido' | 'entregue')}
                          className="w-full border border-gray-300 rounded text-xs py-1 px-2 focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer"
                        >
                          <option value="a_fazer">A Fazer</option>
                          <option value="produzindo">Produzindo</option>
                          <option value="produzido">Produzido</option>
                          <option value="entregue">Entregue</option>
                        </select>
                      </td>
                      <td className="p-3">
                        <span
                          className={`px-2 py-0.5 rounded text-xs font-medium ${color.bg} ${color.text} ${color.border}`}
                        >
                          {color.label}
                        </span>
                      </td>
                      <td className="p-3 text-right">
                        {waLink ? (
                          <a
                            href={waLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-primary hover:underline flex items-center justify-end gap-1"
                            title="Contatar pelo WhatsApp"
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
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Produtos Mais Vendidos */}
      {data.topProdutos.length > 0 && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5 mb-8">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-secondary">
              🧶 Produtos Mais Vendidos ({data.totalProdutos} ativos)
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className="pb-3 font-medium text-gray-600">Produto</th>
                  <th className="pb-3 font-medium text-gray-600 text-right">Qtd. Vendida</th>
                  <th className="pb-3 font-medium text-gray-600 text-right">Total Gerado</th>
                </tr>
              </thead>
              <tbody>
                {data.topProdutos.map((prod) => (
                  <tr key={prod.nome} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="py-2.5 font-medium text-secondary">{prod.nome}</td>
                    <td className="py-2.5 text-right text-gray-700">{prod.quantidade} un.</td>
                    <td className="py-2.5 text-right font-semibold text-primary">{formatBRL(prod.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Evolução */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
        <h2 className="text-lg font-bold text-secondary mb-4 flex items-center gap-2">
          <svg className="w-4 h-4 text-secondary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
          </svg>
          Evolução dos Últimos 6 Meses
        </h2>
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
    </div>
  )
}