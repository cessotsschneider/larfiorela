'use client'

import { useState, useEffect, useCallback } from 'react'
import { supabase } from '@/lib/supabaseClient'
import { useAuth } from '@/lib/auth'
import { formatBRL, formatSupabaseError } from '@/lib/format'

interface Etiqueta {
  id: string
  nome: string
  cor: string
}

interface InsumoRow {
  id: string
  nome: string
  descricao?: string | null
  preco_unitario: number
  unidade_medida: string
  fornecedor?: string | null
  link_compra?: string | null
  observacoes?: string | null
}

interface Insumo extends InsumoRow {
  etiqueta_ids: string[]
  etiquetas: Etiqueta[]
}

interface InsumoEtiquetaLink {
  insumo_id: string
  etiqueta_id: string
}

const emptyForm = {
  nome: '',
  descricao: '',
  preco_unitario: '0',
  unidade_medida: 'unidade',
  fornecedor: '',
  link_compra: '',
  observacoes: '',
}

async function queryInsumosData(negocioId: string) {
  const [etiquetasRes, insumosRes, linksRes] = await Promise.all([
    supabase.from('etiquetas').select('id, nome, cor').eq('negocio_id', negocioId).order('nome'),
    supabase.from('insumos').select('*').eq('negocio_id', negocioId).order('nome'),
    supabase.from('insumo_etiquetas').select('insumo_id, etiqueta_id'),
  ])

  const firstError = etiquetasRes.error || insumosRes.error || linksRes.error
  if (firstError) {
    return {
      error: formatSupabaseError('Erro ao carregar insumos ou etiquetas', firstError),
      etiquetas: [],
      insumos: [],
    }
  }

  const etiquetasList = (etiquetasRes.data || []) as Etiqueta[]
  const insumosList = (insumosRes.data || []) as InsumoRow[]
  const linksList = (linksRes.data || []) as InsumoEtiquetaLink[]
  const etiquetaMap = new Map(etiquetasList.map((e) => [e.id, e]))

  const insumosCompletos: Insumo[] = insumosList.map((insumo) => {
    const ids = linksList
      .filter((l) => l.insumo_id === insumo.id)
      .map((l) => l.etiqueta_id)
    const tags = ids
      .map((id) => etiquetaMap.get(id))
      .filter((e): e is Etiqueta => Boolean(e))

    return {
      ...insumo,
      preco_unitario: Number(insumo.preco_unitario) || 0,
      etiqueta_ids: ids,
      etiquetas: tags,
    }
  })

  return { error: '', etiquetas: etiquetasList, insumos: insumosCompletos }
}

export default function InsumosPage() {
  const { negocioId } = useAuth()
  const [insumos, setInsumos] = useState<Insumo[]>([])
  const [etiquetas, setEtiquetas] = useState<Etiqueta[]>([])
  const [busca, setBusca] = useState('')
  const [filtroEtiqueta, setFiltroEtiqueta] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [feedbackError, setFeedbackError] = useState('')

  const [openForm, setOpenForm] = useState(false)
  const [editing, setEditing] = useState(false)
  const [currentInsumo, setCurrentInsumo] = useState<Insumo | null>(null)
  const [selectedEtiquetas, setSelectedEtiquetas] = useState<string[]>([])
  const [formData, setFormData] = useState(emptyForm)

  const [openEtiquetasModal, setOpenEtiquetasModal] = useState(false)
  const [novaEtiquetaNome, setNovaEtiquetaNome] = useState('')
  const [novaEtiquetaCor, setNovaEtiquetaCor] = useState('#D4AF37')

  const loadData = useCallback(async () => {
    if (!negocioId) return
    const res = await queryInsumosData(negocioId)
    if (res.error) {
      setFeedbackError(res.error)
    } else {
      setFeedbackError('')
      setEtiquetas(res.etiquetas)
      setInsumos(res.insumos)
    }
    setLoading(false)
  }, [negocioId])

  useEffect(() => {
    if (negocioId) {
      loadData()
    }
  }, [negocioId, loadData])

  const toggleEtiqueta = (etiquetaId: string) => {
    setSelectedEtiquetas((prev) =>
      prev.includes(etiquetaId)
        ? prev.filter((id) => id !== etiquetaId)
        : [...prev, etiquetaId]
    )
  }

  const handleOpenForm = () => {
    setFeedbackError('')
    setEditing(false)
    setCurrentInsumo(null)
    setSelectedEtiquetas([])
    setFormData(emptyForm)
    setOpenForm(true)
  }

  const handleEdit = (insumo: Insumo) => {
    setFeedbackError('')
    setEditing(true)
    setCurrentInsumo(insumo)
    setSelectedEtiquetas(insumo.etiqueta_ids)
    setFormData({
      nome: insumo.nome,
      descricao: insumo.descricao || '',
      preco_unitario: insumo.preco_unitario.toString(),
      unidade_medida: insumo.unidade_medida,
      fornecedor: insumo.fornecedor || '',
      link_compra: insumo.link_compra || '',
      observacoes: insumo.observacoes || '',
    })
    setOpenForm(true)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setFeedbackError('')

    const insumoData = {
      nome: formData.nome,
      descricao: formData.descricao,
      preco_unitario: parseFloat(formData.preco_unitario) || 0,
      unidade_medida: formData.unidade_medida,
      fornecedor: formData.fornecedor,
      link_compra: formData.link_compra,
      observacoes: formData.observacoes,
      negocio_id: negocioId,
      updated_at: new Date().toISOString(),
    }

    let insumoId = currentInsumo?.id

    if (editing && insumoId) {
      const { error } = await supabase.from('insumos').update(insumoData).eq('id', insumoId)
      if (error) {
        setSaving(false)
        setFeedbackError('Erro ao atualizar insumo: ' + error.message)
        return
      }
    } else {
      const { data, error } = await supabase
        .from('insumos')
        .insert([insumoData])
        .select('id')
      if (error) {
        setSaving(false)
        setFeedbackError('Erro ao cadastrar insumo: ' + error.message)
        return
      }
      insumoId = data?.[0]?.id
    }

    if (insumoId) {
      await supabase.from('insumo_etiquetas').delete().eq('insumo_id', insumoId)
      if (selectedEtiquetas.length > 0) {
        const etiquetasInsert = selectedEtiquetas.map((etiquetaId) => ({
          insumo_id: insumoId,
          etiqueta_id: etiquetaId,
        }))
        await supabase.from('insumo_etiquetas').insert(etiquetasInsert)
      }
    }

    setSaving(false)
    setOpenForm(false)
    await loadData()
  }

  const handleDelete = async (id: string) => {
    if (!window.confirm('Deseja realmente excluir este insumo?')) return
    setFeedbackError('')
    await supabase.from('insumo_etiquetas').delete().eq('insumo_id', id)
    const { error } = await supabase.from('insumos').delete().eq('id', id)
    if (error) {
      setFeedbackError('Erro ao excluir insumo: ' + error.message)
      return
    }
    await loadData()
  }

  const handleCreateEtiqueta = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!novaEtiquetaNome.trim()) return
    const { error } = await supabase.from('etiquetas').insert([
      {
        nome: novaEtiquetaNome.trim(),
        cor: novaEtiquetaCor,
        negocio_id: negocioId,
      },
    ])
    if (error) {
      setFeedbackError('Erro ao criar etiqueta: ' + error.message)
      return
    }
    setNovaEtiquetaNome('')
    await loadData()
  }

  const handleDeleteEtiqueta = async (id: string) => {
    if (!window.confirm('Excluir esta etiqueta?')) return
    const { error } = await supabase.from('etiquetas').delete().eq('id', id)
    if (error) {
      setFeedbackError('Erro ao excluir etiqueta: ' + error.message)
      return
    }
    setSelectedEtiquetas((prev) => prev.filter((item) => item !== id))
    await loadData()
  }

  const termo = busca.trim().toLowerCase()
  const insumosFiltrados = insumos.filter((insumo) => {
    const matchTexto =
      !termo ||
      insumo.nome.toLowerCase().includes(termo) ||
      (insumo.fornecedor || '').toLowerCase().includes(termo)
    const matchTag = !filtroEtiqueta || insumo.etiqueta_ids.includes(filtroEtiqueta)
    return matchTexto && matchTag
  })

  if (loading) return <div className="text-center py-8">Carregando...</div>

  return (
    <div className="max-w-7xl mx-auto py-4 px-4 sm:px-6 lg:px-8">
      <div className="flex flex-col lg:flex-row lg:justify-between lg:items-center gap-4 mb-6">
        <h1 className="text-2xl font-bold text-secondary">Insumos</h1>
        <div className="flex flex-wrap gap-3 w-full lg:w-auto">
          <div className="relative flex-1 min-w-[200px]">
            <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              type="text"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar insumo ou fornecedor..."
              className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent text-sm"
            />
          </div>
          <select
            value={filtroEtiqueta}
            onChange={(e) => setFiltroEtiqueta(e.target.value)}
            className="border border-gray-300 bg-white rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary min-w-[180px]"
          >
            <option value="">Todas as etiquetas</option>
            {etiquetas.map((etq) => (
              <option key={etq.id} value={etq.id}>
                {etq.nome}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setOpenEtiquetasModal(true)}
            className="bg-white border border-secondary text-secondary px-4 py-2.5 rounded-lg hover:bg-gray-100 transition text-sm font-medium cursor-pointer whitespace-nowrap"
          >
            Etiquetas
          </button>
          <button
            type="button"
            onClick={handleOpenForm}
            className="bg-primary text-white px-5 py-2.5 rounded-lg hover:bg-secondary transition cursor-pointer font-medium flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
            Novo Insumo
          </button>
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
                <th className="p-4 text-sm font-medium text-gray-600">Nome</th>
                <th className="p-4 text-sm font-medium text-gray-600 hidden md:table-cell">Unidade</th>
                <th className="p-4 text-sm font-medium text-gray-600 hidden md:table-cell">Preço Unit.</th>
                <th className="p-4 text-sm font-medium text-gray-600 hidden lg:table-cell">Fornecedor</th>
                <th className="p-4 text-sm font-medium text-gray-600">Etiquetas</th>
                <th className="p-4 text-sm font-medium text-gray-600 text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {insumosFiltrados.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-gray-500">
                    Nenhum insumo cadastrado.
                  </td>
                </tr>
              ) : (
                insumosFiltrados.map((insumo) => (
                  <tr key={insumo.id} className="border-b border-gray-100 hover:bg-gray-50 transition-colors">
                    <td className="p-4">
                      <div className="font-medium text-secondary">{insumo.nome}</div>
                      {insumo.fornecedor && (
                        <div className="text-xs text-gray-500">Fornecedor: {insumo.fornecedor}</div>
                      )}
                      {insumo.descricao && (
                        <div className="text-xs text-gray-400 mt-1 line-clamp-1">{insumo.descricao}</div>
                      )}
                    </td>
                    <td className="p-4 text-gray-600 hidden md:table-cell">{insumo.unidade_medida}</td>
                    <td className="p-4 font-medium text-secondary hidden md:table-cell">{formatBRL(insumo.preco_unitario)}</td>
                    <td className="p-4 text-gray-500 hidden lg:table-cell">{insumo.fornecedor || '-'}</td>
                    <td className="p-4">
                      {insumo.etiquetas.length === 0 ? (
                        <span className="text-xs text-gray-400">—</span>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {insumo.etiquetas.map((etq) => (
                            <span
                              key={etq.id}
                              className="inline-block px-2 py-0.5 rounded text-xs font-medium"
                              style={{
                                backgroundColor: `${etq.cor}22`,
                                color: etq.cor,
                                borderColor: `${etq.cor}55`,
                                borderWidth: '1px',
                                borderStyle: 'solid',
                              }}
                            >
                              {etq.nome}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="p-4 flex items-center justify-end gap-2">
                      {insumo.link_compra && (
                        <a
                          href={insumo.link_compra}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-accent hover:underline text-sm font-medium"
                          title="Link de compra"
                        >
                          <svg className="w-4 h-4 inline" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" /></svg>
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => handleEdit(insumo)}
                        className="px-3 py-1.5 text-xs font-medium text-secondary bg-gray-100 rounded-lg hover:bg-gray-200 transition cursor-pointer whitespace-nowrap"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(insumo.id)}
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
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setOpenForm(false)} role="dialog" aria-modal="true" aria-labelledby="insumo-form-title">
          <div className="bg-white text-secondary p-6 rounded-xl w-full max-w-md max-h-[90vh] overflow-y-auto shadow-xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 id="insumo-form-title" className="text-xl font-bold">{editing ? 'Editar Insumo' : 'Novo Insumo'}</h2>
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
                <label htmlFor="nome" className="block text-sm font-medium mb-1">Nome *</label>
                <input
                  id="nome"
                  type="text"
                  value={formData.nome}
                  onChange={(e) => setFormData({ ...formData, nome: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
                  required
                  autoFocus
                />
              </div>
              <div>
                <label htmlFor="descricao" className="block text-sm font-medium mb-1">Descrição</label>
                <textarea
                  id="descricao"
                  value={formData.descricao}
                  onChange={(e) => setFormData({ ...formData, descricao: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
                  rows={2}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="preco_unitario" className="block text-sm font-medium mb-1">Preço Unitário (R$) *</label>
                  <input
                    id="preco_unitario"
                    type="number"
                    step="0.01"
                    min="0"
                    value={formData.preco_unitario}
                    onChange={(e) => setFormData({ ...formData, preco_unitario: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="unidade_medida" className="block text-sm font-medium mb-1">Unidade</label>
                  <select
                    id="unidade_medida"
                    value={formData.unidade_medida}
                    onChange={(e) => setFormData({ ...formData, unidade_medida: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
                  >
                    <option value="unidade">Unidade</option>
                    <option value="gramas">Gramas</option>
                    <option value="metros">Metros</option>
                    <option value="novelos">Novelos</option>
                  </select>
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
              <div>
                <label htmlFor="link_compra" className="block text-sm font-medium mb-1">Link de Compra</label>
                <input
                  id="link_compra"
                  type="url"
                  value={formData.link_compra}
                  onChange={(e) => setFormData({ ...formData, link_compra: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
                  placeholder="https://..."
                />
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

              <div className="border-t pt-4">
                <div className="flex justify-between items-center mb-2">
                  <label className="block text-sm font-medium">Etiquetas</label>
                  <button
                    type="button"
                    onClick={() => setOpenEtiquetasModal(true)}
                    className="text-xs text-primary hover:underline cursor-pointer"
                  >
                    + Criar etiqueta
                  </button>
                </div>
                {etiquetas.length === 0 ? (
                  <p className="text-xs text-gray-500">Nenhuma etiqueta cadastrada ainda.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {etiquetas.map((etiqueta) => (
                      <button
                        key={etiqueta.id}
                        type="button"
                        onClick={() => toggleEtiqueta(etiqueta.id)}
                        className={`px-3 py-1 rounded text-sm border transition cursor-pointer ${
                          selectedEtiquetas.includes(etiqueta.id)
                            ? 'bg-primary text-white border-primary'
                            : 'bg-white text-secondary border-gray-300 hover:border-primary'
                        }`}
                      >
                        {etiqueta.nome}
                      </button>
                    ))}
                  </div>
                )}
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

      {openEtiquetasModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setOpenEtiquetasModal(false)} role="dialog" aria-modal="true" aria-labelledby="etiquetas-modal-title">
          <div className="bg-white text-secondary p-6 rounded-xl w-full max-w-md shadow-xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 id="etiquetas-modal-title" className="text-xl font-bold">Gerenciar Etiquetas</h2>
              <button
                type="button"
                onClick={() => setOpenEtiquetasModal(false)}
                className="text-gray-400 hover:text-gray-600 text-2xl leading-none px-2 cursor-pointer"
                aria-label="Fechar"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleCreateEtiqueta} className="flex gap-2 mb-4">
              <input
                type="text"
                value={novaEtiquetaNome}
                onChange={(e) => setNovaEtiquetaNome(e.target.value)}
                placeholder="Nome da etiqueta (ex: Fio, Agulha)"
                className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                required
              />
              <input
                type="color"
                value={novaEtiquetaCor}
                onChange={(e) => setNovaEtiquetaCor(e.target.value)}
                className="w-10 h-10 border border-gray-300 rounded-lg cursor-pointer"
                title="Cor da etiqueta"
              />
              <button
                type="submit"
                className="bg-primary text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-secondary transition cursor-pointer whitespace-nowrap"
              >
                Criar
              </button>
            </form>

            <div className="space-y-2 max-h-60 overflow-y-auto">
              {etiquetas.length === 0 ? (
                <p className="text-sm text-gray-500 text-center py-4">Nenhuma etiqueta cadastrada.</p>
              ) : (
                etiquetas.map((etq) => (
                  <div key={etq.id} className="flex items-center justify-between border border-gray-200 rounded-lg px-3 py-2">
                    <div className="flex items-center gap-2">
                      <span className="w-3 h-3 rounded-full inline-block" style={{ backgroundColor: etq.cor }} />
                      <span className="text-sm font-medium">{etq.nome}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteEtiqueta(etq.id)}
                      className="text-red-500 hover:underline text-xs cursor-pointer"
                    >
                      Excluir
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}