import { APP_NAME, CHARACTERS_PER_ROUND, MAX_GUESSES } from '../config'
import { formatPoints, type Verdict } from './judge'
import type { GuessRecord } from './progress'

const SQUARES = { correct: '🟩', series: '🟨', wrong: '🟥', skip: '⬛', unused: '⬜' } as const

function siteUrl(): string {
  return `${window.location.origin}${window.location.pathname}`.replace(/\/$/, '')
}

export function gameShareText(dayNo: number, guesses: GuessRecord[], won: boolean): string {
  const marks: string[] = guesses.map((g) => (g.kind === 'skip' ? SQUARES.skip : SQUARES[g.verdict]))
  while (marks.length < MAX_GUESSES) marks.push(SQUARES.unused)
  const score = won ? guesses.length : 'X'
  return `${APP_NAME} #${dayNo} ${score}/${MAX_GUESSES}\n${marks.join('')}\n${siteUrl()}`
}

export function quizShareText(dayNo: number, results: { name: boolean; game: Verdict }[], points: number): string {
  const row = results.map((r) => `${r.name ? SQUARES.correct : SQUARES.wrong}${SQUARES[r.game]}`).join(' ')
  const max = CHARACTERS_PER_ROUND * 2
  return `${APP_NAME} characters #${dayNo} ${formatPoints(points)}/${max}\n${row}\n${siteUrl()}`
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}
