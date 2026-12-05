'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabaseClient'

export default function RelatoriosPage() {
  const [vendas, setVendas] = useState<any[]>([])
  const [insumos, setInsumos] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [resumo, setResumo] = useState({
    totalVendas: 0,
    totalLucro: 0,
    margemMedia: 0,
    vendasHoje: 0,
  })

  useEffect(() => {
    fetchRelatorios()
  }, [])

  const fetchRelatorios = async () => {
    const { data: vendasData } = await supabase
      .from('vendas')
      .select('*, clientes(nome)')
      .order('data_venda', { ascending: false })

    const { data: insumosData } = await supabase.from('insumos').select('*')

    if (vendasData) {
      setVendas(vendasData)

      const totalVendas = vendasData.reduce(
        (sum, v) => sum + parseFloat(v.valor_total.toString()),
        0
      )

      const today = new Date()
      const vendasHoje = vendasData.filter((v) => {
        const d = new Date(v.data_venda)
        return d.toDateString() === today.toDateString()
      }).length

      const totalCusto = vendasData.reduce(
        (sum, v) => sum + parseFloat((v.valor_custo || 0).toString()),
        0
      )
      const totalLucro = totalVendas - totalCusto
      const margemMedia = totalVendas > 0 ? (totalLucro / totalVendas) * 100 : 0

      setResumo({
        totalVendas,
        totalLucro,
        margemMedia,
        vendasHoje,
      })
    }

    if (insumosData) setInsumos(insumosData)
    setLoading(false)
  }

  if (loading) return <div className="text-center py-8">Carregando relatórios...</div>

  const hoje = new Date().toDateString()
  const vendasHoje = vendas.filter((v) => {
    return new Date(v.data_venda).toDateString() === hoje
  })

  return (
    <div className="max-w-7xl mx-auto py-8">
      <h1 className="text-2xl font-bold text-secondary mb-6">Relatórios</h1>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
        <div className="bg-white p-6 rounded-lg shadow border-l-4 border-primary">
          <p className="text-gray-600 text-sm font-medium">Total em Vendas</p>
          <p className="text-2xl font-bold text-secondary">R$ {resumo.totalVendas.toFixed(2)}</p>
        </div>
        <div className="bg-white p-6 rounded-lg shadow border-l-4 border-accent">
          <p className="text-gray-600 text-sm font-medium">Total de Lucro</p>
          <p className="text-2xl font-bold text-secondary">R$ {resumo.totalLucro.toFixed(2)}</p>
        </div>
        <div className="bg-white p-6 rounded-lg shadow border-l-4 border-green-500">
          <p className="text-gray-600 text-sm font-medium">Margem Média</p>
          <p className="text-2xl font-bold text-secondary">{resumo.margemMedia.toFixed(1)}%</p>
        </div>
        <div className="bg-white p-6 rounded-lg shadow border-l-4 border-gray-500">
          <p className="text-gray-600 text-sm font-medium">Vendas Hoje</p>
          <p className="text-2xl font-bold text-secondary">{resumo.vendasHoje}</p>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow overflow-hidden">
        <div className="p-4 border-b border-gray-100">
          <h2 className="text-lg font-bold text-secondary">Últimas Vendas</h2>
        </div>
        <table className="w-full text-left">
          <thead className="bg-gray-100">
            <tr>
              <th className="p-4">Cliente</th>
              <th className="p-4">Valor</th>
              <th className="p-4">Data</th>
              <th className="p-4">Método</th>
            </tr>
          </thead>
          <tbody>
            {vendas.slice(0, 10).map((venda) => (
              <tr key={venda.id} className="border-b hover:bg-gray-50">
                <td className="p-4">{venda.clientes?.nome || '-'}</td>
                <td className="p-4">R$ {parseFloat(venda.valor_total.toString()).toFixed(2)}</td>
                <td className="p-4">{new Date(venda.data_venda).toLocaleDateString('pt-BR')}</td>
                <td className="p-4">
                  {venda.metodo_pagamento === 'parcela' ? 'Parcelado' : 'À vista'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-8 bg-white rounded-lg shadow overflow-hidden">
        <div className="p-4 border-b border-gray-100">
          <h2 className="text-lg font-bold text-secondary">Insumos em Baixo Estoque</h2>
        </div>
        <table className="w-full text-left">
          <thead className="bg-gray-100">
            <tr>
              <th className="p-4">Nome</th>
              <th className="p-4">Atual</th>
              <th className="p-4">Mínimo</th>
              <th className="p-4">Status</th>
            </tr>
          </thead>
          <tbody>
            {insumos
              .filter((i: any) => i.estoque_atual <= i.estoque_minimo)
              .slice(0, 10)
              .map((insumo) => (
                <tr key={insumo.id} className="border-b hover:bg-red-50">
                  <td className="p-4">{insumo.nome}</td>
                  <td className="p-4">{insumo.estoque_atual}</td>
                  <td className="p-4">{insumo.estoque_minimo}</td>
                  <td className="p-4 text-red-500 font-medium">Baixo estoque</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}