'use client'

import { useState, useEffect, useCallback } from 'react'
import { supabase } from '@/lib/supabaseClient'
import { useAuth } from '@/lib/auth'
import { formatSupabaseError, whatsappLink } from '@/lib/format'
import { getLocalTodayISO, addMonthsToISO } from '@/lib/format'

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

interface ParcelaFormItem {
  valor: number
  data_vencimento: string
  status: 'pendente' | 'pago' | 'atrasado'
  data_pagamento?: string | null
}

const emptyClienteForm = {
  nome: '',
  telefone: '',
  email: '',
  endereco: '',
  cidade: '',
  estado: '',
  cep: '',
  observacoes: '',
}

const emptyVendaForm = {
  valor_total: '',
  metodo_pagamento: 'a_vista' as 'a_vista' | 'parcela',
  data_venda: getLocalTodayISO(),
  observacoes: '',
  qtd_parcelas: 1,
  data_primeira_parcela: getLocalTodayISO(),
  parcelas: [] as ParcelaFormItem[],
}

async function queryClientes(negocioId: string) {
  return supabase.from('clientes').select('*').eq('negocio_id', negocioId).order('nome')
}

export default function ClientesPage() {
  const { negocioId } = useAuth()
  const [clientes, setClientes] = useState<Cliente[]>([])
  const [busca, setBusca] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [feedbackError, setFeedbackError] = useState('')
  const [openForm, setOpenForm] = useState(false)
  const [editing, setEditing] = useState(false)
  const [currentCliente, setCurrentCliente] = useState<Cliente | null>(null)
  const [clienteFormData, setClienteFormData] = useState(emptyClienteForm)
  const [criarVendaAposSalvar, setCriarVendaAposSalvar] = useState(false)
  const [vendaFormData, setVendaFormData] = useState(emptyVendaForm)

  const fetchClientes = useCallback(async () => {
    if (!negocioId) return
    const { data, error } = await queryClientes(negocioId)
    if (error) {
      setFeedbackError(formatSupabaseError('Não foi possível carregar os clientes', error))
    } else {
      setFeedbackError('')
      if (data) setClientes(data)
    }
    setLoading(false)
  }, [negocioId])

  useEffect(() => {
    if (negocioId) {
      fetchClientes()
    }
  }, [negocioId, fetchClientes])

  // Auto-gerar parcelas quando mudar qtd_parcelas, valor_total ou data_primeira_parcela
  useEffect(() => {
    if (
      vendaFormData.metodo_pagamento === 'parcela' &&
      vendaFormData.valor_total &&
      vendaFormData.qtd_parcelas > 0
    ) {
      const valorTotal = parseFloat(vendaFormData.valor_total) || 0
      const qtd = vendaFormData.qtd_parcelas
      const valorParcela = parseFloat((valorTotal / qtd).toFixed(2))

      const novasParcelas: ParcelaFormItem[] = []
      for (let i = 0; i < qtd; i++) {
        novasParcelas.push({
          valor: valorParcela,
          data_vencimento: addMonthsToISO(vendaFormData.data_primeira_parcela, i),
          status: 'pendente',
          data_pagamento: null,
        })
      }
      setVendaFormData((prev) => ({ ...prev, parcelas: novasParcelas }))
    }
  }, [
    vendaFormData.metodo_pagamento,
    vendaFormData.valor_total,
    vendaFormData.qtd_parcelas,
    vendaFormData.data_primeira_parcela,
  ])

  const handleOpenForm = () => {
    setFeedbackError('')
    setEditing(false)
    setCurrentCliente(null)
    setClienteFormData(emptyClienteForm)
    setVendaFormData(emptyVendaForm)
    setCriarVendaAposSalvar(false)
    setOpenForm(true)
  }

  const handleEdit = (cliente: Cliente) => {
    setFeedbackError('')
    setEditing(true)
    setCurrentCliente(cliente)
    setClienteFormData({
      nome: cliente.nome,
      telefone: cliente.telefone || '',
      email: cliente.email || '',
      endereco: cliente.endereco || '',
      cidade: cliente.cidade || '',
      estado: cliente.estado || '',
      cep: cliente.cep || '',
      observacoes: cliente.observacoes || '',
    })
    setCriarVendaAposSalvar(false)
    setOpenForm(true)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setFeedbackError('')

    if (vendaFormData.metodo_pagamento === 'parcela') {
      if (!vendaFormData.qtd_parcelas || vendaFormData.qtd_parcelas < 1) {
        setSaving(false)
        setFeedbackError('Informe a quantidade de parcelas.')
        return
      }
      if (!vendaFormData.data_primeira_parcela) {
        setSaving(false)
        setFeedbackError('Informe a data da primeira parcela.')
        return
      }
      if (vendaFormData.parcelas.some((p) => !p.data_vencimento)) {
        setSaving(false)
        setFeedbackError('Informe a data de vencimento de todas as parcelas.')
        return
      }
    }

    const clientePayload = {
      ...clienteFormData,
      estado: clienteFormData.estado.toUpperCase().slice(0, 2),
      negocio_id: negocioId,
    }

    let clienteId = currentCliente?.id

    const { error, data } =
      editing && clienteId
        ? await supabase
            .from('clientes')
            .update({ ...clientePayload, updated_at: new Date().toISOString() })
            .eq('id', clienteId)
            .select('id')
        : await supabase.from('clientes').insert([clientePayload]).select('id')

    if (error) {
      setSaving(false)
      setFeedbackError('Erro ao salvar cliente: ' + error.message)
      return
    }

    if (!data || !data[0]) {
      setSaving(false)
      setOpenForm(false)
      await fetchClientes()
      return
    }

    clienteId = data[0].id

    if (!criarVendaAposSalvar) {
      setSaving(false)
      setOpenForm(false)
      await fetchClientes()
      return
    }

    const vendaPayload = {
      cliente_id: clienteId,
      valor_total: parseFloat(vendaFormData.valor_total) || 0,
      metodo_pagamento: vendaFormData.metodo_pagamento,
      data_venda: vendaFormData.data_venda,
      observacoes: vendaFormData.observacoes,
      negocio_id: negocioId,
      updated_at: new Date().toISOString(),
    }

    const { error: vendaError, data: vendaData } = await supabase.from('vendas').insert([vendaPayload]).select('id')

    setSaving(false)

    if (vendaError) {
      setFeedbackError('Cliente salvo, mas erro ao criar venda: ' + vendaError.message)
      setOpenForm(false)
      await fetchClientes()
      return
    }

    const vendaId = vendaData?.[0]?.id

    if (vendaFormData.metodo_pagamento === 'parcela' && vendaFormData.parcelas.length > 0) {
      const parcelasInsert = vendaFormData.parcelas.map((p, i) => ({
        venda_id: vendaId,
        numero_parcela: i + 1,
        total_parcelas: vendaFormData.parcelas.length,
        valor: p.valor,
        data_vencimento: p.data_vencimento,
        status: p.status || 'pendente',
        negocio_id: negocioId,
      }))
      const { error: parcelasError } = await supabase.from('parcelas').insert(parcelasInsert)
      if (parcelasError) {
        setSaving(false)
        setFeedbackError(
          'Cliente e venda salvos, mas erro ao gravar parcelas: ' + parcelasError.message
        )
        setOpenForm(false)
        await fetchClientes()
        return
      }
    } else if (vendaFormData.metodo_pagamento === 'a_vista') {
      // À vista: cria uma única parcela já quitada (paga) na data da venda
      const { error: parcelaError } = await supabase.from('parcelas').insert({
        venda_id: vendaId,
        numero_parcela: 1,
        total_parcelas: 1,
        valor: parseFloat(vendaFormData.valor_total) || 0,
        data_vencimento: vendaFormData.data_venda,
        status: 'pago',
        data_pagamento: new Date().toISOString(),
        negocio_id: negocioId,
      })
      if (parcelaError) {
        setSaving(false)
        setFeedbackError(
          'Cliente e venda salvos, mas erro ao gravar parcela: ' + parcelaError.message
        )
        setOpenForm(false)
        await fetchClientes()
        return
      }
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

  const handleNovaVenda = (cliente: Cliente) => {
    window.location.href = `/vendas?cliente_id=${cliente.id}`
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

  if (loading) return <div className="min-h-screen flex items-center justify-center bg-gray-50">Carregando...</div>

  return (
    <div className="min-h-screen bg-gray-50 py-6 px-4 sm:px-6 lg:px-8">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-secondary">Clientes</h1>
          <p className="text-sm text-gray-500 mt-0.5">Gerencie sua base de clientes</p>
        </div>
        <button
          type="button"
          onClick={() => handleOpenForm()}
          className="bg-primary text-white px-5 py-2.5 rounded-lg hover:bg-secondary transition cursor-pointer font-medium flex items-center justify-center gap-2 whitespace-nowrap"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
          Novo Cliente
        </button>
      </div>

      {feedbackError && (
        <div className="mb-6 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm" role="alert">
          {feedbackError}
        </div>
      )}

      {/* Busca */}
      <div className="mb-6 relative">
        <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
        </svg>
        <input
          type="text"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar por nome, telefone ou cidade..."
          className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent text-sm"
        />
      </div>

      {/* Tabela de clientes */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                <th className="p-4 text-xs font-semibold text-gray-600 uppercase tracking-wider">Nome</th>
                <th className="p-4 text-xs font-semibold text-gray-600 uppercase tracking-wider hidden md:table-cell">Telefone</th>
                <th className="p-4 text-xs font-semibold text-gray-600 uppercase tracking-wider hidden lg:table-cell">Email</th>
                <th className="p-4 text-xs font-semibold text-gray-600 uppercase tracking-wider hidden xl:table-cell">Cidade / UF</th>
                <th className="p-4 text-xs font-semibold text-gray-600 uppercase tracking-wider text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {clientesFiltrados.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-gray-500">
                    {termo ? 'Nenhum cliente encontrado com esse termo.' : 'Nenhum cliente cadastrado ainda.'}
                  </td>
                </tr>
              ) : (
                clientesFiltrados.map((cliente) => (
                  <tr key={cliente.id} className="border-b border-gray-100 hover:bg-gray-50 transition-colors">
                    <td className="p-4 font-medium text-secondary">{cliente.nome}</td>
                    <td className="p-4 hidden md:table-cell">
                      {cliente.telefone ? (
                        <div className="flex items-center gap-1">
                          <span className="text-gray-600 text-sm">{cliente.telefone}</span>
                          {whatsappLink(cliente.telefone) && (
                            <a
                              href={whatsappLink(cliente.telefone)!}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-primary hover:underline p-1"
                              title="Contatar pelo WhatsApp"
                            >
                              <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24"><path fillRule="evenodd" d="M2.016 11.494A4.5 4.5 0 013.25 9.75c0-.805.332-1.58.917-2.167a4.5 4.5 0 012.167-2.166c.805 0 1.58.332 2.167.917a4.5 4.5 0 012.166 2.166c.586.586.917 1.362.917 2.167 0 .805-.331 1.58-.916 2.166a4.5 4.5 0 01-2.167 2.167c-.805 0-1.58-.331-2.167-.916a4.5 4.5 0 01-2.166-.916zM9.75 9.75a.75.75 0 100 1.5.75.75 0 000-1.5zM12 3.25a8.75 8.75 0 110 17.5 8.75 8.75 0 010-17.5z" clipRule="evenodd" /></svg>
                            </a>
                          )}
                        </div>
                      ) : (
                        <span className="text-gray-400 text-sm">—</span>
                      )}
                    </td>
                    <td className="p-4 text-gray-600 hidden lg:table-cell">{cliente.email || '-'}</td>
                    <td className="p-4 text-gray-600 hidden xl:table-cell">{cliente.cidade || '-'} / {cliente.estado || '-'}</td>
                    <td className="p-4 flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => handleNovaVenda(cliente)}
                        className="px-3 py-1.5 text-xs font-medium text-primary bg-primary/10 rounded-lg hover:bg-primary/20 transition cursor-pointer whitespace-nowrap"
                        title="Nova venda para este cliente"
                      >
                        <svg className="w-3.5 h-3.5 inline mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                        Venda
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEdit(cliente)}
                        className="px-3 py-1.5 text-xs font-medium text-secondary bg-gray-100 rounded-lg hover:bg-gray-200 transition cursor-pointer whitespace-nowrap"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(cliente.id)}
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

      {/* Modal de cadastro */}
      {openForm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setOpenForm(false)} role="dialog" aria-modal="true" aria-labelledby="cliente-form-title">
          <div className="bg-white text-secondary p-6 rounded-xl w-full max-w-md max-h-[90vh] overflow-y-auto shadow-xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 id="cliente-form-title" className="text-xl font-bold">{editing ? 'Editar Cliente' : 'Novo Cliente'}</h2>
              <button
                type="button"
                onClick={() => setOpenForm(false)}
                className="text-gray-400 hover:text-gray-600 text-2xl leading-none px-2 cursor-pointer"
                aria-label="Fechar"
              >
                ×
              </button>
            </div>

            {!editing && (
              <div className="mb-4 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={criarVendaAposSalvar}
                    onChange={(e) => setCriarVendaAposSalvar(e.target.checked)}
                    className="w-4 h-4 text-primary border-gray-300 rounded focus:ring-primary focus:ring-2"
                  />
                  <span className="text-sm text-blue-800">Criar uma venda para este cliente imediatamente</span>
                </label>
              </div>
            )}

            {criarVendaAposSalvar && currentCliente && !editing && (
              <div className="mb-4 p-3 bg-green-50 border border-green-200 rounded-lg">
                <p className="text-sm text-green-800 flex items-center gap-2">
                  <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" /></svg>
                  A venda será criada para <strong>{currentCliente.nome}</strong> após salvar
                </p>
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label htmlFor="nome" className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-1">Nome do Cliente *</label>
                <input
                  id="nome"
                  type="text"
                  value={clienteFormData.nome}
                  onChange={(e) => setClienteFormData({ ...clienteFormData, nome: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
                  required
                  autoFocus
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="telefone" className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-1">Telefone</label>
                  <input
                    id="telefone"
                    type="tel"
                    value={clienteFormData.telefone}
                    onChange={(e) => setClienteFormData({ ...clienteFormData, telefone: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
                <div>
                  <label htmlFor="email" className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-1">Email</label>
                  <input
                    id="email"
                    type="email"
                    value={clienteFormData.email}
                    onChange={(e) => setClienteFormData({ ...clienteFormData, email: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="endereco" className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-1">Endereço</label>
                <input
                  id="endereco"
                  type="text"
                  value={clienteFormData.endereco}
                  onChange={(e) => setClienteFormData({ ...clienteFormData, endereco: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label htmlFor="cidade" className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-1">Cidade</label>
                  <input
                    id="cidade"
                    type="text"
                    value={clienteFormData.cidade}
                    onChange={(e) => setClienteFormData({ ...clienteFormData, cidade: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
                <div>
                  <label htmlFor="estado" className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-1">Estado</label>
                  <input
                    id="estado"
                    type="text"
                    value={clienteFormData.estado}
                    onChange={(e) => setClienteFormData({ ...clienteFormData, estado: e.target.value.toUpperCase() })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
                    maxLength={2}
                    placeholder="SP"
                  />
                </div>
                <div>
                  <label htmlFor="cep" className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-1">CEP</label>
                  <input
                    id="cep"
                    type="text"
                    value={clienteFormData.cep}
                    onChange={(e) => setClienteFormData({ ...clienteFormData, cep: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="observacoes" className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-1">Observações</label>
                <textarea
                  id="observacoes"
                  value={clienteFormData.observacoes}
                  onChange={(e) => setClienteFormData({ ...clienteFormData, observacoes: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
                  rows={2}
                />
              </div>

              {!editing && criarVendaAposSalvar && (
                <div className="border-t pt-6 mb-4">
                  <h3 className="text-xs font-bold text-secondary mb-3 flex items-center gap-2 uppercase tracking-wider">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" /></svg>
                    Dados da Venda
                  </h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="venda_valor_total" className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-1">Valor Total (R$) *</label>
                      <input
                        id="venda_valor_total"
                        type="number"
                        step="0.01"
                        min="0"
                        value={vendaFormData.valor_total}
                        onChange={(e) => setVendaFormData({ ...vendaFormData, valor_total: e.target.value })}
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
                        required
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="venda_metodo_pagamento" className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-1">Pagamento</label>
                      <select
                        id="venda_metodo_pagamento"
                        value={vendaFormData.metodo_pagamento}
                        onChange={(e) =>
                          setVendaFormData({
                            ...vendaFormData,
                            metodo_pagamento: e.target.value as 'a_vista' | 'parcela',
                          })
                        }
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
                      >
                        <option value="a_vista">À vista</option>
                        <option value="parcela">Parcelado</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="venda_data_venda" className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-1">Data da Venda *</label>
                      <input
                        id="venda_data_venda"
                        type="date"
                        value={vendaFormData.data_venda}
                        onChange={(e) => setVendaFormData({ ...vendaFormData, data_venda: e.target.value })}
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
                        required
                      />
                    </div>
                  </div>

                  {vendaFormData.metodo_pagamento === 'parcela' && (
                    <div className="border-t pt-4 mb-4">
                      <h3 className="text-xs font-bold text-secondary mb-3 flex items-center gap-2 uppercase tracking-wider">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" /></svg>
                        Configurar Parcelas
                      </h3>
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label htmlFor="venda_qtd_parcelas" className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-1">Quantidade de Parcelas *</label>
                          <input
                            id="venda_qtd_parcelas"
                            type="number"
                            min="1"
                            step="1"
                            value={vendaFormData.qtd_parcelas}
                            onChange={(e) => setVendaFormData({ ...vendaFormData, qtd_parcelas: parseInt(e.target.value) || 1 })}
                            className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
                            required
                          />
                        </div>
                        <div>
                          <label htmlFor="venda_data_primeira_parcela" className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-1">Data da Primeira Parcela *</label>
                          <input
                            id="venda_data_primeira_parcela"
                            type="date"
                            value={vendaFormData.data_primeira_parcela}
                            onChange={(e) => setVendaFormData({ ...vendaFormData, data_primeira_parcela: e.target.value })}
                            className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
                            required
                          />
                        </div>
                      </div>

                      <div className="mt-4 border-t pt-4">
                        <p className="text-xs text-gray-500 font-semibold uppercase tracking-wider mb-2">
                          Parcelas Geradas ({vendaFormData.parcelas.length})
                        </p>
                        <div className="space-y-2">
                          {vendaFormData.parcelas.map((p, i) => (
                            <div key={i} className="grid grid-cols-[1fr_1fr_auto] gap-2 items-center mb-2 border-b border-gray-100 pb-2">
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={p.valor}
                                onChange={(e) => {
                                  const novo = [...vendaFormData.parcelas]
                                  novo[i] = { ...novo[i], valor: parseFloat(e.target.value) || 0 }
                                  setVendaFormData({ ...vendaFormData, parcelas: novo })
                                }}
                                className="border border-gray-300 rounded-lg px-2 py-1.5 text-sm"
                                placeholder="Valor"
                              />
                              <input
                                type="date"
                                value={p.data_vencimento}
                                onChange={(e) => {
                                  const novo = [...vendaFormData.parcelas]
                                  novo[i] = { ...novo[i], data_vencimento: e.target.value }
                                  setVendaFormData({ ...vendaFormData, parcelas: novo })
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
                    <label htmlFor="venda_observacoes" className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-1">Observações da Venda</label>
                    <textarea
                      id="venda_observacoes"
                      value={vendaFormData.observacoes}
                      onChange={(e) => setVendaFormData({ ...vendaFormData, observacoes: e.target.value })}
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
                      rows={2}
                    />
                  </div>
                </div>
              )}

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