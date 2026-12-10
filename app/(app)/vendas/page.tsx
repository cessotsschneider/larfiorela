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
import {
  ProdutoOption,
  VendaItem,
  VendaItemForm,
  buildParcelasList,
  calcItensTotal,
  formatItensResumo,
  replaceVendaItens,
} from '@/lib/vendaItens'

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
  itens: VendaItem[]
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
  const [clientesRes, vendasRes, produtosRes] = await Promise.all([
    supabase.from('clientes').select('id, nome').eq('negocio_id', negocioId).order('nome'),
    supabase
      .from('vendas')
      .select('id, cliente_id, valor_total, metodo_pagamento, data_venda, data_entrega_prevista, status, observacoes, clientes(nome)')
      .eq('negocio_id', negocioId)
      .order('data_venda', { ascending: false }),
    supabase
      .from('produtos')
      .select('id, nome, preco_unitario, ativo')
      .eq('negocio_id', negocioId)
      .order('nome'),
  ])

  const firstError = clientesRes.error || vendasRes.error
  if (firstError) {
    return {
      error: formatSupabaseError('Erro ao carregar vendas ou clientes', firstError),
      clientes: [],
      produtos: [] as ProdutoOption[],
      vendas: [],
    }
  }

  const clientesList = (clientesRes.data || []) as ClienteOption[]
  const produtosList = ((produtosRes.data || []) as ProdutoOption[]).map((p) => ({
    ...p,
    preco_unitario: Number(p.preco_unitario) || 0,
  }))
  const vendasRows = (vendasRes.data || []) as VendaQueryRow[]
  if (vendasRows.length === 0) {
    return { error: '', clientes: clientesList, produtos: produtosList, vendas: [] as Venda[] }
  }

  const vendaIds = vendasRows.map((v) => v.id)
  const [parcelasRes, itensRes] = await Promise.all([
    supabase
      .from('parcelas')
      .select('*')
      .eq('negocio_id', negocioId)
      .in('venda_id', vendaIds)
      .order('numero_parcela', { ascending: true }),
    supabase
      .from('venda_itens')
      .select('id, venda_id, produto_id, nome_produto, quantidade, preco_unitario, subtotal')
      .eq('negocio_id', negocioId)
      .in('venda_id', vendaIds)
      .order('created_at', { ascending: true }),
  ])

  const parcelasList = (parcelasRes.data || []) as Parcela[]
  const itensList = ((itensRes.data || []) as VendaItem[]).map((item) => ({
    ...item,
    quantidade: Number(item.quantidade) || 1,
    preco_unitario: Number(item.preco_unitario) || 0,
    subtotal: Number(item.subtotal) || 0,
  }))

  const vendasCompletas: Venda[] = vendasRows.map((v) => {
    const clienteNome = Array.isArray(v.clientes)
      ? v.clientes[0]?.nome
      : v.clientes?.nome
    const vp = parcelasList.filter((p) => p.venda_id === v.id)
    const vi = itensList.filter((item) => item.venda_id === v.id)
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
      itens: vi,
      parcelas: vp,
      parcelas_count: vp.length,
      parcelas_pagas: vp.filter((p) => p.status === 'pago').length,
    }
  })

  return {
    error: parcelasRes.error ? 'Erro ao carregar parcelas.' : '',
    clientes: clientesList,
    produtos: produtosList,
    vendas: vendasCompletas,
  }
}

export default function VendasPage() {
  const { negocioId } = useAuth()
  const searchParams = useSearchParams()
  const [vendas, setVendas] = useState<Venda[]>([])
  const [clientes, setClientes] = useState<ClienteOption[]>([])
  const [produtos, setProdutos] = useState<ProdutoOption[]>([])
  const [busca, setBusca] = useState('')
  const [filtroStatus, setFiltroStatus] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [feedbackError, setFeedbackError] = useState('')
  const [openForm, setOpenForm] = useState(false)
  const [editing, setEditing] = useState(false)
  const [currentVenda, setCurrentVenda] = useState<Venda | null>(null)
  const [parcelasModalVenda, setParcelasModalVenda] = useState<Venda | null>(null)
  const [detalhesModalVenda, setDetalhesModalVenda] = useState<Venda | null>(null)
  const [produtoSelecionadoId, setProdutoSelecionadoId] = useState('')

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
    itens: [] as VendaItemForm[],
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
    setProdutos(res.produtos)
    setVendas(res.vendas)
    setParcelasModalVenda((prev) =>
      prev ? res.vendas.find((v) => v.id === prev.id) || null : null
    )
    setDetalhesModalVenda((prev) =>
      prev ? res.vendas.find((v) => v.id === prev.id) || null : null
    )
    setLoading(false)
  }, [negocioId])

  useEffect(() => {
    if (!negocioId) return
    let active = true
    queryVendasData(negocioId).then((res) => {
      if (!active) return
      if (res.error) {
        setFeedbackError(res.error)
      } else {
        setFeedbackError('')
      }
      setClientes(res.clientes)
      setProdutos(res.produtos)
      setVendas(res.vendas)
      setLoading(false)

      const clienteId = searchParams.get('cliente_id') || searchParams.get('novo_cliente')
      if (clienteId && res.clientes.some((c) => c.id === clienteId)) {
        setEditing(false)
        setCurrentVenda(null)
        setProdutoSelecionadoId('')
        setFormData({
          cliente_id: clienteId,
          valor_total: '',
          metodo_pagamento: 'a_vista',
          data_venda: getLocalTodayISO(),
          data_entrega_prevista: '',
          status: 'a_fazer',
          observacoes: '',
          qtd_parcelas: 1,
          data_primeira_parcela: getLocalTodayISO(),
          parcelas: [],
          itens: [],
        })
        setOpenForm(true)
      }
    })
    return () => {
      active = false
    }
  }, [negocioId, searchParams])

  const updateVendaForm = (patch: Partial<typeof formData>) => {
    setFormData((prev) => {
      const next = { ...prev, ...patch }
      if (next.metodo_pagamento === 'parcela') {
        next.parcelas = buildParcelasList(next.valor_total, next.qtd_parcelas, next.data_primeira_parcela)
      } else {
        next.parcelas = []
      }
      return next
    })
  }

  const handleOpenForm = () => {
    setFeedbackError('')
    setEditing(false)
    setCurrentVenda(null)
    setProdutoSelecionadoId('')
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
      itens: [],
    })
    setOpenForm(true)
  }

  const handleEdit = (venda: Venda) => {
    setFeedbackError('')
    setEditing(true)
    setCurrentVenda(venda)
    setProdutoSelecionadoId('')
    setFormData({
      cliente_id: venda.cliente_id,
      valor_total: venda.valor_total.toString(),
      metodo_pagamento: venda.metodo_pagamento,
      data_venda: toDateInputValue(venda.data_venda),
      data_entrega_prevista: venda.data_entrega_prevista || '',
      status: venda.status,
      observacoes: venda.observacoes,
      qtd_parcelas: venda.parcelas_count || 1,
      data_primeira_parcela: venda.parcelas.length > 0 ? toDateInputValue(venda.parcelas[0].data_vencimento) : getLocalTodayISO(),
      parcelas: venda.parcelas.map((p) => ({
        valor: Number(p.valor) || 0,
        data_vencimento: toDateInputValue(p.data_vencimento),
        status: p.status,
        data_pagamento: p.data_pagamento,
      })),
      itens: venda.itens.map((item) => ({
        produto_id: item.produto_id || '',
        nome_produto: item.nome_produto,
        quantidade: item.quantidade,
        preco_unitario: item.preco_unitario,
      })),
    })
    setOpenForm(true)
  }

  const handleAddProdutoItem = () => {
    if (!produtoSelecionadoId) return
    const prod = produtos.find((p) => p.id === produtoSelecionadoId)
    if (!prod) return

    const existingIndex = formData.itens.findIndex((i) => i.produto_id === prod.id)
    const novosItens = [...formData.itens]
    if (existingIndex >= 0) {
      novosItens[existingIndex] = {
        ...novosItens[existingIndex],
        quantidade: novosItens[existingIndex].quantidade + 1,
      }
    } else {
      novosItens.push({
        produto_id: prod.id,
        nome_produto: prod.nome,
        quantidade: 1,
        preco_unitario: prod.preco_unitario,
      })
    }
    const novoTotal = calcItensTotal(novosItens)
    updateVendaForm({
      itens: novosItens,
      valor_total: novoTotal > 0 ? novoTotal.toFixed(2) : formData.valor_total,
    })
    setProdutoSelecionadoId('')
  }

  const updateFormItens = (novosItens: VendaItemForm[]) => {
    const novoTotal = calcItensTotal(novosItens)
    updateVendaForm({
      itens: novosItens,
      valor_total: novosItens.length > 0 ? novoTotal.toFixed(2) : formData.valor_total,
    })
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

    if (vendaId && negocioId) {
      if (formData.itens.length > 0 || (editing && currentVenda && currentVenda.itens.length > 0)) {
        const { error: itensError } = await replaceVendaItens(negocioId, vendaId, formData.itens)
        if (itensError) {
          setSaving(false)
          setFeedbackError(formatSupabaseError('Venda salva, mas erro ao gravar produtos', itensError))
          return
        }
      }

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

const STATUS_SELECT_STYLE: Record<Venda['status'], string> = {
  a_fazer: 'bg-gray-50 text-gray-700 border-gray-300',
  produzindo: 'bg-amber-50 text-amber-800 border-amber-300',
  produzido: 'bg-blue-50 text-blue-800 border-blue-300',
  entregue: 'bg-green-50 text-green-800 border-green-300',
}

  const termo = busca.trim().toLowerCase()
  const vendasFiltradas = vendas.filter((venda) => {
    const matchStatus = !filtroStatus || venda.status === filtroStatus
    if (!matchStatus) return false
    if (!termo) return true
    const produtosTexto = venda.itens.map((i) => i.nome_produto).join(' ').toLowerCase()
    const pagamentoTexto = venda.metodo_pagamento === 'parcela' ? 'parcelado' : 'a vista à vista'
    return (
      venda.cliente_nome.toLowerCase().includes(termo) ||
      venda.observacoes.toLowerCase().includes(termo) ||
      produtosTexto.includes(termo) ||
      pagamentoTexto.includes(termo) ||
      formatDateBR(venda.data_venda).includes(termo)
    )
  })

  if (loading) return <div className="min-h-screen flex items-center justify-center bg-gray-50">Carregando...</div>

  return (
    <div className="min-h-screen bg-gray-50 py-6 px-4 sm:px-6 lg:px-8">
      <div className="flex flex-col lg:flex-row lg:justify-between lg:items-center gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-secondary">Vendas</h1>
          <p className="text-sm text-gray-500 mt-0.5">Gerencie suas vendas, produtos e parcelas</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <input
            type="text"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar cliente, produto ou obs..."
            className="border border-gray-300 bg-white rounded-lg px-3 py-2 text-sm w-64 focus:outline-none focus:ring-2 focus:ring-primary"
          />
          <select
            value={filtroStatus}
            onChange={(e) => setFiltroStatus(e.target.value)}
            className="border border-gray-300 bg-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
          >
            <option value="">Todos os status</option>
            <option value="a_fazer">A Fazer</option>
            <option value="produzindo">Produzindo</option>
            <option value="produzido">Produzido</option>
            <option value="entregue">Entregue</option>
          </select>
          <button
            type="button"
            onClick={handleOpenForm}
            className="bg-primary text-white px-5 py-2.5 rounded-lg hover:bg-secondary transition cursor-pointer font-medium flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
            Nova Venda
          </button>
        </div>
      </div>

      {feedbackError && (
        <div className="mb-6 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm" role="alert">
          {feedbackError}
        </div>
      )}

      {/* Visão em Cards no Celular / Tablet */}
      <div className="lg:hidden space-y-3">
        {vendasFiltradas.length === 0 ? (
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-8 text-center text-gray-500">
            {vendas.length === 0 ? 'Nenhuma venda registrada ainda.' : 'Nenhuma venda encontrada para essa busca.'}
          </div>
        ) : (
          vendasFiltradas.map((venda) => (
            <div key={venda.id} className="bg-white rounded-xl shadow-sm border border-gray-100 p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-semibold text-secondary truncate">{venda.cliente_nome}</div>
                  <div className="text-xs text-gray-500 mt-0.5">
                    Venda: {formatDateBR(venda.data_venda)}
                    {venda.data_entrega_prevista ? ` • Entrega: ${formatDateBR(venda.data_entrega_prevista)}` : ''}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-bold text-secondary">{formatBRL(venda.valor_total)}</div>
                  <div className="text-xs text-gray-500">
                    {venda.metodo_pagamento === 'parcela' ? 'Parcelado' : 'À vista'}
                  </div>
                </div>
              </div>

              {venda.itens.length > 0 && (
                <div className="text-xs text-gray-700 bg-gray-50 px-3 py-2 rounded-lg">
                  🧶 {formatItensResumo(venda.itens)}
                </div>
              )}

              {venda.observacoes && (
                <div className="text-xs text-amber-800 bg-amber-50 px-3 py-2 rounded-lg">
                  📝 {venda.observacoes}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 items-center pt-1">
                <div>
                  <label className="block text-[11px] font-medium text-gray-500 mb-1">Status</label>
                  <select
                    value={venda.status}
                    onChange={(e) => handleUpdateVendaStatus(venda.id, e.target.value as Venda['status'])}
                    className={`w-full border rounded-lg text-xs font-medium py-2 px-2.5 focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer ${STATUS_SELECT_STYLE[venda.status]}`}
                  >
                    <option value="a_fazer">A Fazer</option>
                    <option value="produzindo">Produzindo</option>
                    <option value="produzido">Produzido</option>
                    <option value="entregue">Entregue</option>
                  </select>
                </div>
                <div>
                  <span className="block text-[11px] font-medium text-gray-500 mb-1">Pagamento</span>
                  {venda.metodo_pagamento === 'parcela' ? (
                    <button
                      type="button"
                      onClick={() => setParcelasModalVenda(venda)}
                      className="w-full text-left px-3 py-2 rounded-lg border border-primary/30 bg-primary/5 text-primary text-xs font-semibold cursor-pointer"
                    >
                      {venda.parcelas_pagas}/{venda.parcelas_count} pagas
                    </button>
                  ) : (
                    <span className="inline-block w-full text-center text-xs font-medium text-green-700 bg-green-100 px-3 py-2 rounded-lg">
                      Quitada
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setDetalhesModalVenda(venda)}
                  className="flex-1 py-2 text-xs font-medium text-primary bg-primary/10 rounded-lg hover:bg-primary/20 transition cursor-pointer"
                >
                  Detalhes
                </button>
                <button
                  type="button"
                  onClick={() => handleEdit(venda)}
                  className="flex-1 py-2 text-xs font-medium text-secondary bg-gray-100 rounded-lg hover:bg-gray-200 transition cursor-pointer"
                >
                  Editar
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(venda.id)}
                  className="flex-1 py-2 text-xs font-medium text-red-600 bg-red-50 rounded-lg hover:bg-red-100 transition cursor-pointer"
                >
                  Excluir
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Visão em Tabela no Desktop */}
      <div className="hidden lg:block bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                <th className="px-3 py-3.5 text-xs font-semibold text-gray-600 uppercase tracking-wider">Cliente / Produtos</th>
                <th className="px-3 py-3.5 text-xs font-semibold text-gray-600 uppercase tracking-wider">Valor Total</th>
                <th className="px-3 py-3.5 text-xs font-semibold text-gray-600 uppercase tracking-wider">Pagamento</th>
                <th className="px-3 py-3.5 text-xs font-semibold text-gray-600 uppercase tracking-wider">Data Venda</th>
                <th className="px-3 py-3.5 text-xs font-semibold text-gray-600 uppercase tracking-wider">Entrega Prevista</th>
                <th className="px-3 py-3.5 text-xs font-semibold text-gray-600 uppercase tracking-wider">Status</th>
                <th className="px-3 py-3.5 text-xs font-semibold text-gray-600 uppercase tracking-wider">Parcelas</th>
                <th className="px-3 py-3.5 text-xs font-semibold text-gray-600 uppercase tracking-wider text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {vendasFiltradas.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-gray-500">
                    {vendas.length === 0 ? 'Nenhuma venda registrada ainda.' : 'Nenhuma venda encontrada para essa busca.'}
                  </td>
                </tr>
              ) : (
                vendasFiltradas.map((venda) => (
                  <tr key={venda.id} className="border-b border-gray-100 hover:bg-gray-50 transition-colors">
                    <td className="px-3 py-3.5">
                      <div className="font-medium text-secondary">{venda.cliente_nome}</div>
                      {venda.itens.length > 0 && (
                        <div className="text-xs text-gray-600 mt-0.5 truncate max-w-[220px]" title={formatItensResumo(venda.itens)}>
                          🧶 {formatItensResumo(venda.itens)}
                        </div>
                      )}
                      {venda.observacoes && (
                        <div className="text-xs text-amber-700 mt-0.5 truncate max-w-[220px]" title={venda.observacoes}>
                          📝 {venda.observacoes}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3.5 text-secondary whitespace-nowrap">{formatBRL(venda.valor_total)}</td>
                    <td className="px-3 py-3.5 whitespace-nowrap">
                      {venda.metodo_pagamento === 'parcela' ? 'Parcelado' : 'À vista'}
                    </td>
                    <td className="px-3 py-3.5 text-gray-600 whitespace-nowrap">{formatDateBR(venda.data_venda)}</td>
                    <td className="px-3 py-3.5 text-gray-600 whitespace-nowrap">
                      {venda.data_entrega_prevista ? formatDateBR(venda.data_entrega_prevista) : '-'}
                    </td>
                    <td className="px-3 py-3.5">
                      <select
                        value={venda.status}
                        onChange={(e) => handleUpdateVendaStatus(venda.id, e.target.value as Venda['status'])}
                        className={`min-w-[126px] whitespace-nowrap border rounded-lg text-xs font-medium py-1.5 px-2.5 focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer ${STATUS_SELECT_STYLE[venda.status]}`}
                      >
                        <option value="a_fazer">A Fazer</option>
                        <option value="produzindo">Produzindo</option>
                        <option value="produzido">Produzido</option>
                        <option value="entregue">Entregue</option>
                      </select>
                    </td>
                    <td className="px-3 py-3.5 whitespace-nowrap">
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
                    <td className="px-3 py-3.5 flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setDetalhesModalVenda(venda)}
                        className="px-2.5 py-1.5 text-xs font-medium text-primary bg-primary/10 rounded-lg hover:bg-primary/20 transition cursor-pointer whitespace-nowrap"
                      >
                        Detalhes
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEdit(venda)}
                        className="px-2.5 py-1.5 text-xs font-medium text-secondary bg-gray-100 rounded-lg hover:bg-gray-200 transition cursor-pointer whitespace-nowrap"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(venda.id)}
                        className="px-2.5 py-1.5 text-xs font-medium text-red-600 bg-red-50 rounded-lg hover:bg-red-100 transition cursor-pointer whitespace-nowrap"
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
              <div className="border border-gray-200 rounded-lg p-3 bg-gray-50/70 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="block text-sm font-medium">Produtos da Venda (opcional)</label>
                  <span className="text-xs text-gray-500">Calcula o total automaticamente</span>
                </div>
                <div className="flex gap-2">
                  <select
                    value={produtoSelecionadoId}
                    onChange={(e) => setProdutoSelecionadoId(e.target.value)}
                    className="flex-1 border border-gray-300 bg-white rounded-lg px-2.5 py-1.5 text-sm"
                  >
                    <option value="">Selecionar produto cadastrado...</option>
                    {produtos
                      .filter((p) => p.ativo)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.nome} ({formatBRL(p.preco_unitario)})
                        </option>
                      ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleAddProdutoItem}
                    disabled={!produtoSelecionadoId}
                    className="bg-secondary text-white px-3 py-1.5 rounded-lg text-xs font-medium hover:bg-primary transition disabled:opacity-40 cursor-pointer shrink-0"
                  >
                    + Adicionar
                  </button>
                </div>

                {formData.itens.length > 0 && (
                  <div className="space-y-2">
                    {formData.itens.map((item, idx) => (
                      <div key={idx} className="grid grid-cols-[1fr_64px_88px_auto] gap-2 items-center bg-white p-2 rounded border border-gray-200">
                        <span className="text-xs font-medium truncate" title={item.nome_produto}>
                          {item.nome_produto}
                        </span>
                        <input
                          type="number"
                          min="1"
                          value={item.quantidade}
                          onChange={(e) => {
                            const novos = [...formData.itens]
                            novos[idx] = { ...novos[idx], quantidade: Math.max(1, parseInt(e.target.value) || 1) }
                            updateFormItens(novos)
                          }}
                          className="border border-gray-300 rounded px-2 py-1 text-xs text-center"
                          title="Quantidade"
                        />
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={item.preco_unitario}
                          onChange={(e) => {
                            const novos = [...formData.itens]
                            novos[idx] = { ...novos[idx], preco_unitario: parseFloat(e.target.value) || 0 }
                            updateFormItens(novos)
                          }}
                          className="border border-gray-300 rounded px-2 py-1 text-xs"
                          title="Preço unitário"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const novos = formData.itens.filter((_, i) => i !== idx)
                            updateFormItens(novos)
                          }}
                          className="text-red-500 hover:underline text-xs px-1 cursor-pointer"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}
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
                    onChange={(e) => updateVendaForm({ valor_total: e.target.value })}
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
                      updateVendaForm({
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
                          updateVendaForm({ qtd_parcelas: val })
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
                        onChange={(e) => updateVendaForm({ data_primeira_parcela: e.target.value })}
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

      {detalhesModalVenda && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setDetalhesModalVenda(null)} role="dialog" aria-modal="true" aria-labelledby="detalhes-modal-title">
          <div className="bg-white text-secondary p-6 rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 id="detalhes-modal-title" className="text-xl font-bold">Detalhes da Venda</h2>
              <button
                type="button"
                onClick={() => setDetalhesModalVenda(null)}
                className="text-gray-400 hover:text-gray-600 text-2xl leading-none px-2 cursor-pointer"
                aria-label="Fechar"
              >
                ×
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-sm bg-gray-50 p-4 rounded-lg mb-4">
              <div>
                <span className="text-xs text-gray-500 block">Cliente</span>
                <span className="font-semibold">{detalhesModalVenda.cliente_nome}</span>
              </div>
              <div>
                <span className="text-xs text-gray-500 block">Valor Total</span>
                <span className="font-semibold text-primary">{formatBRL(detalhesModalVenda.valor_total)}</span>
              </div>
              <div>
                <span className="text-xs text-gray-500 block">Data da Venda</span>
                <span>{formatDateBR(detalhesModalVenda.data_venda)}</span>
              </div>
              <div>
                <span className="text-xs text-gray-500 block">Entrega Prevista</span>
                <span>{detalhesModalVenda.data_entrega_prevista ? formatDateBR(detalhesModalVenda.data_entrega_prevista) : '-'}</span>
              </div>
            </div>

            <div className="mb-4">
              <h3 className="text-xs font-semibold text-gray-600 uppercase tracking-wider mb-2">
                Produtos Vendidos
              </h3>
              {detalhesModalVenda.itens.length === 0 ? (
                <p className="text-sm text-gray-500 bg-gray-50 p-3 rounded-lg">
                  Nenhum produto detalhado vinculado a esta venda.
                </p>
              ) : (
                <div className="border border-gray-200 rounded-lg divide-y divide-gray-100">
                  {detalhesModalVenda.itens.map((item) => (
                    <div key={item.id} className="flex items-center justify-between px-3 py-2 text-sm">
                      <div>
                        <span className="font-medium">{item.quantidade}x {item.nome_produto}</span>
                        <span className="text-xs text-gray-500 ml-2">({formatBRL(item.preco_unitario)} un.)</span>
                      </div>
                      <span className="font-semibold">{formatBRL(item.subtotal)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="mb-4">
              <h3 className="text-xs font-semibold text-gray-600 uppercase tracking-wider mb-2">
                Observações
              </h3>
              <p className="text-sm text-gray-700 bg-amber-50/70 border border-amber-100 p-3 rounded-lg whitespace-pre-wrap">
                {detalhesModalVenda.observacoes || 'Sem observações registradas.'}
              </p>
            </div>

            {detalhesModalVenda.metodo_pagamento === 'parcela' && (
              <div className="flex justify-between items-center pt-2 border-t">
                <span className="text-sm text-gray-600">
                  Parcelas: {detalhesModalVenda.parcelas_pagas}/{detalhesModalVenda.parcelas_count} pagas
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const v = detalhesModalVenda
                    setDetalhesModalVenda(null)
                    setParcelasModalVenda(v)
                  }}
                  className="text-sm text-primary font-medium hover:underline cursor-pointer"
                >
                  Gerenciar parcelas →
                </button>
              </div>
            )}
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