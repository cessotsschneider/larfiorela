'use client'

import { useState, useEffect, useCallback } from 'react'
import { supabase } from '@/lib/supabaseClient'
import { useAuth } from '@/lib/auth'
import { formatBRL, formatSupabaseError } from '@/lib/format'

interface Produto {
  id: string
  nome: string
  preco_unitario: number
  descricao?: string | null
  ativo: boolean
}

const emptyForm = {
  nome: '',
  preco_unitario: '',
  descricao: '',
  ativo: true,
}

async function queryProdutos(negocioId: string) {
  return supabase
    .from('produtos')
    .select('id, nome, preco_unitario, descricao, ativo')
    .eq('negocio_id', negocioId)
    .order('nome')
}

export default function ProdutosPage() {
  const { negocioId } = useAuth()
  const [produtos, setProdutos] = useState<Produto[]>([])
  const [busca, setBusca] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [feedbackError, setFeedbackError] = useState('')

  const [openForm, setOpenForm] = useState(false)
  const [editing, setEditing] = useState(false)
  const [currentProduto, setCurrentProduto] = useState<Produto | null>(null)
  const [formData, setFormData] = useState(emptyForm)

  const fetchProdutos = useCallback(async () => {
    if (!negocioId) return
    const { data, error } = await queryProdutos(negocioId)
    if (error) {
      setFeedbackError(formatSupabaseError('Não foi possível carregar os produtos', error))
    } else {
      setFeedbackError('')
      setProdutos(
        (data || []).map((p) => ({
          ...p,
          preco_unitario: Number(p.preco_unitario) || 0,
        }))
      )
    }
    setLoading(false)
  }, [negocioId])

  useEffect(() => {
    if (!negocioId) return
    let active = true
    queryProdutos(negocioId).then(({ data, error }) => {
      if (!active) return
      if (error) {
        setFeedbackError(formatSupabaseError('Não foi possível carregar os produtos', error))
      } else {
        setFeedbackError('')
        setProdutos(
          (data || []).map((p) => ({
            ...p,
            preco_unitario: Number(p.preco_unitario) || 0,
          }))
        )
      }
      setLoading(false)
    })
    return () => {
      active = false
    }
  }, [negocioId])

  const handleOpenForm = () => {
    setFeedbackError('')
    setEditing(false)
    setCurrentProduto(null)
    setFormData(emptyForm)
    setOpenForm(true)
  }

  const handleEdit = (produto: Produto) => {
    setFeedbackError('')
    setEditing(true)
    setCurrentProduto(produto)
    setFormData({
      nome: produto.nome,
      preco_unitario: produto.preco_unitario.toString(),
      descricao: produto.descricao || '',
      ativo: produto.ativo,
    })
    setOpenForm(true)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!negocioId) return
    setSaving(true)
    setFeedbackError('')

    const payload = {
      negocio_id: negocioId,
      nome: formData.nome.trim(),
      preco_unitario: parseFloat(formData.preco_unitario) || 0,
      descricao: formData.descricao.trim() || null,
      ativo: formData.ativo,
      updated_at: new Date().toISOString(),
    }

    const { error } =
      editing && currentProduto
        ? await supabase.from('produtos').update(payload).eq('id', currentProduto.id)
        : await supabase.from('produtos').insert([payload])

    setSaving(false)

    if (error) {
      setFeedbackError(formatSupabaseError('Erro ao salvar produto', error))
      return
    }

    setOpenForm(false)
    await fetchProdutos()
  }

  const handleDelete = async (id: string) => {
    if (!window.confirm('Deseja realmente excluir este produto? Vendas antigas manterão o nome registrado.')) {
      return
    }
    setFeedbackError('')
    const { error } = await supabase.from('produtos').delete().eq('id', id)
    if (error) {
      setFeedbackError(formatSupabaseError('Erro ao excluir produto', error))
      return
    }
    await fetchProdutos()
  }

  const termo = busca.trim().toLowerCase()
  const produtosFiltrados = termo
    ? produtos.filter(
        (p) =>
          p.nome.toLowerCase().includes(termo) ||
          (p.descricao || '').toLowerCase().includes(termo)
      )
    : produtos

  if (loading) {
    return (
      <div className="min-h-[40vh] flex items-center justify-center">
        <div className="animate-spin rounded-full h-10 w-10 border-3 border-primary border-t-transparent"></div>
      </div>
    )
  }

  return (
    <div className="max-w-7xl mx-auto py-4">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-secondary">Produtos</h1>
          <p className="text-sm text-gray-500">
            Cadastre seus produtos e valores para selecioná-los rapidamente nas vendas.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <input
            type="text"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar produto..."
            className="border border-gray-300 bg-white rounded-lg px-3 py-2 text-sm w-60 focus:outline-none focus:ring-2 focus:ring-primary"
          />
          <button
            type="button"
            onClick={handleOpenForm}
            className="bg-primary text-white px-5 py-2 rounded-lg hover:bg-secondary transition cursor-pointer shrink-0 font-medium"
          >
            + Novo Produto
          </button>
        </div>
      </div>

      {feedbackError && (
        <div className="mb-4 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
          {feedbackError}
        </div>
      )}

      <div className="bg-white text-secondary rounded-lg shadow-sm border border-gray-100 overflow-x-auto">
        <table className="w-full text-left">
          <thead className="bg-gray-50 border-b border-gray-100">
            <tr>
              <th className="p-4 text-xs font-semibold text-gray-600 uppercase tracking-wider">Produto</th>
              <th className="p-4 text-xs font-semibold text-gray-600 uppercase tracking-wider">Descrição</th>
              <th className="p-4 text-xs font-semibold text-gray-600 uppercase tracking-wider">Valor Padrão</th>
              <th className="p-4 text-xs font-semibold text-gray-600 uppercase tracking-wider">Status</th>
              <th className="p-4 text-xs font-semibold text-gray-600 uppercase tracking-wider">Ações</th>
            </tr>
          </thead>
          <tbody>
            {produtosFiltrados.length === 0 ? (
              <tr>
                <td colSpan={5} className="p-8 text-center text-gray-500">
                  Nenhum produto encontrado.
                </td>
              </tr>
            ) : (
              produtosFiltrados.map((produto) => (
                <tr key={produto.id} className="border-b border-gray-50 hover:bg-gray-50 transition-colors">
                  <td className="p-4 font-medium">{produto.nome}</td>
                  <td className="p-4 text-sm text-gray-600">{produto.descricao || '-'}</td>
                  <td className="p-4 font-semibold text-secondary">{formatBRL(produto.preco_unitario)}</td>
                  <td className="p-4">
                    <span
                      className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${
                        produto.ativo ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'
                      }`}
                    >
                      {produto.ativo ? 'Ativo' : 'Inativo'}
                    </span>
                  </td>
                  <td className="p-4 flex gap-3">
                    <button
                      type="button"
                      onClick={() => handleEdit(produto)}
                      className="text-primary hover:underline text-sm font-medium cursor-pointer"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(produto.id)}
                      className="text-red-500 hover:underline text-sm font-medium cursor-pointer"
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

      {openForm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white text-secondary p-6 rounded-xl w-full max-w-md shadow-xl">
            <h2 className="text-xl font-bold mb-4">
              {editing ? 'Editar Produto' : 'Novo Produto'}
            </h2>
            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Nome do Produto *</label>
                <input
                  type="text"
                  value={formData.nome}
                  onChange={(e) => setFormData({ ...formData, nome: e.target.value })}
                  className="w-full border border-gray-300 rounded px-3 py-2"
                  placeholder="Ex: Tapete Floral, Jogo de Banheiro..."
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Valor Padrão (R$) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={formData.preco_unitario}
                  onChange={(e) => setFormData({ ...formData, preco_unitario: e.target.value })}
                  className="w-full border border-gray-300 rounded px-3 py-2"
                  placeholder="0,00"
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
                  placeholder="Tamanho, material ou detalhes..."
                />
              </div>
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.ativo}
                  onChange={(e) => setFormData({ ...formData, ativo: e.target.checked })}
                  className="rounded border-gray-300"
                />
                <span>Produto ativo para novas vendas</span>
              </label>

              <div className="flex justify-end gap-2 pt-4">
                <button
                  type="button"
                  onClick={() => setOpenForm(false)}
                  className="bg-gray-200 text-secondary px-4 py-2 rounded hover:bg-gray-300 transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="bg-primary text-white px-6 py-2 rounded hover:bg-secondary transition disabled:opacity-50 cursor-pointer"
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
