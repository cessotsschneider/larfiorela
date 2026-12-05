'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabaseClient'
import { useAuth } from '@/lib/auth'
import {
  formatBRL,
  formatSupabaseError,
  getLocalTodayISO,
  toDateInputValue,
} from '@/lib/format'
import DashboardCard from './DashboardCard'

interface VendaResumoRow {
  valor_total: number | string
  valor_custo: number | string | null
  data_venda: string
}

interface CompraInsumoRow {
  valor_total: number | string
  data_compra: string
}

interface MesResumo {
  mes: string
  vendas: number
  custos: number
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

  const [vendasRes, comprasRes, pendingRes, clientsRes, insumosRes] = await Promise.all([
    supabase
      .from('vendas')
      .select('valor_total, valor_custo, data_venda')
      .eq('negocio_id', negocioId)
      .gte('data_venda', inicioMesISO)
      .lte('data_venda', fimMesISO),
    supabase
      .from('compras_insumos')
      .select('valor_total, data_compra')
      .eq('negocio_id', negocioId)
      .gte('data_compra', inicioMesISO.split('T')[0])
      .lte('data_compra', fimMesISO.split('T')[0]),
    supabase
      .from('parcelas')
      .select('id', { count: 'exact', head: true })
      .eq('negocio_id', negocioId)
      .neq('status', 'pago'),
    supabase
      .from('clientes')
      .select('id', { count: 'exact', head: true })
      .eq('negocio_id', negocioId),
    supabase
      .from('insumos')
      .select('id', { count: 'exact', head: true })
      .eq('negocio_id', negocioId),
  ])

  const firstError =
    vendasRes.error || comprasRes.error || pendingRes.error || clientsRes.error || insumosRes.error
  if (firstError) {
    return {
      error: formatSupabaseError('Erro ao buscar métricas do dashboard', firstError),
      data: null,
    }
  }

  const vendas = (vendasRes.data || []) as VendaResumoRow[]
  const compras = (comprasRes.data || []) as CompraInsumoRow[]

  const totalRevenue = vendas.reduce((sum, sale) => sum + (Number(sale.valor_total) || 0), 0)
  const totalCost = vendas.reduce((sum, sale) => sum + (Number(sale.valor_custo) || 0), 0)
  const totalCompras = compras.reduce((sum, c) => sum + (Number(c.valor_total) || 0), 0)

  const todaySales = vendas.reduce((sum, sale) => {
    return toDateInputValue(sale.data_venda) === todayISO
      ? sum + (Number(sale.valor_total) || 0)
      : sum
  }, 0)

  const lucroMes = totalRevenue - totalCost - totalCompras
  const margemMes = totalRevenue > 0 ? ((totalRevenue - totalCost - totalCompras) / totalRevenue) * 100 : 0

  return {
    error: '',
    data: {
      totalRevenue,
      totalCost,
      totalCompras,
      lucroMes,
      margemMes,
      todaySales,
      pendingParcels: pendingRes.count ?? 0,
      activeClients: clientsRes.count ?? 0,
      totalInsumos: insumosRes.count ?? 0,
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

export default function DashboardPage() {
  const { negocioId } = useAuth()
  const [loading, setLoading] = useState(true)
  const [feedbackError, setFeedbackError] = useState('')
  const [data, setData] = useState({
    totalRevenue: 0,
    totalCost: 0,
    totalCompras: 0,
    lucroMes: 0,
    margemMes: 0,
    todaySales: 0,
    pendingParcels: 0,
    activeClients: 0,
    totalInsumos: 0,
  })
  const [historicoMeses, setHistoricoMeses] = useState<MesResumo[]>([])

  useEffect(() => {
    if (!negocioId) return

    let active = true

    const carregarDashboard = async () => {
      const res = await queryDashboardData(negocioId)
      if (!active) return

      if (res.error) {
        setFeedbackError(res.error)
      } else if (res.data) {
        setFeedbackError('')
        setData(res.data)
      }
      setLoading(false)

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
            .select('valor_total, valor_custo')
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

        const v = vendasMes.reduce((s, v) => s + (Number(v.valor_total) || 0), 0)
        const c = vendasMes.reduce((s, v) => s + (Number(v.valor_custo) || 0), 0)
        const cp = comprasMes.reduce((s, c) => s + (Number(c.valor_total) || 0), 0)
        const l = v - c - cp
        const m = v > 0 ? (l / v) * 100 : 0

        historico.push({
          mes: getMesAnoLabel(mes),
          vendas: v,
          custos: c,
          compras: cp,
          lucro: l,
          margem: m,
        })
      }

      if (active) setHistoricoMeses(historico)
    }

    carregarDashboard()
    return () => {
      active = false
    }
  }, [negocioId])

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto py-8">
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-10 w-10 border-3 border-primary border-t-transparent"></div>
        </div>
      </div>
    )
  }

  const saudeClass = data.lucroMes >= 0 ? 'text-green-600 bg-green-50 border-green-200' : 'text-red-600 bg-red-50 border-red-200'
  const saudeLabel = data.lucroMes >= 0 ? 'Saudável' : 'Atenção'
  const saudeIcon = data.lucroMes >= 0 ? (
    <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" /></svg>
  ) : (
    <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" /></svg>
  )

  return (
    <main className="max-w-7xl mx-auto py-4 px-4 sm:px-6 lg:px-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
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

      <div className="mb-6 p-4 rounded-xl border flex items-center justify-between gap-4 flex-wrap"
        style={{ backgroundColor: data.lucroMes >= 0 ? '#f0fdf4' : '#fef2f2', borderColor: data.lucroMes >= 0 ? '#bbf7d0' : '#fecaca' }}
      >
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-lg" style={{ backgroundColor: data.lucroMes >= 0 ? '#dcfce7' : '#fee2e2' }}>
            {saudeIcon}
          </div>
          <div>
            <p className="text-sm font-medium" style={{ color: data.lucroMes >= 0 ? '#166534' : '#991b1b' }}>
              Saúde Financeira do Mês: <span className="font-bold">{saudeLabel}</span>
            </p>
            <p className="text-xs" style={{ color: data.lucroMes >= 0 ? '#15803d' : '#b91c1c' }}>
              Lucro líquido: {formatBRL(data.lucroMes)} | Margem: {data.margemMes.toFixed(1)}%
            </p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-2xl font-bold" style={{ color: data.lucroMes >= 0 ? '#166534' : '#991b1b' }}>
            {formatBRL(data.lucroMes)}
          </p>
          <p className="text-xs text-gray-500">Lucro Líquido (Vendas - Custos - Compras)</p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <DashboardCard
          title="Faturamento do Mês"
          value={formatBRL(data.totalRevenue)}
          subtitle="Total de vendas realizadas"
          icon={<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>}
          className="border-l-4 border-primary"
        />
        <DashboardCard
          title="Custos de Produção"
          value={formatBRL(data.totalCost)}
          subtitle="Custo dos insumos nas vendas"
          icon={<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" /></svg>}
          className="border-l-4 border-amber-500"
        />
        <DashboardCard
          title="Compras de Insumos"
          value={formatBRL(data.totalCompras)}
          subtitle="Gastos com reposição no mês"
          icon={<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" /></svg>}
          className="border-l-4 border-blue-500"
        />
        <DashboardCard
          title="Vendas de Hoje"
          value={formatBRL(data.todaySales)}
          subtitle="Faturamento do dia"
          icon={<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>}
          className="border-l-4 border-accent"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-8">
        <DashboardCard
          title="Parcelas Pendentes"
          value={data.pendingParcels.toString()}
          unit="un"
          subtitle="A receber"
          icon={<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>}
          className="border-l-4 border-purple-500"
        />
        <DashboardCard
          title="Clientes Cadastrados"
          value={data.activeClients.toString()}
          unit="clientes"
          subtitle="Base de clientes ativa"
          icon={<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" /></svg>}
          className="border-l-4 border-green-500"
        />
        <DashboardCard
          title="Insumos Cadastrados"
          value={data.totalInsumos.toString()}
          unit="itens"
          subtitle="Catálogo de materiais"
          icon={<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" /></svg>}
          className="border-l-4 border-gray-500"
        />
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
        <h2 className="text-lg font-bold text-secondary mb-4">Evolução dos Últimos 6 Meses</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-gray-200">
                <th className="pb-3 font-medium text-gray-600">Mês</th>
                <th className="pb-3 font-medium text-gray-600 text-right">Vendas</th>
                <th className="pb-3 font-medium text-gray-600 text-right">Custos</th>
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
                  <td className="py-3 text-right text-gray-600">{formatBRL(m.custos)}</td>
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
    </main>
  )
}