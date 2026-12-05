'use client'

import { useState, useEffect } from 'react'
import { supabase } from '@/lib/supabaseClient'

interface Insumo {
  id: string
  nome: string
  descricao?: string | null
  preco_unitario: number
  unidade_medida: string
  estoque_atual: number
  estoque_minimo: number
  fornecedor?: string | null
  etiquetas?: string[]
}

interface Etiqueta {
  id: string
  nome: string
  cor: string
}

export default function InsumosPage() {
  const [insumos, setInsumos] = useState<Insumo[]>([])
  const [etiquetas, setEtiquetas] = useState<Etiqueta[]>([])
  const [loading, setLoading] = useState(true)
  const [openForm, setOpenForm] = useState(false)
  const [editing, setEditing] = useState(false)
  const [currentInsumo, setCurrentInsumo] = useState<Insumo | null>(null)
  const [selectedEtiquetas, setSelectedEtiquetas] = useState<string[]>([])
  const [formData, setFormData] = useState({
    nome: '',
    descricao: '',
    preco_unitario: '',
    unidade_medida: 'unidade',
    estoque_atual: '0',
    estoque_minimo: '0',
    fornecedor: '',
  })

  useEffect(() => {
    fetchEtiquetas()
    fetchInsumos()
  }, [])

  const fetchEtiquetas = async () => {
    const { data } = await supabase.from('etiquetas').select('*')
    if (data) setEtiquetas(data)
  }

  const fetchInsumos = async () => {
    const { data } = await supabase.from('insumos').select('*').order('nome')
    if (!data) return

    const insumosComEtiquetas = await Promise.all(
      data.map(async (insumo: any) => {
        const { data: links } = await supabase
          .from('insumo_etiquetas')
          .select('etiqueta_id')
          .eq('insumo_id', insumo.id)

        const ids = links?.map((l: any) => l.etiqueta_id) || []
        const nomesEtiquetas = etiquetas
          .filter((e) => ids.includes(e.id))
          .map((e) => e.nome)

        return {
          ...insumo,
          etiquetas: nomesEtiquetas,
        }
      })
    )

    setInsumos(insumosComEtiquetas as Insumo[])
    setLoading(false)
  }

  const toggleEtiqueta = (etiquetaId: string) => {
    setSelectedEtiquetas((prev) =>
      prev.includes(etiquetaId)
        ? prev.filter((id) => id !== etiquetaId)
        : [...prev, etiquetaId]
    )
  }

  const handleOpenForm = () => {
    setEditing(false)
    setCurrentInsumo(null)
    setSelectedEtiquetas([])
    setFormData({
      nome: '',
      descricao: '',
      preco_unitario: '',
      unidade_medida: 'unidade',
      estoque_atual: '0',
      estoque_minimo: '0',
      fornecedor: '',
    })
    setOpenForm(true)
  }

  const handleEdit = (insumo: Insumo) => {
    setEditing(true)
    setCurrentInsumo(insumo)
    setSelectedEtiquetas(insumo.etiquetas || [])
    setFormData({
      nome: insumo.nome,
      descricao: insumo.descricao || '',
      preco_unitario: insumo.preco_unitario.toString(),
      unidade_medida: insumo.unidade_medida,
      estoque_atual: insumo.estoque_atual.toString(),
      estoque_minimo: insumo.estoque_minimo.toString(),
      fornecedor: insumo.fornecedor || '',
    })
    setOpenForm(true)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()

    const insumoData = {
      nome: formData.nome,
      descricao: formData.descricao,
      preco_unitario: parseFloat(formData.preco_unitario),
      unidade_medida: formData.unidade_medida,
      estoque_atual: parseFloat(formData.estoque_atual),
      estoque_minimo: parseFloat(formData.estoque_minimo),
      fornecedor: formData.fornecedor,
    }

    let insumoId = currentInsumo?.id

    if (editing && insumoId) {
      await supabase.from('insumos').update(insumoData).eq('id', insumoId)
    } else {
      const { data } = await supabase
        .from('insumos')
        .insert([insumoData])
        .select('id')
      insumoId = data?.[0]?.id
    }

    // Salvar etiquetas
    if (insumoId) {
      await supabase.from('insumo_etiquetas').delete().eq('insumo_id', insumoId)
      const etiquetasInsert = selectedEtiquetas.map((etiquetaId) => ({
        insumo_id: insumoId,
        etiqueta_id: etiquetaId,
      }))
      if (etiquetasInsert.length > 0) {
        await supabase.from('insumo_etiquetas').insert(etiquetasInsert)
      }
    }

    setOpenForm(false)
    fetchInsumos()
  }

  const handleDelete = async (id: string) => {
    if (window.confirm('Deseja realmente excluir este insumo?')) {
      await supabase.from('insumo_etiquetas').delete().eq('insumo_id', id)
      await supabase.from('insumos').delete().eq('id', id)
      fetchInsumos()
    }
  }

  if (loading) return <div className="text-center py-8">Carregando...</div>

  return (
    <div className="max-w-7xl mx-auto py-8">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-secondary">Insumos</h1>
        <button
          onClick={handleOpenForm}
          className="bg-primary text-white px-6 py-2 rounded-lg hover:bg-secondary transition"
        >
          + Novo Insumo
        </button>
      </div>

      <div className="bg-white text-secondary rounded-lg shadow overflow-hidden">
        <table className="w-full text-left">
          <thead className="bg-gray-100">
            <tr>
              <th className="p-4">Nome</th>
              <th className="p-4">Unidade</th>
              <th className="p-4">Preço Unit.</th>
              <th className="p-4">Estoque Atual</th>
              <th className="p-4">Mínimo</th>
              <th className="p-4">Etiquetas</th>
              <th className="p-4">Ações</th>
            </tr>
          </thead>
          <tbody>
            {insumos.map((insumo) => (
              <tr key={insumo.id} className="border-b hover:bg-gray-50">
                <td className="p-4 font-medium">{insumo.nome}</td>
                <td className="p-4">{insumo.unidade_medida}</td>
                <td className="p-4">R$ {insumo.preco_unitario.toFixed(2)}</td>
                <td className="p-4">{insumo.estoque_atual}</td>
                <td className="p-4">{insumo.estoque_minimo}</td>
                <td className="p-4">
                  {insumo.etiquetas?.map((etq, i) => (
                    <span key={i} className="inline-block px-2 py-1 bg-primary/20 text-primary rounded text-xs mb-1 mr-1">
                      {etq}
                    </span>
                  ))}
                </td>
                <td className="p-4 flex gap-2">
                  <button
                    onClick={() => handleEdit(insumo)}
                    className="text-primary hover:underline text-sm"
                  >
                    Editar
                  </button>
                  <button
                    onClick={() => handleDelete(insumo.id)}
                    className="text-red-500 hover:underline text-sm"
                  >
                    Excluir
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {openForm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white text-secondary p-6 rounded-lg w-full max-w-md max-h-screen overflow-y-auto">
            <h2 className="text-xl font-bold mb-4">
              {editing ? 'Editar Insumo' : 'Novo Insumo'}
            </h2>
            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Nome</label>
                <input
                  type="text"
                  value={formData.nome}
                  onChange={(e) => setFormData({ ...formData, nome: e.target.value })}
                  className="w-full border border-gray-300 rounded px-3 py-2"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Descrição</label>
                <textarea
                  value={formData.descricao}
                  onChange={(e) => setFormData({ ...formData, descricao: e.target.value })}
                  className="w-full border border-gray-300 rounded px-3 py-2"
                  rows={2}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Preço Unitário (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={formData.preco_unitario}
                    onChange={(e) => setFormData({ ...formData, preco_unitario: e.target.value })}
                    className="w-full border border-gray-300 rounded px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Unidade</label>
                  <select
                    value={formData.unidade_medida}
                    onChange={(e) => setFormData({ ...formData, unidade_medida: e.target.value })}
                    className="w-full border border-gray-300 rounded px-3 py-2"
                  >
                    <option value="unidade">Unidade</option>
                    <option value="gramas">Gramas</option>
                    <option value="metros">Metros</option>
                    <option value="novelos">Novelos</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Estoque Atual</label>
                  <input
                    type="number"
                    value={formData.estoque_atual}
                    onChange={(e) => setFormData({ ...formData, estoque_atual: e.target.value })}
                    className="w-full border border-gray-300 rounded px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Estoque Mínimo</label>
                  <input
                    type="number"
                    value={formData.estoque_minimo}
                    onChange={(e) => setFormData({ ...formData, estoque_minimo: e.target.value })}
                    className="w-full border border-gray-300 rounded px-3 py-2"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Fornecedor</label>
                <input
                  type="text"
                  value={formData.fornecedor}
                  onChange={(e) => setFormData({ ...formData, fornecedor: e.target.value })}
                  className="w-full border border-gray-300 rounded px-3 py-2"
                />
              </div>

              <div className="border-t pt-4 mb-2">
                <label className="block text-sm font-medium mb-3">Etiquetas</label>
                <div className="flex flex-wrap gap-2">
                  {etiquetas.map((etiqueta) => (
                    <button
                      key={etiqueta.id}
                      type="button"
                      onClick={() => toggleEtiqueta(etiqueta.id)}
                      className={`px-3 py-1 rounded text-sm border transition ${
                        selectedEtiquetas.includes(etiqueta.id)
                          ? 'bg-primary text-white border-primary'
                          : 'bg-white text-secondary border-gray-300 hover:border-primary'
                      }`}
                    >
                      {etiqueta.nome}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-4">
                <button
                  type="button"
                  onClick={() => setOpenForm(false)}
                  className="bg-gray-200 text-secondary px-4 py-2 rounded hover:bg-gray-300 transition"
                >
                  Cancelar
                </button>
                <button type="submit" className="bg-primary text-white px-6 py-2 rounded hover:bg-secondary transition">
                  Salvar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}