'use client'

import { useState, useEffect, useCallback } from 'react'
import { supabase } from '@/lib/supabaseClient'
import { formatSupabaseError } from '@/lib/format'

interface Cliente {
  id: string
  nome: string
  telefone?: string | null
  email?: string | null
  endereco?: string | null
  cidade?: string | null
  estado?: string | null
  cep?: string | null
  observacoes?: string | null
}

const emptyForm = {
  nome: '',
  telefone: '',
  email: '',
  endereco: '',
  cidade: '',
  estado: '',
  cep: '',
  observacoes: '',
}

async function queryClientes() {
  return supabase.from('clientes').select('*').order('nome')
}

export default function ClientesPage() {
  const [clientes, setClientes] = useState<Cliente[]>([])
  const [busca, setBusca] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [feedbackError, setFeedbackError] = useState('')
  const [openForm, setOpenForm] = useState(false)
  const [editing, setEditing] = useState(false)
  const [currentCliente, setCurrentCliente] = useState<Cliente | null>(null)
  const [formData, setFormData] = useState(emptyForm)

  const fetchClientes = useCallback(async () => {
    const { data, error } = await queryClientes()
    if (error) {
      setFeedbackError(formatSupabaseError('Não foi possível carregar os clientes', error))
    } else {
      setFeedbackError('')
      if (data) setClientes(data)
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    let active = true
    queryClientes().then(({ data, error }) => {
      if (!active) return
      if (error) {
        setFeedbackError(formatSupabaseError('Não foi possível carregar os clientes', error))
      } else {
        setFeedbackError('')
        if (data) setClientes(data)
      }
      setLoading(false)
    })
    return () => {
      active = false
    }
  }, [])

  const handleOpenForm = () => {
    setFeedbackError('')
    setEditing(false)
    setCurrentCliente(null)
    setFormData(emptyForm)
    setOpenForm(true)
  }

  const handleEdit = (cliente: Cliente) => {
    setFeedbackError('')
    setEditing(true)
    setCurrentCliente(cliente)
    setFormData({
      nome: cliente.nome,
      telefone: cliente.telefone || '',
      email: cliente.email || '',
      endereco: cliente.endereco || '',
      cidade: cliente.cidade || '',
      estado: cliente.estado || '',
      cep: cliente.cep || '',
      observacoes: cliente.observacoes || '',
    })
    setOpenForm(true)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setFeedbackError('')

    const payload = {
      ...formData,
      estado: formData.estado.toUpperCase().slice(0, 2),
    }

    const { error } =
      editing && currentCliente
        ? await supabase
            .from('clientes')
            .update({ ...payload, updated_at: new Date().toISOString() })
            .eq('id', currentCliente.id)
        : await supabase.from('clientes').insert([payload])

    setSaving(false)

    if (error) {
      setFeedbackError('Erro ao salvar cliente: ' + error.message)
      return
    }

    setOpenForm(false)
    await fetchClientes()
  }

  const handleDelete = async (id: string) => {
    if (!window.confirm('Deseja realmente excluir este cliente?')) return
    setFeedbackError('')

    const { error } = await supabase.from('clientes').delete().eq('id', id)
    if (error) {
      setFeedbackError(
        'Não foi possível excluir este cliente (verifique se existem vendas vinculadas a ele).'
      )
      return
    }
    await fetchClientes()
  }

  const termo = busca.trim().toLowerCase()
  const clientesFiltrados = termo
    ? clientes.filter(
        (c) =>
          c.nome.toLowerCase().includes(termo) ||
          (c.telefone || '').toLowerCase().includes(termo) ||
          (c.cidade || '').toLowerCase().includes(termo)
      )
    : clientes

  if (loading) return <div className="text-center py-8">Carregando...</div>

  return (
    <div className="max-w-7xl mx-auto py-4">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 mb-6">
        <h1 className="text-2xl font-bold text-secondary">Clientes</h1>
        <div className="flex gap-3">
          <input
            type="text"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por nome, telefone ou cidade..."
            className="border border-gray-300 bg-white rounded-lg px-3 py-2 text-sm w-64"
          />
          <button
            type="button"
            onClick={handleOpenForm}
            className="bg-primary text-white px-5 py-2 rounded-lg hover:bg-secondary transition cursor-pointer shrink-0"
          >
            + Novo Cliente
          </button>
        </div>
      </div>

      {feedbackError && (
        <div className="mb-4 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
          {feedbackError}
        </div>
      )}

      <div className="bg-white text-secondary rounded-lg shadow overflow-x-auto">
        <table className="w-full text-left">
          <thead className="bg-gray-100">
            <tr>
              <th className="p-4">Nome</th>
              <th className="p-4">Telefone</th>
              <th className="p-4">Email</th>
              <th className="p-4">Cidade/Estado</th>
              <th className="p-4">Ações</th>
            </tr>
          </thead>
          <tbody>
            {clientesFiltrados.length === 0 ? (
              <tr>
                <td colSpan={5} className="p-6 text-center text-gray-500">
                  Nenhum cliente encontrado.
                </td>
              </tr>
            ) : (
              clientesFiltrados.map((cliente) => (
                <tr key={cliente.id} className="border-b hover:bg-gray-50">
                  <td className="p-4 font-medium">{cliente.nome}</td>
                  <td className="p-4">{cliente.telefone || '-'}</td>
                  <td className="p-4">{cliente.email || '-'}</td>
                  <td className="p-4">
                    {cliente.cidade || '-'} / {cliente.estado || '-'}
                  </td>
                  <td className="p-4 flex gap-3">
                    <button
                      type="button"
                      onClick={() => handleEdit(cliente)}
                      className="text-primary hover:underline text-sm font-medium cursor-pointer"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(cliente.id)}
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
          <div className="bg-white text-secondary p-6 rounded-xl w-full max-w-md max-h-[90vh] overflow-y-auto shadow-xl">
            <h2 className="text-xl font-bold mb-4">
              {editing ? 'Editar Cliente' : 'Novo Cliente'}
            </h2>
            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Nome *</label>
                <input
                  type="text"
                  value={formData.nome}
                  onChange={(e) => setFormData({ ...formData, nome: e.target.value })}
                  className="w-full border border-gray-300 rounded px-3 py-2"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Telefone</label>
                  <input
                    type="tel"
                    value={formData.telefone}
                    onChange={(e) => setFormData({ ...formData, telefone: e.target.value })}
                    className="w-full border border-gray-300 rounded px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Email</label>
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full border border-gray-300 rounded px-3 py-2"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Endereço</label>
                <input
                  type="text"
                  value={formData.endereco}
                  onChange={(e) => setFormData({ ...formData, endereco: e.target.value })}
                  className="w-full border border-gray-300 rounded px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Cidade</label>
                  <input
                    type="text"
                    value={formData.cidade}
                    onChange={(e) => setFormData({ ...formData, cidade: e.target.value })}
                    className="w-full border border-gray-300 rounded px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Estado</label>
                  <input
                    type="text"
                    value={formData.estado}
                    onChange={(e) => setFormData({ ...formData, estado: e.target.value.toUpperCase() })}
                    className="w-full border border-gray-300 rounded px-3 py-2"
                    maxLength={2}
                    placeholder="SP"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">CEP</label>
                  <input
                    type="text"
                    value={formData.cep}
                    onChange={(e) => setFormData({ ...formData, cep: e.target.value })}
                    className="w-full border border-gray-300 rounded px-3 py-2"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Observações</label>
                <textarea
                  value={formData.observacoes}
                  onChange={(e) => setFormData({ ...formData, observacoes: e.target.value })}
                  className="w-full border border-gray-300 rounded px-3 py-2"
                  rows={2}
                />
              </div>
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
