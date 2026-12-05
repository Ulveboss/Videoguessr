import { DAILY_EPOCH } from '../config'

/** "2026-12-05" in the player's local time. */
export function localDateKey(date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function toUtcDay(key: string): number {
  const [y, m, d] = key.split('-').map(Number)
  return Date.UTC(y, m - 1, d) / 86_400_000
}

/** Puzzle number: DAILY_EPOCH is day 1. */
export function dayNumber(key: string): number {
  return toUtcDay(key) - toUtcDay(DAILY_EPOCH) + 1
}

export function previousDateKey(key: string): string {
  const date = new Date((toUtcDay(key) - 1) * 86_400_000)
  return date.toISOString().slice(0, 10)
}

export function formatLongDate(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
}
