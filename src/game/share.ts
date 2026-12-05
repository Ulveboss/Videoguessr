import { APP_NAME, CHARACTERS_PER_ROUND, DIFFICULTIES, MAX_GUESSES, type Difficulty } from '../config'
import { formatPoints, QUIZ_GAME_POINTS, type Verdict } from './judge'
import type { GuessRecord } from './progress'

const SQUARES = { correct: '🟩', series: '🟨', wrong: '🟥', skip: '⬛', unused: '⬜' } as const

function siteUrl(): string {
  return `${window.location.origin}${window.location.pathname}`.replace(/\/$/, '')
}

export interface SharedGameRound {
  difficulty: Difficulty
  guesses: GuessRecord[]
  won: boolean
}

/** All three daily games: one row of squares per difficulty. */
export function gameShareText(dayNo: number, rounds: SharedGameRound[]): string {
  const solved = rounds.filter((r) => r.won).length
  const rows = rounds.map((round) => {
    const marks: string[] = round.guesses.map((g) => (g.kind === 'skip' ? SQUARES.skip : SQUARES[g.verdict]))
    while (marks.length < MAX_GUESSES) marks.push(SQUARES.unused)
    const score = round.won ? round.guesses.length : 'X'
    return `${DIFFICULTIES[round.difficulty].label} ${score}/${MAX_GUESSES} ${marks.join('')}`
  })
  return `${APP_NAME} #${dayNo}: ${solved}/${rounds.length} solved\n${rows.join('\n')}\n${siteUrl()}`
}

export interface SharedQuizRound {
  difficulty: Difficulty
  results: { name: boolean; game: Verdict }[]
  points: number
}

/** All three daily quiz rounds: one row per difficulty, two squares (name, game) per character. */
export function quizShareText(dayNo: number, rounds: SharedQuizRound[]): string {
  const total = rounds.reduce((sum, r) => sum + r.points, 0)
  const max = rounds.length * CHARACTERS_PER_ROUND * 2
  const rows = rounds.map((round) => {
    const cells = round.results.map(
      (r) => `${r.name ? SQUARES.correct : SQUARES.wrong}${QUIZ_GAME_POINTS[r.game] ? SQUARES.correct : SQUARES.wrong}`,
    )
    return `${DIFFICULTIES[round.difficulty].label} ${cells.join(' ')}`
  })
  return `${APP_NAME} characters #${dayNo}: ${formatPoints(total)}/${max}\n${rows.join('\n')}\n${siteUrl()}`
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}
