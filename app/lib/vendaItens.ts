import { supabase } from '@/lib/supabaseClient'
import { addMonthsToISO, getLocalTodayISO } from '@/lib/format'

export interface ParcelaFormItem {
  valor: number
  data_vencimento: string
  status: 'pendente' | 'pago' | 'atrasado'
  data_pagamento?: string | null
}

export function buildParcelasList(
  valorTotalInput: string,
  qtdParcelas: number,
  dataPrimeira: string
): ParcelaFormItem[] {
  const valorTotal = parseFloat(valorTotalInput) || 0
  if (valorTotal <= 0 || qtdParcelas < 1) return []
  const qtd = Math.min(100, Math.max(1, Math.round(qtdParcelas)))
  const valorParcela = parseFloat((valorTotal / qtd).toFixed(2))
  const baseDate = dataPrimeira || getLocalTodayISO()

  return Array.from({ length: qtd }, (_, i) => ({
    valor: valorParcela,
    data_vencimento: addMonthsToISO(baseDate, i),
    status: 'pendente' as const,
    data_pagamento: null,
  }))
}

export interface ProdutoOption {
  id: string
  nome: string
  preco_unitario: number
  ativo: boolean
}

export interface VendaItem {
  id: string
  venda_id: string
  produto_id: string | null
  nome_produto: string
  quantidade: number
  preco_unitario: number
  subtotal: number
}

export interface VendaItemForm {
  produto_id: string
  nome_produto: string
  quantidade: number
  preco_unitario: number
}

export function calcItensTotal(itens: VendaItemForm[]): number {
  return itens.reduce(
    (sum, item) => sum + (Number(item.quantidade) || 0) * (Number(item.preco_unitario) || 0),
    0
  )
}

export function formatItensResumo(itens: Pick<VendaItem, 'nome_produto' | 'quantidade'>[]): string {
  if (!itens || itens.length === 0) return '-'
  return itens
    .map((item) => (item.quantidade > 1 ? `${item.quantidade}x ${item.nome_produto}` : item.nome_produto))
    .join(', ')
}

export async function replaceVendaItens(
  negocioId: string,
  vendaId: string,
  itens: VendaItemForm[]
): Promise<{ error: { code?: string; message: string } | null }> {
  const { error: delError } = await supabase.from('venda_itens').delete().eq('venda_id', vendaId)
  if (delError) return { error: delError }

  const validos = itens.filter((i) => i.nome_produto.trim() && i.quantidade > 0)
  if (validos.length === 0) return { error: null }

  const payload = validos.map((i) => {
    const qtd = Math.max(1, Math.round(Number(i.quantidade) || 1))
    const preco = Number(i.preco_unitario) || 0
    return {
      negocio_id: negocioId,
      venda_id: vendaId,
      produto_id: i.produto_id || null,
      nome_produto: i.nome_produto.trim(),
      quantidade: qtd,
      preco_unitario: preco,
      subtotal: parseFloat((qtd * preco).toFixed(2)),
    }
  })

  const { error: insError } = await supabase.from('venda_itens').insert(payload)
  return { error: insError }
}
