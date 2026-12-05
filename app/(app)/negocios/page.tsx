'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import { supabase } from '@/lib/supabaseClient'
import { formatSupabaseError } from '@/lib/format'
import { useAuth } from '@/lib/auth'

interface Negocio {
  id: string
  nome: string
  descricao?: string | null
  cor_tema: string
  ativo: boolean
  data_criacao: string
}

export default function NegociosPage() {
  const { negocioId, selectNegocio, logout, isAuthenticated, loading: authLoading } = useAuth()
  const [negocios, setNegocios] = useState<Negocio[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [feedbackError, setFeedbackError] = useState('')
  const [openForm, setOpenForm] = useState(false)
  const [editing, setEditing] = useState(false)
  const [currentNegocio, setCurrentNegocio] = useState<Negocio | null>(null)
  const [formData, setFormData] = useState({
    nome: '',
    descricao: '',
    cor_tema: '#6366F1',
  })

  console.log('[NegociosPage] TOP LEVEL RENDER', { isAuthenticated, authLoading, loading, negociosCount: negocios.length })

  const fetchNegocios = async () => {
    console.log('[NegociosPage] Fetching negocios...', { isAuthenticated })
    const { data, error } = await supabase
      .from('negocios')
      .select('*')
      .eq('ativo', true)
      .order('data_criacao', { ascending: false })

    console.log('[NegociosPage] Supabase response:', { data, error })
    if (error) {
      setFeedbackError(formatSupabaseError('Erro ao carregar negócios', error))
    } else {
      setFeedbackError('')
      if (data) setNegocios(data)
    }
    setLoading(false)
  }

  useEffect(() => {
    console.log('[NegociosPage] useEffect triggered', { isAuthenticated, authLoading })
    if (isAuthenticated) {
      fetchNegocios()
    }
  }, [isAuthenticated, authLoading])

  // Debug render
  console.log('[NegociosPage] Render:', { isAuthenticated, loading, negociosCount: negocios.length, feedbackError })

  const handleOpenForm = () => {
    setFeedbackError('')
    setEditing(false)
    setCurrentNegocio(null)
    setFormData({ nome: '', descricao: '', cor_tema: '#6366F1' })
    setOpenForm(true)
  }

  const handleEdit = (negocio: Negocio) => {
    setFeedbackError('')
    setEditing(true)
    setCurrentNegocio(negocio)
    setFormData({
      nome: negocio.nome,
      descricao: negocio.descricao || '',
      cor_tema: negocio.cor_tema,
    })
    setOpenForm(true)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setFeedbackError('')

    const payload = {
      nome: formData.nome.trim(),
      descricao: formData.descricao.trim(),
      cor_tema: formData.cor_tema,
      updated_at: new Date().toISOString(),
    }

    const { error } = editing && currentNegocio
      ? await supabase.from('negocios').update(payload).eq('id', currentNegocio.id)
      : await supabase.from('negocios').insert([payload])

    setSaving(false)

    if (error) {
      setFeedbackError('Erro ao salvar negócio: ' + error.message)
      return
    }

    setOpenForm(false)
    await fetchNegocios()
  }

  const handleDelete = async (id: string) => {
    if (!window.confirm('Deseja realmente excluir este negócio? Todas as vendas, clientes e insumos vinculados serão removidos.')) return
    setFeedbackError('')
    const { error } = await supabase.from('negocios').update({ ativo: false }).eq('id', id)
    if (error) {
      setFeedbackError('Erro ao excluir negócio: ' + error.message)
      return
    }
    await fetchNegocios()
  }

  const handleSelect = (id: string) => {
    selectNegocio(id)
  }

  if (authLoading || loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="animate-spin rounded-full h-10 w-10 border-3 border-primary border-t-transparent"></div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-secondary text-white py-6 px-4 shadow-sm">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-full overflow-hidden border border-primary bg-white shrink-0">
              <Image src="/logo.jpeg" alt="Lar Fiorela" width={44} height={44} className="w-full h-full object-cover scale-110" priority />
            </div>
            <div>
              <h1 className="text-xl font-bold leading-tight">Lar Fiorela</h1>
              <p className="text-xs text-primary">Seus Negócios</p>
            </div>
          </div>
          <button
            type="button"
            onClick={logout}
            className="px-4 py-2 text-sm text-red-200 hover:text-red-100 transition cursor-pointer whitespace-nowrap"
          >
            ↪ Sair
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-8">
        {feedbackError && (
          <div className="mb-6 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm" role="alert">
            {feedbackError}
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
          <h2 className="text-2xl font-bold text-secondary">Meus Negócios</h2>
          <button
            type="button"
            onClick={handleOpenForm}
            className="bg-primary text-white px-5 py-2.5 rounded-lg hover:bg-secondary transition cursor-pointer font-medium flex items-center gap-2 shrink-0"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
            Novo Negócio
          </button>
        </div>

        {negocios.length === 0 ? (
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-12 text-center">
            <svg className="mx-auto h-16 w-16 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
            </svg>
            <h3 className="mt-4 text-lg font-medium text-secondary">Nenhum negócio cadastrado</h3>
            <p className="mt-2 text-gray-500">Crie seu primeiro negócio para começar a gerenciar.</p>
            <button
              type="button"
              onClick={handleOpenForm}
              className="mt-6 bg-primary text-white px-6 py-3 rounded-lg hover:bg-secondary transition cursor-pointer font-medium"
            >
              Criar Primeiro Negócio
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {negocios.map((negocio) => (
              <article
                key={negocio.id}
                className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden hover:shadow-md transition-shadow duration-200 flex flex-col"
                style={{ borderTop: `4px solid ${negocio.cor_tema}` }}
              >
                <div className="p-6 flex-1 flex flex-col">
                  <div className="flex items-start justify-between gap-4 mb-4">
                    <div className="flex-1 min-w-0">
                      <h3 className="text-lg font-bold text-secondary truncate">{negocio.nome}</h3>
                      {negocio.descricao && (
                        <p className="mt-1 text-sm text-gray-500 line-clamp-2">{negocio.descricao}</p>
                      )}
                    </div>
                    <div
                      className="w-3 h-3 rounded-full shrink-0 mt-1"
                      style={{ backgroundColor: negocio.cor_tema }}
                      aria-hidden="true"
                    />
                  </div>
                  <p className="text-xs text-gray-400 mb-4">
                    Criado em {new Date(negocio.data_criacao).toLocaleDateString('pt-BR')}
                  </p>
                  <div className="flex gap-2 mt-auto pt-4 border-t border-gray-100">
                    <button
                      type="button"
                      onClick={() => handleSelect(negocio.id)}
                      className="flex-1 bg-primary text-white py-2.5 rounded-lg hover:bg-secondary transition cursor-pointer font-medium text-sm"
                    >
                      Entrar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleEdit(negocio)}
                      className="px-4 py-2.5 border border-gray-300 rounded-lg hover:bg-gray-50 transition cursor-pointer text-sm font-medium text-secondary"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(negocio.id)}
                      className="px-4 py-2.5 border border-red-300 text-red-600 rounded-lg hover:bg-red-50 transition cursor-pointer text-sm font-medium"
                    >
                      Excluir
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}

        {openForm && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setOpenForm(false)} role="dialog" aria-modal="true" aria-labelledby="form-title">
            <div className="bg-white text-secondary p-6 rounded-xl w-full max-w-md max-h-[90vh] overflow-y-auto shadow-xl" onClick={e => e.stopPropagation()}>
              <div className="flex items-center justify-between mb-4">
                <h2 id="form-title" className="text-xl font-bold">{editing ? 'Editar Negócio' : 'Novo Negócio'}</h2>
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
                  <label htmlFor="nome" className="block text-sm font-medium mb-1">Nome do Negócio *</label>
                  <input
                    id="nome"
                    type="text"
                    value={formData.nome}
                    onChange={(e) => setFormData({ ...formData, nome: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
                    required
                    placeholder="Ex: Lar Fiorela Crochê"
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
                    placeholder="Descrição opcional do negócio"
                  />
                </div>
                <div>
                  <label htmlFor="cor_tema" className="block text-sm font-medium mb-1">Cor de Identificação</label>
                  <div className="flex items-center gap-3">
                    <input
                      id="cor_tema"
                      type="color"
                      value={formData.cor_tema}
                      onChange={(e) => setFormData({ ...formData, cor_tema: e.target.value })}
                      className="w-10 h-10 border border-gray-300 rounded-lg cursor-pointer"
                      title="Cor do negócio"
                    />
                    <input
                      type="text"
                      value={formData.cor_tema}
                      onChange={(e) => setFormData({ ...formData, cor_tema: e.target.value })}
                      className="flex-1 border border-gray-300 rounded-lg px-3 py-2 font-mono text-sm"
                      placeholder="#6366F1"
                    />
                  </div>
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
      </main>
    </div>
  )
}