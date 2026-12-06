/**
 * Formata um valor numérico como moeda brasileira (BRL).
 */
export function formatBRL(value: number | string | null | undefined): string {
  const num = typeof value === 'string' ? parseFloat(value) : (value ?? 0)
  const safeNum = Number.isFinite(num) ? num : 0
  return safeNum.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  })
}

/**
 * Formata erros do Supabase com orientação clara quando o schema ainda não foi criado.
 */
export function formatSupabaseError(
  context: string,
  error: { code?: string | null; message?: string | null } | null | undefined
): string {
  if (!error) return context
  if (error.code === 'PGRST205') {
    return `${context}: tabelas não encontradas no Supabase. Execute o script database/schema.sql no SQL Editor do seu projeto Supabase.`
  }
  return error.message ? `${context}: ${error.message}` : context
}

/**
 * Retorna a data local atual no formato YYYY-MM-DD.
 */
export function getLocalTodayISO(): string {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/**
 * Extrai YYYY-MM-DD preservando a data civil sem deslocamento de fuso UTC.
 */
export function toDateInputValue(dateStr: string | null | undefined): string {
  if (!dateStr) return ''
  const match = dateStr.match(/^(\d{4}-\d{2}-\d{2})/)
  if (match) return match[1]
  const parsed = new Date(dateStr)
  if (Number.isNaN(parsed.getTime())) return ''
  return parsed.toISOString().slice(0, 10)
}

/**
 * Adiciona meses a uma data ISO e retorna YYYY-MM-DD.
 */
export function addMonthsToISO(isoDate: string, monthsToAdd: number): string {
  const base = isoDate ? toDateInputValue(isoDate) : getLocalTodayISO()
  const [y, m, d] = base.split('-').map(Number)
  const dt = new Date(y, m - 1 + monthsToAdd, d)
  const year = dt.getFullYear()
  const month = String(dt.getMonth() + 1).padStart(2, '0')
  const day = String(dt.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/**
 * Formata YYYY-MM-DD ou ISO timestamp para DD/MM/YYYY sem deslocar um dia no fuso.
 */
export function formatDateBR(dateStr: string | null | undefined): string {
  const iso = toDateInputValue(dateStr)
  if (!iso) return '-'
  const [year, month, day] = iso.split('-')
  return `${day}/${month}/${year}`
}

/**
 * Gera link do WhatsApp a partir de um telefone (remove máscara).
 */
export function whatsappLink(phone: string | null | undefined): string | null {
  if (!phone) return null
  const digits = phone.replace(/\D/g, '')
  if (!digits) return null
  return `https://wa.me/${digits}`
}

/**
 * Retorna cor/badge com base no status de vencimento da parcela.
 * - atrasada: vermelho
 * - vence em até 7 dias: laranja/amarelo
 * - vence em 8-30 dias: azul/cinza
 * - futura (>30 dias): verde
 * - paga: verde escuro
 */
export function parcelaStatusColor(status: string, dataVencimento?: string | null, dataPagamento?: string | null): {
  bg: string
  text: string
  border: string
  label: string
} {
  const today = getLocalTodayISO()
  const vencida = dataVencimento && toDateInputValue(dataVencimento) < today && status !== 'pago' && !dataPagamento

  if (status === 'pago' || dataPagamento) {
    return { bg: 'bg-green-100', text: 'text-green-700', border: 'border-green-200', label: 'Quitada' }
  }
  if (vencida) {
    return { bg: 'bg-red-100', text: 'text-red-700', border: 'border-red-200', label: 'Atrasada' }
  }
  if (dataVencimento) {
    const venc = new Date(toDateInputValue(dataVencimento))
    const hoje = new Date(today)
    const diffDays = Math.ceil((venc.getTime() - hoje.getTime()) / (1000 * 60 * 60 * 24))
    if (diffDays <= 7) {
      return { bg: 'bg-amber-100', text: 'text-amber-700', border: 'border-amber-200', label: 'Vence em breve' }
    }
    if (diffDays <= 30) {
      return { bg: 'bg-blue-100', text: 'text-blue-700', border: 'border-blue-200', label: 'Pendente' }
    }
    return { bg: 'bg-green-50', text: 'text-green-600', border: 'border-green-100', label: 'Futura' }
  }
  return { bg: 'bg-gray-100', text: 'text-gray-600', border: 'border-gray-200', label: 'Sem data' }
}

/**
 * Retorna cor/badge com base na data de previsão de entrega de uma venda.
 * - entregue: verde escuro
 * - data já passou ou hoje: vermelho (atrasada)
 * - entrega em até 5 dias: amarelo (atenção)
 * - entrega entre 6-15 dias: azul (normal)
 * - entrega acima de 15 dias: verde claro (futura)
 * - sem data definida: cinza
 */
export function entregaStatusColor(status: string, dataEntregaPrevista?: string | null): {
  bg: string
  text: string
  border: string
  label: string
} {
  const today = getLocalTodayISO()

  if (status === 'entregue') {
    return { bg: 'bg-green-100', text: 'text-green-700', border: 'border-green-200', label: 'Entregue' }
  }

  if (!dataEntregaPrevista) {
    return { bg: 'bg-gray-100', text: 'text-gray-600', border: 'border-gray-200', label: 'Sem data' }
  }

  const entrega = new Date(toDateInputValue(dataEntregaPrevista))
  const hoje = new Date(today)
  const diffDays = Math.ceil((entrega.getTime() - hoje.getTime()) / (1000 * 60 * 60 * 24))

  if (diffDays < 0) {
    return { bg: 'bg-red-100', text: 'text-red-700', border: 'border-red-200', label: 'Atrasada' }
  }

  if (diffDays <= 5) {
    return { bg: 'bg-amber-100', text: 'text-amber-700', border: 'border-amber-200', label: 'Entrega próxima' }
  }

  if (diffDays <= 15) {
    return { bg: 'bg-blue-100', text: 'text-blue-700', border: 'border-blue-200', label: 'Normal' }
  }

  return { bg: 'bg-green-50', text: 'text-green-600', border: 'border-green-100', label: 'Futura' }
}
