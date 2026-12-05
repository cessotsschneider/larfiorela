'use client'

import { useAuth } from '@/lib/auth'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabaseClient'
import DashboardCard from './DashboardCard'

export default function DashboardPage() {
  const { isAuthenticated, loading } = useAuth()
  const [data, setData] = useState({
    totalRevenue: 0,
    todaySales: 0,
    pendingParcels: 0,
    activeClients: 0,
    totalInsumos: 0
  })

  useEffect(() => {
    if (isAuthenticated) {
      fetchDashboardData()
    }
  }, [isAuthenticated])

  const fetchDashboardData = async () => {
    try {
      const { data } = await supabase
        .from('vendas')
        .select('valor_total, data_venda')
        .order('data_venda', { ascending: false })
        .limit(10)

      const today = new Date()
      const totalRevenue = data?.reduce((sum, sale) => sum + parseFloat(sale.valor_total.toString()), 0) ?? 0
      const todaySales = data?.reduce((sum, sale) => {
        const saleDate = new Date(sale.data_venda)
        return sum + (saleDate.toDateString() === today.toDateString() ? parseFloat(sale.valor_total.toString()) : 0)
      }, 0)

      const { data: pending } = await supabase
        .from('parcelas')
        .select('id')
        .eq('status', 'pendente')
        .limit(10)

      const activeClients = await supabase
        .from('clientes')
        .select('id')
        .limit(10)

      const totalInsumos = await supabase
        .from('insumos')
        .select('id')
        .limit(10)

      setData({
        totalRevenue: parseFloat(totalRevenue.toFixed(2)),
        todaySales: parseFloat(todaySales.toFixed(2)),
        pendingParcels: pending?.length ?? 0,
        activeClients: activeClients.data?.length ?? 0,
        totalInsumos: totalInsumos.data?.length ?? 0
      })
    } catch (error) {
      console.error('Erro ao buscar dados do dashboard:', error)
    }
  }

  if (loading) {
    return <div className="text-center py-8">Carregando métricas...</div>
  }

  if (!isAuthenticated) {
    return <div className="text-center py-8">Por favor, faça login</div>
  }

  return (
    <main className="flex flex-col items-center justify-center min-h-screen">
      <div className="w-full max-w-4xl">
        <h1 className="text-3xl font-bold text-secondary mb-6 text-center">
          Dashboard
        </h1>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <DashboardCard
            title="Lucro Total"
            value={data.totalRevenue}
            unit="R$"
            className="bg-primary/20"
          />
          <DashboardCard
            title="Vendas de Hoje"
            value={data.todaySales}
            unit="R$"
            className="bg-primary/20"
          />
          <DashboardCard
            title="Parcelas Pendentes"
            value={data.pendingParcels}
            unit="un"
            className="bg-primary/20"
          />
          <DashboardCard
            title="Clientes Ativos"
            value={data.activeClients}
            unit="pessoas"
            className="bg-primary/20"
          />
          <DashboardCard
            title="Insumos em Estoque"
            value={data.totalInsumos}
            unit="itens"
            className="bg-primary/20"
          />
        </div>
      </div>
    </main>
  )
}