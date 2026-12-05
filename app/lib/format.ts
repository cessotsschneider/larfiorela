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
 * Formata YYYY-MM-DD ou ISO timestamp para DD/MM/YYYY sem deslocar um dia no fuso.
 */
export function formatDateBR(dateStr: string | null | undefined): string {
  const iso = toDateInputValue(dateStr)
  if (!iso) return '-'
  const [year, month, day] = iso.split('-')
  return `${day}/${month}/${year}`
}
