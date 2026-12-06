'use client'

import { useState, useEffect, useCallback } from 'react'
import { supabase } from '@/lib/supabaseClient'
import { useAuth } from '@/lib/auth'
import { useSearchParams } from 'next/navigation'
import {
  formatBRL,
  formatDateBR,
  formatSupabaseError,
  getLocalTodayISO,
  toDateInputValue,
} from '@/lib/format'

interface ClienteOption {
  id: string
  nome: string
}

interface Parcela {
  id: string
  venda_id: string
  numero_parcela: number
  total_parcelas: number
  valor: number
  data_vencimento: string
  status: 'pendente' | 'pago' | 'atrasado'
  data_pagamento?: string | null
}

interface VendaQueryRow {
  id: string
  cliente_id: string
  valor_total: number | string
  metodo_pagamento: 'a_vista' | 'parcela'
  data_venda: string
  data_entrega_prevista: string | null
  status: 'a_fazer' | 'produzindo' | 'produzido' | 'entregue'
  observacoes: string | null
  clientes: { nome: string } | { nome: string }[] | null
}

interface Venda {
  id: string
  cliente_id: string
  cliente_nome: string
  valor_total: number
  metodo_pagamento: 'a_vista' | 'parcela'
  data_venda: string
  data_entrega_prevista: string | null
  status: 'a_fazer' | 'produzindo' | 'produzido' | 'entregue'
  observacoes: string
  parcelas: Parcela[]
  parcelas_count: number
  parcelas_pagas: number
}

interface ParcelaFormItem {
  valor: number
  data_vencimento: string
  status: 'pendente' | 'pago' | 'atrasado'
  data_pagamento?: string | null
}

function addMonthsToISO(isoDate: string, monthsToAdd: number): string {
  const base = isoDate ? toDateInputValue(isoDate) : getLocalTodayISO()
  const [y, m, d] = base.split('-').map(Number)
  const dt = new Date(y, m - 1 + monthsToAdd, d)
  const year = dt.getFullYear()
  const month = String(dt.getMonth() + 1).padStart(2, '0')
  const day = String(dt.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

async function queryVendasData(negocioId: string) {
  const [clientesRes, vendasRes] = await Promise.all([
    supabase.from('clientes').select('id, nome').eq('negocio_id', negocioId).order('nome'),
    supabase
      .from('vendas')
      .select('id, cliente_id, valor_total, metodo_pagamento, data_venda, data_entrega_prevista, status, observacoes, clientes(nome)')
      .eq('negocio_id', negocioId)
      .order('data_venda', { ascending: false }),
  ])

  const firstError = clientesRes.error || vendasRes.error
  if (firstError) {
    return {
      error: formatSupabaseError('Erro ao carregar vendas ou clientes', firstError),
      clientes: [],
      vendas: [],
    }
  }

  const clientesList = (clientesRes.data || []) as ClienteOption[]
  const vendasRows = (vendasRes.data || []) as VendaQueryRow[]
  if (vendasRows.length === 0) {
    return { error: '', clientes: clientesList, vendas: [] as Venda[] }
  }

  const vendaIds = vendasRows.map((v) => v.id)
  const { data: parcelasData, error: parcelasError } = await supabase
    .from('parcelas')
    .select('*')
    .eq('negocio_id', negocioId)
    .in('venda_id', vendaIds)
    .order('numero_parcela', { ascending: true })

  const parcelasList = (parcelasData || []) as Parcela[]
  const vendasCompletas: Venda[] = vendasRows.map((v) => {
    const clienteNome = Array.isArray(v.clientes)
      ? v.clientes[0]?.nome
      : v.clientes?.nome
    const vp = parcelasList.filter((p) => p.venda_id === v.id)
    return {
      id: v.id,
      cliente_id: v.cliente_id,
      cliente_nome: clienteNome || 'Desconhecido',
      valor_total: Number(v.valor_total) || 0,
      metodo_pagamento: v.metodo_pagamento,
      data_venda: v.data_venda,
      data_entrega_prevista: v.data_entrega_prevista || null,
      status: v.status || 'a_fazer',
      observacoes: v.observacoes || '',
      parcelas: vp,
      parcelas_count: vp.length,
      parcelas_pagas: vp.filter((p) => p.status === 'pago').length,
    }
  })

  return {
    error: parcelasError ? 'Erro ao carregar parcelas.' : '',
    clientes: clientesList,
    vendas: vendasCompletas,
  }
}

export default function VendasPage() {
  const { negocioId } = useAuth()
  const searchParams = useSearchParams()
  const [vendas, setVendas] = useState<Venda[]>([])
  const [clientes, setClientes] = useState<ClienteOption[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [feedbackError, setFeedbackError] = useState('')
  const [openForm, setOpenForm] = useState(false)
  const [editing, setEditing] = useState(false)
  const [currentVenda, setCurrentVenda] = useState<Venda | null>(null)
  const [parcelasModalVenda, setParcelasModalVenda] = useState<Venda | null>(null)

  const [formData, setFormData] = useState({
    cliente_id: '',
    valor_total: '',
    metodo_pagamento: 'a_vista' as 'a_vista' | 'parcela',
    data_venda: getLocalTodayISO(),
    data_entrega_prevista: '',
    status: 'a_fazer' as 'a_fazer' | 'produzindo' | 'produzido' | 'entregue',
    observacoes: '',
    qtd_parcelas: 1,
    data_primeira_parcela: getLocalTodayISO(),
    parcelas: [] as ParcelaFormItem[],
  })

  const loadData = useCallback(async () => {
    if (!negocioId) return
    const res = await queryVendasData(negocioId)
    if (res.error) {
      setFeedbackError(res.error)
    } else {
      setFeedbackError('')
    }
    setClientes(res.clientes)
    setVendas(res.vendas)
    setParcelasModalVenda((prev) =>
      prev ? res.vendas.find((v) => v.id === prev.id) || null : null
    )
    setLoading(false)
  }, [negocioId])

  useEffect(() => {
    if (negocioId) {
      loadData()
    }
  }, [negocioId, loadData])

  useEffect(() => {
    const clienteId = searchParams.get('cliente_id')
    const novoCliente = searchParams.get('novo_cliente')
    if (clienteId || novoCliente) {
      const targetId = clienteId || novoCliente
      const cliente = clientes.find((c) => c.id === targetId)
      if (cliente) {
        handleOpenForm()
        setFormData((prev) => ({ ...prev, cliente_id: cliente.id }))
      }
    }
  }, [searchParams, clientes])

  // Auto-gerar parcelas quando mudar qtd_parcelas, valor_total ou data_primeira_parcela
  useEffect(() => {
    if (formData.metodo_pagamento === 'parcela' && formData.valor_total && formData.qtd_parcelas > 0) {
      const valorTotal = parseFloat(formData.valor_total) || 0
      const qtd = formData.qtd_parcelas
      const valorParcela = parseFloat((valorTotal / qtd).toFixed(2))

      const novasParcelas: ParcelaFormItem[] = []
      for (let i = 0; i < qtd; i++) {
        novasParcelas.push({
          valor: valorParcela,
          data_vencimento: addMonthsToISO(formData.data_primeira_parcela, i),
          status: 'pendente',
          data_pagamento: null,
        })
      }
      setFormData((prev) => ({ ...prev, parcelas: novasParcelas }))
    }
  }, [formData.metodo_pagamento, formData.valor_total, formData.qtd_parcelas, formData.data_primeira_parcela])

  const handleOpenForm = () => {
    setFeedbackError('')
    setEditing(false)
    setCurrentVenda(null)
    setFormData({
      cliente_id: '',
      valor_total: '',
      metodo_pagamento: 'a_vista',
      data_venda: getLocalTodayISO(),
      data_entrega_prevista: '',
      status: 'a_fazer',
      observacoes: '',
      qtd_parcelas: 1,
      data_primeira_parcela: getLocalTodayISO(),
      parcelas: [],
    })
    setOpenForm(true)
  }

  const handleEdit = (venda: Venda) => {
    setFeedbackError('')
    setEditing(true)
    setCurrentVenda(venda)
    setFormData({
      cliente_id: venda.cliente_id,
      valor_total: venda.valor_total.toString(),
      metodo_pagamento: venda.metodo_pagamento,
      data_venda: toDateInputValue(venda.data_venda),
      data_entrega_prevista: venda.data_entrega_prevista || '',
      status: venda.status,
      observacoes: venda.observacoes,
      qtd_parcelas: venda.parcelas_count,
      data_primeira_parcela: venda.parcelas.length > 0 ? toDateInputValue(venda.parcelas[0].data_vencimento) : getLocalTodayISO(),
      parcelas: venda.parcelas.map((p) => ({
        valor: Number(p.valor) || 0,
        data_vencimento: toDateInputValue(p.data_vencimento),
        status: p.status,
        data_pagamento: p.data_pagamento,
      })),
    })
    setOpenForm(true)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setFeedbackError('')

    if (formData.metodo_pagamento === 'parcela') {
      if (!formData.qtd_parcelas || formData.qtd_parcelas < 1) {
        setFeedbackError('Informe a quantidade de parcelas.')
        return
      }
      if (formData.qtd_parcelas > 100) {
        setSaving(false)
        setFeedbackError('Quantidade máxima de 100 parcelas.')
        return
      }
      if (!formData.data_primeira_parcela) {
        setFeedbackError('Informe a data da primeira parcela.')
        return
      }
      if (formData.parcelas.some((p) => !p.data_vencimento)) {
        setFeedbackError('Informe a data de vencimento de todas as parcelas.')
        return
      }
    }

    setSaving(true)

    const vendaData = {
      cliente_id: formData.cliente_id,
      valor_total: parseFloat(formData.valor_total) || 0,
      metodo_pagamento: formData.metodo_pagamento,
      data_venda: formData.data_venda,
      data_entrega_prevista: formData.data_entrega_prevista || null,
      status: formData.status,
      observacoes: formData.observacoes,
      negocio_id: negocioId,
      updated_at: new Date().toISOString(),
    }

    let vendaId = currentVenda?.id

    if (editing && vendaId) {
      const { error } = await supabase.from('vendas').update(vendaData).eq('id', vendaId)
      if (error) {
        setSaving(false)
        setFeedbackError('Erro ao atualizar venda: ' + error.message)
        return
      }
    } else {
      const { data, error } = await supabase
        .from('vendas')
        .insert([vendaData])
        .select('id')
      if (error) {
        setSaving(false)
        setFeedbackError('Erro ao registrar venda: ' + error.message)
        return
      }
      vendaId = data?.[0]?.id
    }

    if (vendaId) {
      await supabase.from('parcelas').delete().eq('venda_id', vendaId)
      if (formData.metodo_pagamento === 'parcela' && formData.parcelas.length > 0) {
        const parcelasInsert = formData.parcelas.map((p, i) => ({
          venda_id: vendaId,
          numero_parcela: i + 1,
          total_parcelas: formData.parcelas.length,
          valor: p.valor,
          data_vencimento: p.data_vencimento,
          status: p.status || 'pendente',
          data_pagamento: p.status === 'pago' ? (p.data_pagamento || new Date().toISOString()) : null,
          negocio_id: negocioId,
        }))
        const { error: parcelasError } = await supabase
          .from('parcelas')
          .insert(parcelasInsert)
        if (parcelasError) {
          setSaving(false)
          setFeedbackError('Venda salva, mas erro ao gravar parcelas: ' + parcelasError.message)
          return
        }
      } else if (formData.metodo_pagamento === 'a_vista') {
        // À vista: cria uma única parcela já quitada (paga) na data da venda
        const { error: parcelaError } = await supabase.from('parcelas').insert({
          venda_id: vendaId,
          numero_parcela: 1,
          total_parcelas: 1,
          valor: parseFloat(formData.valor_total) || 0,
          data_vencimento: formData.data_venda,
          status: 'pago',
          data_pagamento: new Date().toISOString(),
          negocio_id: negocioId,
        })
        if (parcelaError) {
          setSaving(false)
          setFeedbackError('Venda salva, mas erro ao gravar parcela: ' + parcelaError.message)
          return
        }
      }
    }

    setSaving(false)
    setOpenForm(false)
    await loadData()
  }

  const handleToggleParcelaStatus = async (parcela: Parcela) => {
    const novoStatus = parcela.status === 'pago' ? 'pendente' : 'pago'
    const { error } = await supabase
      .from('parcelas')
      .update({
        status: novoStatus,
        data_pagamento: novoStatus === 'pago' ? new Date().toISOString() : null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', parcela.id)

    if (error) {
      setFeedbackError('Erro ao atualizar parcela: ' + error.message)
      return
    }
    await loadData()
  }

  const handleUpdateVendaStatus = async (vendaId: string, novoStatus: 'a_fazer' | 'produzindo' | 'produzido' | 'entregue') => {
    const { error } = await supabase.from('vendas').update({ status: novoStatus, updated_at: new Date().toISOString() }).eq('id', vendaId)

    if (error) {
      setFeedbackError('Erro ao atualizar status da venda: ' + error.message)
      return
    }
    await loadData()
  }

  const handleDelete = async (id: string) => {
    if (!window.confirm('Deseja realmente excluir esta venda?')) return
    setFeedbackError('')
    await supabase.from('parcelas').delete().eq('venda_id', id)
    const { error } = await supabase.from('vendas').delete().eq('id', id)
    if (error) {
      setFeedbackError('Erro ao excluir venda: ' + error.message)
      return
    }
    await loadData()
  }

  if (loading) return <div className="min-h-screen flex items-center justify-center bg-gray-50">Carregando...</div>

  return (
    <div className="min-h-screen bg-gray-50 py-6 px-4 sm:px-6 lg:px-8">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-secondary">Vendas</h1>
          <p className="text-sm text-gray-500 mt-0.5">Gerencie suas vendas e parcelas</p>
        </div>
        <button
          type="button"
          onClick={handleOpenForm}
          className="bg-primary text-white px-5 py-2.5 rounded-lg hover:bg-secondary transition cursor-pointer font-medium flex items-center justify-center gap-2 whitespace-nowrap"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
          Nova Venda
        </button>
      </div>

      {feedbackError && (
        <div className="mb-6 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm" role="alert">
          {feedbackError}
        </div>
      )}

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                <th className="p-4 text-xs font-semibold text-gray-600 uppercase tracking-wider">Cliente</th>
                <th className="p-4 text-xs font-semibold text-gray-600 uppercase tracking-wider hidden md:table-cell">Valor Total</th>
                <th className="p-4 text-xs font-semibold text-gray-600 uppercase tracking-wider hidden lg:table-cell">Pagamento</th>
                <th className="p-4 text-xs font-semibold text-gray-600 uppercase tracking-wider">Data Venda</th>
                <th className="p-4 text-xs font-semibold text-gray-600 uppercase tracking-wider hidden lg:table-cell">Entrega Prevista</th>
                <th className="p-4 text-xs font-semibold text-gray-600 uppercase tracking-wider hidden lg:table-cell">Status</th>
                <th className="p-4 text-xs font-semibold text-gray-600 uppercase tracking-wider">Parcelas</th>
                <th className="p-4 text-xs font-semibold text-gray-600 uppercase tracking-wider text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {vendas.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-gray-500">
                    Nenhuma venda registrada ainda.
                  </td>
                </tr>
              ) : (
                vendas.map((venda) => (
                  <tr key={venda.id} className="border-b border-gray-100 hover:bg-gray-50 transition-colors">
                    <td className="p-4 font-medium text-secondary">{venda.cliente_nome}</td>
                    <td className="p-4 text-secondary hidden md:table-cell">{formatBRL(venda.valor_total)}</td>
                    <td className="p-4 hidden lg:table-cell">
                      {venda.metodo_pagamento === 'parcela' ? 'Parcelado' : 'À vista'}
                    </td>
                    <td className="p-4 text-gray-600">{formatDateBR(venda.data_venda)}</td>
                    <td className="p-4 hidden lg:table-cell text-gray-600">
                      {venda.data_entrega_prevista ? formatDateBR(venda.data_entrega_prevista) : '-'}
                    </td>
                    <td className="p-4 hidden lg:table-cell">
                      <select
                        value={venda.status}
                        onChange={(e) => handleUpdateVendaStatus(venda.id, e.target.value as 'a_fazer' | 'produzindo' | 'produzido' | 'entregue')}
                        className="w-full border border-gray-300 rounded text-xs py-1 px-2 focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer"
                      >
                        <option value="a_fazer">A Fazer</option>
                        <option value="produzindo">Produzindo</option>
                        <option value="produzido">Produzido</option>
                        <option value="entregue">Entregue</option>
                      </select>
                    </td>
                    <td className="p-4">
                      {venda.metodo_pagamento === 'parcela' ? (
                        <button
                          type="button"
                          onClick={() => setParcelasModalVenda(venda)}
                          className="text-primary hover:underline text-sm font-medium cursor-pointer flex items-center gap-1"
                        >
                          {venda.parcelas_pagas}/{venda.parcelas_count} pagas
                        </button>
                      ) : (
                        <span className="text-xs text-green-700 bg-green-100 px-2 py-0.5 rounded">Quitada</span>
                      )}
                    </td>
                    <td className="p-4 flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => handleEdit(venda)}
                        className="px-3 py-1.5 text-xs font-medium text-secondary bg-gray-100 rounded-lg hover:bg-gray-200 transition cursor-pointer whitespace-nowrap"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(venda.id)}
                        className="px-3 py-1.5 text-xs font-medium text-red-600 bg-red-50 rounded-lg hover:bg-red-100 transition cursor-pointer whitespace-nowrap"
                      >
                        Excluir
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {openForm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setOpenForm(false)} role="dialog" aria-modal="true" aria-labelledby="venda-form-title">
          <div className="bg-white text-secondary p-6 rounded-xl w-full max-w-md max-h-[90vh] overflow-y-auto shadow-xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 id="venda-form-title" className="text-xl font-bold">{editing ? 'Editar Venda' : 'Nova Venda'}</h2>
              <button
                type="button"
                onClick={() => setOpenForm(false)}
                className="text-gray-400 hover:text-gray-600 text-2xl leading-none px-2 cursor-pointer"
                aria-label="Fechar"
              >
                ×
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label htmlFor="cliente_id" className="block text-sm font-medium mb-1">Cliente *</label>
                <select
                  id="cliente_id"
                  value={formData.cliente_id}
                  onChange={(e) => setFormData({ ...formData, cliente_id: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
                  required
                >
                  <option value="">Selecione um cliente</option>
                  {clientes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="valor_total" className="block text-sm font-medium mb-1">Valor Total (R$) *</label>
                  <input
                    id="valor_total"
                    type="number"
                    step="0.01"
                    min="0"
                    value={formData.valor_total}
                    onChange={(e) => setFormData({ ...formData, valor_total: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
                    required
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="metodo_pagamento" className="block text-sm font-medium mb-1">Pagamento</label>
                  <select
                    id="metodo_pagamento"
                    value={formData.metodo_pagamento}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        metodo_pagamento: e.target.value as 'a_vista' | 'parcela',
                        qtd_parcelas: e.target.value === 'parcela' ? (formData.qtd_parcelas || 1) : 1,
                      })
                    }
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
                  >
                    <option value="a_vista">À vista</option>
                    <option value="parcela">Parcelado</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="data_venda" className="block text-sm font-medium mb-1">Data da Venda *</label>
                  <input
                    id="data_venda"
                    type="date"
                    value={formData.data_venda}
                    onChange={(e) => setFormData({ ...formData, data_venda: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
                    required
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="data_entrega_prevista" className="block text-sm font-medium mb-1">Data Previsão Entrega</label>
                  <input
                    id="data_entrega_prevista"
                    type="date"
                    value={formData.data_entrega_prevista}
                    onChange={(e) => setFormData({ ...formData, data_entrega_prevista: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
                <div>
                  <label htmlFor="status" className="block text-sm font-medium mb-1">Status da Produção</label>
                  <select
                    id="status"
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value as 'a_fazer' | 'produzindo' | 'produzido' | 'entregue' })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
                  >
                    <option value="a_fazer">A Fazer</option>
                    <option value="produzindo">Produzindo</option>
                    <option value="produzido">Produzido</option>
                    <option value="entregue">Entregue</option>
                  </select>
                </div>
              </div>

              {formData.metodo_pagamento === 'parcela' && (
                <div className="border-t pt-4 mb-4">
                  <h3 className="text-sm font-bold text-secondary mb-3 flex items-center gap-2 uppercase tracking-wider">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" /></svg>
                    Configurar Parcelas
                  </h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="qtd_parcelas" className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-1">Quantidade de Parcelas *</label>
                      <input
                        id="qtd_parcelas"
                        type="number"
                        min="1"
                        max="100"
                        step="1"
                        value={formData.qtd_parcelas}
                        onChange={(e) => {
                          const val = Math.max(1, Math.min(100, parseInt(e.target.value) || 1))
                          setFormData({ ...formData, qtd_parcelas: val })
                        }}
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
                        required
                      />
                    </div>
                    <div>
                      <label htmlFor="data_primeira_parcela" className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-1">Data da Primeira Parcela *</label>
                      <input
                        id="data_primeira_parcela"
                        type="date"
                        value={formData.data_primeira_parcela}
                        onChange={(e) => setFormData({ ...formData, data_primeira_parcela: e.target.value })}
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
                        required
                      />
                    </div>
                  </div>

                  <div className="mt-4 border-t pt-4">
                    <p className="text-xs font-semibold text-gray-600 uppercase tracking-wider mb-2">
                      Parcelas Geradas ({formData.parcelas.length}) — Valor de Cada Parcela
                    </p>
                    <div className="space-y-2">
                      {formData.parcelas.map((p, i) => (
                        <div key={i} className="grid grid-cols-[1fr_1fr_auto] gap-2 items-center mb-2 border-b border-gray-100 pb-2">
                          <span className="text-xs font-medium text-gray-600 text-right w-8">
                            Parcela {i + 1}
                          </span>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={p.valor}
                            onChange={(e) => {
                              const novo = [...formData.parcelas]
                              novo[i] = { ...novo[i], valor: parseFloat(e.target.value) || 0 }
                              setFormData({ ...formData, parcelas: novo })
                            }}
                            className="border border-gray-300 rounded-lg px-2 py-1.5 text-sm font-mono"
                            placeholder="R$ 0,00"
                          />
                          <input
                            type="date"
                            value={p.data_vencimento}
                            onChange={(e) => {
                              const novo = [...formData.parcelas]
                              novo[i] = { ...novo[i], data_vencimento: e.target.value }
                              setFormData({ ...formData, parcelas: novo })
                            }}
                            className="border border-gray-300 rounded-lg px-2 py-1.5 text-sm"
                            required
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="observacoes" className="block text-sm font-medium mb-1">Observações</label>
                <textarea
                  id="observacoes"
                  value={formData.observacoes}
                  onChange={(e) => setFormData({ ...formData, observacoes: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
                  rows={2}
                />
              </div>

              <div className="flex justify-end gap-2 pt-4">
                <button
                  type="button"
                  onClick={() => setOpenForm(false)}
                  className="bg-gray-100 text-secondary px-5 py-2.5 rounded-lg hover:bg-gray-200 transition cursor-pointer font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="bg-primary text-white px-6 py-2.5 rounded-lg hover:bg-secondary transition disabled:opacity-50 cursor-pointer font-medium"
                >
                  {saving ? 'Salvando...' : 'Salvar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {parcelasModalVenda && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setParcelasModalVenda(null)} role="dialog" aria-modal="true" aria-labelledby="parcelas-modal-title">
          <div className="bg-white text-secondary p-6 rounded-xl w-full max-w-lg shadow-xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 id="parcelas-modal-title" className="text-xl font-bold">Parcelas — {parcelasModalVenda.cliente_nome}</h2>
              <button
                type="button"
                onClick={() => setParcelasModalVenda(null)}
                className="text-gray-400 hover:text-gray-600 text-2xl leading-none px-2 cursor-pointer"
                aria-label="Fechar"
              >
                ×
              </button>
            </div>
            <p className="text-sm text-gray-500 mb-4">
              Total da venda: {formatBRL(parcelasModalVenda.valor_total)} em{' '}
              {formatDateBR(parcelasModalVenda.data_venda)}
            </p>
            {parcelasModalVenda.data_entrega_prevista && (
              <p className="text-sm text-gray-500 mb-4">
                Previsão de entrega: {formatDateBR(parcelasModalVenda.data_entrega_prevista)}{' '}
                <span
                  className={`px-2 py-0.5 rounded text-xs font-medium ${
                    parcelasModalVenda.status === 'entregue'
                      ? 'bg-green-100 text-green-700'
                      : parcelasModalVenda.status === 'produzido'
                      ? 'bg-blue-100 text-blue-700'
                      : parcelasModalVenda.status === 'produzindo'
                      ? 'bg-amber-100 text-amber-700'
                      : 'bg-gray-100 text-gray-700'
                  }`}
                >
                  {parcelasModalVenda.status === 'a_fazer' ? 'A Fazer' : parcelasModalVenda.status === 'produzindo' ? 'Produzindo' : parcelasModalVenda.status === 'produzido' ? 'Produzido' : 'Entregue'}
                </span>
              </p>
            )}

            <div className="space-y-2 max-h-80 overflow-y-auto">
              {parcelasModalVenda.parcelas.map((parcela) => {
                const vencida =
                  parcela.status !== 'pago' &&
                  toDateInputValue(parcela.data_vencimento) < getLocalTodayISO()
                return (
                  <div
                    key={parcela.id}
                    className="flex items-center justify-between border border-gray-200 rounded-lg px-4 py-3"
                  >
                    <div>
                      <div className="font-medium text-sm">
                        Parcela {parcela.numero_parcela}/{parcela.total_parcelas} —{' '}
                        {formatBRL(Number(parcela.valor))}
                      </div>
                      <div className="text-xs text-gray-500">
                        Vencimento: {formatDateBR(parcela.data_vencimento)}
                        {vencida && (
                          <span className="ml-2 text-red-600 font-semibold">(Atrasada)</span>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleParcelaStatus(parcela)}
                      className={`px-3 py-1.5 rounded text-xs font-medium transition cursor-pointer ${
                        parcela.status === 'pago'
                          ? 'bg-green-100 text-green-800 hover:bg-green-200'
                          : 'bg-primary text-white hover:bg-secondary'
                      }`}
                    >
                      {parcela.status === 'pago' ? 'Pago (Desfazer)' : 'Marcar Pago'}
                    </button>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}