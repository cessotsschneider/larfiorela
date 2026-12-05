'use client'

import { useState, useEffect } from 'react'
import { supabase } from '@/lib/supabaseClient'

interface Venda {
  id: string
  cliente_id: string
  cliente_nome?: string
  valor_total: number
  metodo_pagamento: 'a_vista' | 'parcela'
  data_venda: string
  parcelas_count?: number
  parcelas_pagas?: number
}

interface Cliente {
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
}

export default function VendasPage() {
  const [vendas, setVendas] = useState<Venda[]>([])
  const [clientes, setClientes] = useState<Cliente[]>([])
  const [loading, setLoading] = useState(true)
  const [openForm, setOpenForm] = useState(false)
  const [editing, setEditing] = useState(false)
  const [currentVenda, setCurrentVenda] = useState<Venda | null>(null)
  const [formData, setFormData] = useState({
    cliente_id: '',
    valor_total: '',
    metodo_pagamento: 'a_vista' as 'a_vista' | 'parcela',
    data_venda: '',
    parcelas: [] as { valor: number; data_vencimento: string }[]
  })

  useEffect(() => {
    fetchClientes()
    fetchVendas()
  }, [])

  const fetchClientes = async () => {
    const { data } = await supabase.from('clientes').select('id, nome')
    if (data) setClientes(data)
  }

  const fetchVendas = async () => {
    const { data } = await supabase
        .from('vendas')
        .select('*, clientes(nome)')
        .order('data_venda', { ascending: false })
    if (!data) return

    const vendasComClientes = data.map((v: any) => ({
      id: v.id,
      cliente_id: v.cliente_id,
      cliente_nome: v.clientes?.nome || 'Desconhecido',
      valor_total: v.valor_total,
      metodo_pagamento: v.metodo_pagamento,
      data_venda: v.data_venda,
    }))

    const parcelas = await fetchParcelasByVendaIds(data.map((v: any) => v.id))

    const vendasComParcelas = vendasComClientes.map((v: any) => {
      const vp = parcelas.filter((p: any) => p.venda_id === v.id)
      return {
        ...v,
        parcelas_count: vp.length,
        parcelas_pagas: vp.filter((p: any) => p.status === 'pago').length,
      }
    })

    setVendas(vendasComParcelas)
    setLoading(false)
  }

  const fetchParcelasByVendaIds = async (vendaIds: string[]) => {
    const { data } = await supabase
      .from('parcelas')
      .select('*')
      .in('venda_id', vendaIds)
    return data || []
  }

  const handleOpenForm = () => {
    setEditing(false)
    setCurrentVenda(null)
    setFormData({
      cliente_id: '',
      valor_total: '',
      metodo_pagamento: 'a_vista',
      data_venda: new Date().toISOString().split('T')[0],
      parcelas: [],
    })
    setOpenForm(true)
  }

  const handleEdit = (venda: Venda) => {
    setEditing(true)
    setCurrentVenda(venda)
    setFormData({
      cliente_id: venda.cliente_id,
      valor_total: venda.valor_total.toString(),
      metodo_pagamento: venda.metodo_pagamento,
      data_venda: venda.data_venda,
      parcelas: [],
    })
    setOpenForm(true)
  }

  const addParcela = () => {
    const valor = parseFloat(formData.valor_total) || 0
    const numParcelas = formData.parcelas.length + 1
    const valorParcela = parseFloat((valor / numParcelas).toFixed(2))

    const novaParcela = {
      valor: valorParcela,
      data_vencimento: '',
    }

    setFormData({
      ...formData,
      parcelas: [...formData.parcelas, novaParcela],
    })
  }

  const removeParcela = (index: number) => {
    const novo = [...formData.parcelas]
    novo.splice(index, 1)
    setFormData({ ...formData, parcelas: novo })
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()

    const vendaData = {
      cliente_id: formData.cliente_id,
      valor_total: parseFloat(formData.valor_total),
      metodo_pagamento: formData.metodo_pagamento as 'a_vista' | 'parcela',
      data_venda: formData.data_venda,
    }

    let vendaId = currentVenda?.id

    if (editing && vendaId) {
      await supabase.from('vendas').update(vendaData).eq('id', vendaId)
    } else {
      const { data } = await supabase
        .from('vendas')
        .insert([vendaData])
        .select('id')
      vendaId = data?.[0]?.id
    }

    // Se parceladas, criar parcelas
    if (formData.metodo_pagamento === 'parcela' && formData.parcelas.length > 0 && vendaId) {
      await supabase.from('parcelas').delete().eq('venda_id', vendaId)
      const parcelasInsert = formData.parcelas.map((p, i) => ({
        venda_id: vendaId,
        numero_parcela: i + 1,
        total_parcelas: formData.parcelas.length,
        valor: p.valor,
        data_vencimento: p.data_vencimento,
        status: 'pendente',
      }))
      await supabase.from('parcelas').insert(parcelasInsert)
    }

    setOpenForm(false)
    fetchVendas()
  }

  const handleDelete = async (id: string) => {
    if (window.confirm('Deseja realmente excluir esta venda?')) {
      await supabase.from('parcelas').delete().eq('venda_id', id)
      await supabase.from('vendas').delete().eq('id', id)
      fetchVendas()
    }
  }

  if (loading) return <div className="text-center py-8">Carregando...</div>

  return (
    <div className="max-w-7xl mx-auto py-8">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-secondary">Vendas</h1>
        <button
          onClick={handleOpenForm}
          className="bg-primary text-white px-6 py-2 rounded-lg hover:bg-secondary transition"
        >
          + Nova Venda
        </button>
      </div>

      <div className="bg-white text-secondary rounded-lg shadow overflow-hidden">
        <table className="w-full text-left">
          <thead className="bg-gray-100">
            <tr>
              <th className="p-4">Cliente</th>
              <th className="p-4">Valor Total</th>
              <th className="p-4">Pagamento</th>
              <th className="p-4">Data</th>
              <th className="p-4">Parcelas</th>
              <th className="p-4">Ações</th>
            </tr>
          </thead>
          <tbody>
            {vendas.map((venda) => (
              <tr key={venda.id} className="border-b hover:bg-gray-50">
                <td className="p-4 font-medium">{venda.cliente_nome}</td>
                <td className="p-4">R$ {venda.valor_total.toFixed(2)}</td>
                <td className="p-4">
                  {venda.metodo_pagamento === 'parcela' ? 'Parcelado' : 'À vista'}
                </td>
                <td className="p-4">{new Date(venda.data_venda).toLocaleDateString('pt-BR')}</td>
                <td className="p-4">
                  {venda.parcelas_pagas}/{venda.parcelas_count || 0}
                </td>
                <td className="p-4 flex gap-2">
                  <button
                    onClick={() => handleEdit(venda)}
                    className="text-primary hover:underline text-sm"
                  >
                    Editar
                  </button>
                  <button
                    onClick={() => handleDelete(venda.id)}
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
              {editing ? 'Editar Venda' : 'Nova Venda'}
            </h2>
            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Cliente</label>
                <select
                  value={formData.cliente_id}
                  onChange={(e) => setFormData({ ...formData, cliente_id: e.target.value })}
                  className="w-full border border-gray-300 rounded px-3 py-2"
                  required
                >
                  <option value="">Selecione um cliente</option>
                  {clientes.map((c) => (
                    <option key={c.id} value={c.id}>{c.nome}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Valor Total</label>
                <input
                  type="number"
                  step="0.01"
                  value={formData.valor_total}
                  onChange={(e) => setFormData({ ...formData, valor_total: e.target.value })}
                  className="w-full border border-gray-300 rounded px-3 py-2"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Método de Pagamento</label>
                <select
                  value={formData.metodo_pagamento}
                  onChange={(e) => setFormData({ ...formData, metodo_pagamento: e.target.value as 'a_vista' | 'parcela' })}
                  className="w-full border border-gray-300 rounded px-3 py-2"
                >
                  <option value="a_vista">À vista</option>
                  <option value="parcela">Parcelado</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Data da Venda</label>
                <input
                  type="date"
                  value={formData.data_venda}
                  onChange={(e) => setFormData({ ...formData, data_venda: e.target.value })}
                  className="w-full border border-gray-300 rounded px-3 py-2"
                  required
                />
              </div>

              {formData.metodo_pagamento === 'parcela' && (
                <div>
                  <div className="flex justify-between items-center mb-2">
                    <label className="block text-sm font-medium">Parcelas</label>
                    <button
                      type="button"
                      onClick={addParcela}
                      className="text-primary text-sm hover:underline"
                    >
                      + Adicionar parcela
                    </button>
                  </div>
                  {formData.parcelas.map((p, i) => (
                    <div key={i} className="grid grid-cols-2 gap-3 mb-2 border-b border-gray-200 pb-2">
                      <input
                        type="number"
                        step="0.01"
                        value={p.valor}
                        onChange={(e) => {
                          const novo = [...formData.parcelas]
                          novo[i].valor = parseFloat(e.target.value) || 0
                          setFormData({ ...formData, parcelas: novo })
                        }}
                        className="border border-gray-300 rounded px-3 py-2"
                        placeholder="Valor"
                      />
                      <input
                        type="date"
                        value={p.data_vencimento}
                        onChange={(e) => {
                          const novo = [...formData.parcelas]
                          novo[i].data_vencimento = e.target.value
                          setFormData({ ...formData, parcelas: novo })
                        }}
                        className="border border-gray-300 rounded px-3 py-2"
                        placeholder="Vencimento"
                      />
                      <button
                        type="button"
                        onClick={() => removeParcela(i)}
                        className="text-red-500 text-sm hover:underline"
                      >
                        Remover
                      </button>
                    </div>
                  ))}
                </div>
              )}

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