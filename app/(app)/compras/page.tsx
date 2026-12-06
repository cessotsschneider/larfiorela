'use client'

import { useState, useEffect, useCallback } from 'react'
import { supabase } from '@/lib/supabaseClient'
import { useAuth } from '@/lib/auth'
import { formatBRL, formatDateBR, formatSupabaseError, getLocalTodayISO, toDateInputValue } from '@/lib/format'

interface InsumoOption {
  id: string
  nome: string
  unidade_medida: string
  atalho: boolean
}

interface CompraRow {
  id: string
  insumo_id: string | null
  nome_insumo: string
  quantidade: number
  valor_total: number
  fornecedor: string | null
  data_compra: string
  observacoes: string | null
  insumos?: { nome: string; unidade_medida: string } | null
}

const emptyForm = {
  insumo_id: '',
  nome_insumo: '',
  quantidade: '1',
  valor_total: '0',
  fornecedor: '',
  data_compra: getLocalTodayISO(),
  observacoes: '',
  atalho: false,
}

async function queryComprasData(negocioId: string) {
  const [insumosRes, comprasRes] = await Promise.all([
    supabase.from('insumos').select('id, nome, unidade_medida, atalho').eq('negocio_id', negocioId).order('nome'),
    supabase
      .from('compras_insumos')
      .select('*, insumos(nome, unidade_medida)')
      .eq('negocio_id', negocioId)
      .order('data_compra', { ascending: false }),
  ])

  const firstError = insumosRes.error || comprasRes.error
  if (firstError) {
    return {
      error: formatSupabaseError('Erro ao carregar compras', firstError),
      insumos: [],
      compras: [],
    }
  }

  return {
    error: '',
    insumos: (insumosRes.data || []) as InsumoOption[],
    compras: (comprasRes.data || []) as CompraRow[],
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

export default function ComprasPage() {
  const { negocioId } = useAuth()
  const [insumos, setInsumos] = useState<InsumoOption[]>([])
  const [compras, setCompras] = useState<CompraRow[]>([])
  const [busca, setBusca] = useState('')
  const [filtroMes, setFiltroMes] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [feedbackError, setFeedbackError] = useState('')

  const [openForm, setOpenForm] = useState(false)
  const [editing, setEditing] = useState(false)
  const [currentCompra, setCurrentCompra] = useState<CompraRow | null>(null)
  const [formData, setFormData] = useState(emptyForm)
  const [historicoMeses, setHistoricoMeses] = useState<{ mes: string; total: number }[]>([])

  const loadData = useCallback(async () => {
    if (!negocioId) return
    const res = await queryComprasData(negocioId)
    if (res.error) {
      setFeedbackError(res.error)
    } else {
      setFeedbackError('')
      setInsumos(res.insumos)
      setCompras(res.compras)
    }
    setLoading(false)

    const meses = getUltimos6Meses()
    const historico = await Promise.all(
      meses.map(async (mes) => {
        const inicio = new Date(mes.getFullYear(), mes.getMonth(), 1).toISOString().split('T')[0]
        const fim = new Date(mes.getFullYear(), mes.getMonth() + 1, 0).toISOString().split('T')[0]
        const { data } = await supabase
          .from('compras_insumos')
          .select('valor_total')
          .eq('negocio_id', negocioId!)
          .gte('data_compra', inicio)
          .lte('data_compra', fim)
        const total = (data || []).reduce((s, c) => s + (Number(c.valor_total) || 0), 0)
        return { mes: getMesAnoLabel(mes), total }
      })
    )
    setHistoricoMeses(historico)
  }, [negocioId])

  useEffect(() => {
    if (negocioId) {
      loadData()
    }
  }, [negocioId, loadData])

  const handleOpenForm = () => {
    setFeedbackError('')
    setEditing(false)
    setCurrentCompra(null)
    setFormData({ ...emptyForm, data_compra: getLocalTodayISO() })
    setOpenForm(true)
  }

  const handleEdit = (compra: CompraRow) => {
    setFeedbackError('')
    setEditing(true)
    setCurrentCompra(compra)
    setFormData({
      insumo_id: compra.insumo_id || '',
      nome_insumo: compra.nome_insumo,
      quantidade: compra.quantidade.toString(),
      valor_total: compra.valor_total.toString(),
      fornecedor: compra.fornecedor || '',
      data_compra: toDateInputValue(compra.data_compra),
      observacoes: compra.observacoes || '',
      atalho: false,
    })
    setOpenForm(true)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setFeedbackError('')

    const compraData = {
      insumo_id: formData.insumo_id || null,
      nome_insumo: formData.nome_insumo.trim(),
      quantidade: parseFloat(formData.quantidade) || 0,
      valor_total: parseFloat(formData.valor_total) || 0,
      fornecedor: formData.fornecedor.trim() || null,
      data_compra: formData.data_compra,
      observacoes: formData.observacoes.trim() || null,
      negocio_id: negocioId,
      updated_at: new Date().toISOString(),
      atalho: formData.atalho,
    }

    const { error } = editing && currentCompra
      ? await supabase.from('compras_insumos').update(compraData).eq('id', currentCompra.id)
      : await supabase.from('compras_insumos').insert([compraData])

    setSaving(false)

    if (error) {
      setFeedbackError('Erro ao salvar compra: ' + error.message)
      return
    }

    // Se atalho está marcado e não há insumo_id, criar/atualizar insumo na tabela insumos
    if (formData.atalho && formData.nome_insumo.trim()) {
      const existingInsumo = insumos.find(i => i.nome === formData.nome_insumo.trim())
      if (existingInsumo) {
        await supabase.from('insumos').update({ atalho: true }).eq('id', existingInsumo.id)
      } else {
        await supabase.from('insumos').insert({
          nome: formData.nome_insumo.trim(),
          negocio_id: negocioId,
          atalho: true,
        })
      }
    }

    setOpenForm(false)
    await loadData()
  }

  const handleDelete = async (id: string) => {
    if (!window.confirm('Deseja realmente excluir esta compra?')) return
    setFeedbackError('')
    const { error } = await supabase.from('compras_insumos').delete().eq('id', id)
    if (error) {
      setFeedbackError('Erro ao excluir compra: ' + error.message)
      return
    }
    await loadData()
  }

  const termo = busca.trim().toLowerCase()
  const comprasFiltradas = compras.filter((compra) => {
    const matchTexto =
      !termo ||
      compra.nome_insumo.toLowerCase().includes(termo) ||
      (compra.fornecedor || '').toLowerCase().includes(termo)
    const matchMes = !filtroMes || compra.data_compra.startsWith(filtroMes)
    return matchTexto && matchMes
  })

  const totalMesAtual = compras
    .filter((c) => c.data_compra.startsWith(getLocalTodayISO().slice(0, 7)))
    .reduce((s, c) => s + (Number(c.valor_total) || 0), 0)

  const totalGeral = compras.reduce((s, c) => s + (Number(c.valor_total) || 0), 0)

  if (loading) return <div className="min-h-screen flex items-center justify-center bg-gray-50">Carregando...</div>

  return (
    <div className="min-h-screen bg-gray-50 py-6 px-4 sm:px-6 lg:px-8">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-secondary">Compras de Insumos</h1>
          <p className="text-sm text-gray-500 mt-0.5">Controle seus gastos com materiais</p>
        </div>
        <button
          type="button"
          onClick={handleOpenForm}
          className="bg-primary text-white px-5 py-2.5 rounded-lg hover:bg-secondary transition cursor-pointer font-medium flex items-center justify-center gap-2 whitespace-nowrap"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
          Nova Compra
        </button>
      </div>

      {/* Busca e filtro */}
      <div className="mb-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="relative">
          <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            type="text"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por insumo ou fornecedor..."
            className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent text-sm"
          />
        </div>
        <div className="lg:col-span-1">
          <select
            value={filtroMes}
            onChange={(e) => setFiltroMes(e.target.value)}
            className="w-full border border-gray-300 bg-white rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
          >
            <option value="">Todos os meses</option>
            {historicoMeses.slice().reverse().map((m) => (
              <option key={m.mes} value={m.mes.replace('/', '-')}>
                {m.mes}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5 border-l-4 border-blue-500">
          <p className="text-sm text-gray-600 font-medium">Total do Mês Atual</p>
          <p className="text-2xl font-bold text-secondary mt-1">{formatBRL(totalMesAtual)}</p>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5 border-l-4 border-gray-500">
          <p className="text-sm text-gray-600 font-medium">Total Geral</p>
          <p className="text-2xl font-bold text-secondary mt-1">{formatBRL(totalGeral)}</p>
        </div>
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
                <th className="p-4 text-xs font-semibold text-gray-600 uppercase tracking-wider">Insumo</th>
                <th className="p-4 text-xs font-semibold text-gray-600 uppercase tracking-wider hidden md:table-cell">Qtd</th>
                <th className="p-4 text-xs font-semibold text-gray-600 uppercase tracking-wider hidden md:table-cell">Unid.</th>
                <th className="p-4 text-xs font-semibold text-gray-600 uppercase tracking-wider">Valor</th>
                <th className="p-4 text-xs font-semibold text-gray-600 uppercase tracking-wider hidden lg:table-cell">Fornecedor</th>
                <th className="p-4 text-xs font-semibold text-gray-600 uppercase tracking-wider">Data</th>
                <th className="p-4 text-xs font-semibold text-gray-600 uppercase tracking-wider text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {comprasFiltradas.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-gray-500">
                    {termo || filtroMes ? 'Nenhuma compra encontrada com esses filtros.' : 'Nenhuma compra registrada.'}
                  </td>
                </tr>
              ) : (
                comprasFiltradas.map((compra) => (
                  <tr key={compra.id} className="border-b border-gray-100 hover:bg-gray-50 transition-colors">
                    <td className="p-4 font-medium text-secondary">{compra.nome_insumo}</td>
                    <td className="p-4 text-gray-600 hidden md:table-cell">{compra.quantidade}</td>
                    <td className="p-4 text-gray-500 hidden md:table-cell">{compra.insumos?.unidade_medida || '-'}</td>
                    <td className="p-4 font-medium text-secondary">{formatBRL(compra.valor_total)}</td>
                    <td className="p-4 text-gray-500 hidden lg:table-cell">{compra.fornecedor || '-'}</td>
                    <td className="p-4 text-gray-600">{formatDateBR(compra.data_compra)}</td>
                    <td className="p-4 flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => handleEdit(compra)}
                        className="px-3 py-1.5 text-xs font-medium text-secondary bg-gray-100 rounded-lg hover:bg-gray-200 transition cursor-pointer whitespace-nowrap"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(compra.id)}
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

      <div className="mt-8 bg-white rounded-xl shadow-sm border border-gray-100 p-5">
        <h2 className="text-lg font-bold text-secondary mb-4">Evolução dos Gastos (Últimos 6 Meses)</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-gray-200">
                <th className="pb-3 font-medium text-gray-600">Mês</th>
                <th className="pb-3 font-medium text-gray-600 text-right">Total Gasto</th>
              </tr>
            </thead>
            <tbody>
              {historicoMeses.map((m, idx) => (
                <tr key={idx} className={`border-b border-gray-100 ${idx === historicoMeses.length - 1 ? 'font-medium bg-gray-50' : 'hover:bg-gray-50'}`}>
                  <td className="py-3">{m.mes}</td>
                  <td className="py-3 text-right font-medium text-blue-600">{formatBRL(m.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {openForm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setOpenForm(false)} role="dialog" aria-modal="true" aria-labelledby="compra-form-title">
          <div className="bg-white text-secondary p-6 rounded-xl w-full max-w-md max-h-[90vh] overflow-y-auto shadow-xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 id="compra-form-title" className="text-xl font-bold">{editing ? 'Editar Compra' : 'Nova Compra de Insumo'}</h2>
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
                <label className="block text-sm font-medium mb-1">Insumo (opcional)</label>
                <select
                  value={formData.insumo_id}
                  onChange={(e) => {
                    const selected = insumos.find(i => i.id === e.target.value)
                    setFormData({
                      ...formData,
                      insumo_id: e.target.value,
                      nome_insumo: selected ? selected.nome : '',
                    })
                  }}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  <option value="">Selecionar insumo cadastrado (preenche nome automaticamente)</option>
                  {insumos.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.atalho ? '★ ' : ''}{i.nome} ({i.unidade_medida})
                    </option>
                  ))}
                </select>
                <p className="text-xs text-gray-500 mt-1">
                  ★ = Insumo atalho (favorito para compras rápidas)
                </p>
              </div>
              <div>
                <label htmlFor="nome_insumo" className="block text-sm font-medium mb-1">Nome do Insumo/Material *</label>
                <input
                  id="nome_insumo"
                  type="text"
                  value={formData.nome_insumo}
                  onChange={(e) => setFormData({ ...formData, nome_insumo: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="quantidade" className="block text-sm font-medium mb-1">Quantidade</label>
                  <input
                    id="quantidade"
                    type="number"
                    step="0.01"
                    min="0"
                    value={formData.quantidade}
                    onChange={(e) => setFormData({ ...formData, quantidade: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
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
              <div>
                <label htmlFor="fornecedor" className="block text-sm font-medium mb-1">Fornecedor</label>
                <input
                  id="fornecedor"
                  type="text"
                  value={formData.fornecedor}
                  onChange={(e) => setFormData({ ...formData, fornecedor: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div className="flex items-center gap-2">
                <input
                  id="atalho"
                  type="checkbox"
                  checked={formData.atalho}
                  onChange={(e) => setFormData({ ...formData, atalho: e.target.checked })}
                  className="w-4 h-4 text-primary border-gray-300 rounded focus:ring-primary focus:ring-2"
                />
                <label htmlFor="atalho" className="text-sm text-secondary">
                  Marcar como atalho (atalho para compras futuras)
                </label>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="data_compra" className="block text-sm font-medium mb-1">Data da Compra *</label>
                  <input
                    id="data_compra"
                    type="date"
                    value={formData.data_compra}
                    onChange={(e) => setFormData({ ...formData, data_compra: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
                    required
                  />
                </div>
              </div>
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
    </div>
  )
}