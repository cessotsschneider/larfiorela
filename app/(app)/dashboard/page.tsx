'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabaseClient'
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

async function queryDashboardData() {
  const [vendasRes, pendingRes, clientsRes, insumosRes] = await Promise.all([
    supabase.from('vendas').select('valor_total, valor_custo, data_venda'),
    supabase
      .from('parcelas')
      .select('id', { count: 'exact', head: true })
      .neq('status', 'pago'),
    supabase.from('clientes').select('id', { count: 'exact', head: true }),
    supabase.from('insumos').select('id', { count: 'exact', head: true }),
  ])

  const firstError =
    vendasRes.error || pendingRes.error || clientsRes.error || insumosRes.error
  if (firstError) {
    return {
      error: formatSupabaseError('Erro ao buscar métricas do dashboard', firstError),
      data: null,
    }
  }

  const vendas = (vendasRes.data || []) as VendaResumoRow[]
  const todayISO = getLocalTodayISO()
  const totalRevenue = vendas.reduce(
    (sum, sale) => sum + (Number(sale.valor_total) || 0),
    0
  )
  const totalCost = vendas.reduce(
    (sum, sale) => sum + (Number(sale.valor_custo) || 0),
    0
  )
  const todaySales = vendas.reduce((sum, sale) => {
    return toDateInputValue(sale.data_venda) === todayISO
      ? sum + (Number(sale.valor_total) || 0)
      : sum
  }, 0)

  return {
    error: '',
    data: {
      totalRevenue,
      totalProfit: totalRevenue - totalCost,
      todaySales,
      pendingParcels: pendingRes.count ?? 0,
      activeClients: clientsRes.count ?? 0,
      totalInsumos: insumosRes.count ?? 0,
    },
  }
}

export default function DashboardPage() {
  const [loading, setLoading] = useState(true)
  const [feedbackError, setFeedbackError] = useState('')
  const [data, setData] = useState({
    totalRevenue: 0,
    totalProfit: 0,
    todaySales: 0,
    pendingParcels: 0,
    activeClients: 0,
    totalInsumos: 0,
  })

  useEffect(() => {
    let active = true
    queryDashboardData().then((res) => {
      if (!active) return
      if (res.error) {
        setFeedbackError(res.error)
      } else if (res.data) {
        setFeedbackError('')
        setData(res.data)
      }
      setLoading(false)
    })
    return () => {
      active = false
    }
  }, [])

  if (loading) {
    return <div className="text-center py-8">Carregando métricas...</div>
  }

  return (
    <main className="max-w-7xl mx-auto py-4">
      <h1 className="text-2xl font-bold text-secondary mb-6">Dashboard</h1>

      {feedbackError && (
        <div className="mb-4 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
          {feedbackError}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        <DashboardCard
          title="Faturamento Total"
          value={formatBRL(data.totalRevenue)}
          className="border-l-4 border-l-primary"
        />
        <DashboardCard
          title="Lucro Total"
          value={formatBRL(data.totalProfit)}
          className="border-l-4 border-l-green-500"
        />
        <DashboardCard
          title="Vendas de Hoje"
          value={formatBRL(data.todaySales)}
          className="border-l-4 border-l-accent"
        />
        <DashboardCard
          title="Parcelas Pendentes"
          value={data.pendingParcels}
          unit="un"
        />
        <DashboardCard
          title="Clientes Cadastrados"
          value={data.activeClients}
          unit="clientes"
        />
        <DashboardCard
          title="Insumos Cadastrados"
          value={data.totalInsumos}
          unit="itens"
        />
      </div>
    </main>
  )
}
