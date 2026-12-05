'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabaseClient'
import {
  formatBRL,
  formatDateBR,
  formatSupabaseError,
  getLocalTodayISO,
  toDateInputValue,
} from '@/lib/format'

interface VendaRelatorio {
  id: string
  valor_total: number | string
  valor_custo: number | string | null
  metodo_pagamento: 'a_vista' | 'parcela'
  data_venda: string
  clientes: { nome: string } | { nome: string }[] | null
}

interface InsumoRelatorio {
  id: string
  nome: string
  estoque_atual: number
  estoque_minimo: number
  unidade_medida: string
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

function getClienteNome(
  clientes: { nome: string } | { nome: string }[] | null | undefined
): string {
  if (!clientes) return '-'
  return Array.isArray(clientes) ? clientes[0]?.nome || '-' : clientes.nome || '-'
}

async function queryRelatoriosData() {
  const [vendasRes, insumosRes, parcelasRes] = await Promise.all([
    supabase
      .from('vendas')
      .select('id, valor_total, valor_custo, metodo_pagamento, data_venda, clientes(nome)')
      .order('data_venda', { ascending: false }),
    supabase
      .from('insumos')
      .select('id, nome, estoque_atual, estoque_minimo, unidade_medida')
      .order('nome'),
    supabase
      .from('parcelas')
      .select('id, numero_parcela, total_parcelas, valor, data_vencimento, status, vendas(clientes(nome))')
      .neq('status', 'pago')
      .order('data_vencimento', { ascending: true }),
  ])

  const firstError = vendasRes.error || insumosRes.error || parcelasRes.error
  if (firstError) {
    return {
      error: formatSupabaseError('Erro ao carregar dados de relatórios', firstError),
      vendas: [],
      insumos: [],
      parcelas: [],
      resumo: { totalVendas: 0, totalLucro: 0, margemMedia: 0, vendasHoje: 0 },
    }
  }

  const vendasData = (vendasRes.data || []) as VendaRelatorio[]
  const insumosData = (insumosRes.data || []) as InsumoRelatorio[]
  const parcelasData = (parcelasRes.data || []) as ParcelaPendente[]

  const todayISO = getLocalTodayISO()
  const totalVendas = vendasData.reduce(
    (sum, v) => sum + (Number(v.valor_total) || 0),
    0
  )
  const totalCusto = vendasData.reduce(
    (sum, v) => sum + (Number(v.valor_custo) || 0),
    0
  )
  const vendasHoje = vendasData.filter(
    (v) => toDateInputValue(v.data_venda) === todayISO
  ).length
  const totalLucro = totalVendas - totalCusto
  const margemMedia = totalVendas > 0 ? (totalLucro / totalVendas) * 100 : 0

  return {
    error: '',
    vendas: vendasData,
    insumos: insumosData,
    parcelas: parcelasData,
    resumo: { totalVendas, totalLucro, margemMedia, vendasHoje },
  }
}

export default function RelatoriosPage() {
  const [vendas, setVendas] = useState<VendaRelatorio[]>([])
  const [insumos, setInsumos] = useState<InsumoRelatorio[]>([])
  const [parcelasPendentes, setParcelasPendentes] = useState<ParcelaPendente[]>([])
  const [loading, setLoading] = useState(true)
  const [feedbackError, setFeedbackError] = useState('')
  const [resumo, setResumo] = useState({
    totalVendas: 0,
    totalLucro: 0,
    margemMedia: 0,
    vendasHoje: 0,
  })

  useEffect(() => {
    let active = true
    queryRelatoriosData().then((res) => {
      if (!active) return
      if (res.error) {
        setFeedbackError(res.error)
      } else {
        setFeedbackError('')
        setVendas(res.vendas)
        setInsumos(res.insumos)
        setParcelasPendentes(res.parcelas)
        setResumo(res.resumo)
      }
      setLoading(false)
    })
    return () => {
      active = false
    }
  }, [])

  if (loading) return <div className="text-center py-8">Carregando relatórios...</div>

  const insumosBaixoEstoque = insumos.filter(
    (i) => Number(i.estoque_atual) <= Number(i.estoque_minimo)
  )
  const todayISO = getLocalTodayISO()

  return (
    <div className="max-w-7xl mx-auto py-4">
      <h1 className="text-2xl font-bold text-secondary mb-6">Relatórios</h1>

      {feedbackError && (
        <div className="mb-4 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
          {feedbackError}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
        <div className="bg-white p-6 rounded-lg shadow border-l-4 border-primary">
          <p className="text-gray-600 text-sm font-medium">Total em Vendas</p>
          <p className="text-2xl font-bold text-secondary">
            {formatBRL(resumo.totalVendas)}
          </p>
        </div>
        <div className="bg-white p-6 rounded-lg shadow border-l-4 border-accent">
          <p className="text-gray-600 text-sm font-medium">Total de Lucro</p>
          <p className="text-2xl font-bold text-secondary">
            {formatBRL(resumo.totalLucro)}
          </p>
        </div>
        <div className="bg-white p-6 rounded-lg shadow border-l-4 border-green-500">
          <p className="text-gray-600 text-sm font-medium">Margem Média</p>
          <p className="text-2xl font-bold text-secondary">
            {resumo.margemMedia.toFixed(1)}%
          </p>
        </div>
        <div className="bg-white p-6 rounded-lg shadow border-l-4 border-gray-500">
          <p className="text-gray-600 text-sm font-medium">Vendas Hoje</p>
          <p className="text-2xl font-bold text-secondary">{resumo.vendasHoje}</p>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow overflow-x-auto">
        <div className="p-4 border-b border-gray-100">
          <h2 className="text-lg font-bold text-secondary">Últimas Vendas</h2>
        </div>
        <table className="w-full text-left">
          <thead className="bg-gray-100">
            <tr>
              <th className="p-4">Cliente</th>
              <th className="p-4">Valor</th>
              <th className="p-4">Lucro</th>
              <th className="p-4">Data</th>
              <th className="p-4">Método</th>
            </tr>
          </thead>
          <tbody>
            {vendas.length === 0 ? (
              <tr>
                <td colSpan={5} className="p-6 text-center text-gray-500">
                  Nenhuma venda registrada.
                </td>
              </tr>
            ) : (
              vendas.slice(0, 10).map((venda) => {
                const total = Number(venda.valor_total) || 0
                const custo = Number(venda.valor_custo) || 0
                return (
                  <tr key={venda.id} className="border-b hover:bg-gray-50">
                    <td className="p-4">{getClienteNome(venda.clientes)}</td>
                    <td className="p-4">{formatBRL(total)}</td>
                    <td className="p-4 text-green-700 font-medium">
                      {formatBRL(total - custo)}
                    </td>
                    <td className="p-4">{formatDateBR(venda.data_venda)}</td>
                    <td className="p-4">
                      {venda.metodo_pagamento === 'parcela' ? 'Parcelado' : 'À vista'}
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-8 bg-white rounded-lg shadow overflow-x-auto">
        <div className="p-4 border-b border-gray-100">
          <h2 className="text-lg font-bold text-secondary">
            Parcelas a Receber ({parcelasPendentes.length})
          </h2>
        </div>
        <table className="w-full text-left">
          <thead className="bg-gray-100">
            <tr>
              <th className="p-4">Cliente</th>
              <th className="p-4">Parcela</th>
              <th className="p-4">Valor</th>
              <th className="p-4">Vencimento</th>
              <th className="p-4">Status</th>
            </tr>
          </thead>
          <tbody>
            {parcelasPendentes.length === 0 ? (
              <tr>
                <td colSpan={5} className="p-6 text-center text-gray-500">
                  Nenhuma parcela pendente.
                </td>
              </tr>
            ) : (
              parcelasPendentes.slice(0, 15).map((parcela) => {
                const vencida = toDateInputValue(parcela.data_vencimento) < todayISO
                const vendaInfo = Array.isArray(parcela.vendas)
                  ? parcela.vendas[0]
                  : parcela.vendas
                return (
                  <tr key={parcela.id} className="border-b hover:bg-gray-50">
                    <td className="p-4">{getClienteNome(vendaInfo?.clientes)}</td>
                    <td className="p-4">
                      {parcela.numero_parcela}/{parcela.total_parcelas}
                    </td>
                    <td className="p-4">{formatBRL(parcela.valor)}</td>
                    <td className="p-4">{formatDateBR(parcela.data_vencimento)}</td>
                    <td className="p-4">
                      <span
                        className={`px-2 py-0.5 rounded text-xs font-medium ${
                          vencida
                            ? 'bg-red-100 text-red-700'
                            : 'bg-yellow-100 text-yellow-800'
                        }`}
                      >
                        {vencida ? 'Atrasada' : 'Pendente'}
                      </span>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-8 bg-white rounded-lg shadow overflow-x-auto">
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
            {insumosBaixoEstoque.length === 0 ? (
              <tr>
                <td colSpan={4} className="p-6 text-center text-gray-500">
                  Todos os insumos estão acima do estoque mínimo.
                </td>
              </tr>
            ) : (
              insumosBaixoEstoque.slice(0, 10).map((insumo) => (
                <tr key={insumo.id} className="border-b hover:bg-red-50">
                  <td className="p-4">{insumo.nome}</td>
                  <td className="p-4">
                    {insumo.estoque_atual} {insumo.unidade_medida}
                  </td>
                  <td className="p-4">
                    {insumo.estoque_minimo} {insumo.unidade_medida}
                  </td>
                  <td className="p-4 text-red-600 font-medium">Baixo estoque</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
