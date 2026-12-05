import type { Character, PoolGame, SearchGame } from '../data/types'

export type Verdict = 'correct' | 'series' | 'wrong'

type GamesById = Map<number, SearchGame>

/** Same game, or a remake/remaster of it. */
export function isSameGame(guess: SearchGame, otherId: number, byId: GamesById): boolean {
  if (guess.id === otherId || guess.rel.includes(otherId)) return true
  return byId.get(otherId)?.rel.includes(guess.id) ?? false
}

export function judgeGameGuess(guess: SearchGame, answerId: number, byId: GamesById): Verdict {
  if (isSameGame(guess, answerId, byId)) return 'correct'
  const answer = byId.get(answerId)
  if (answer && guess.series.some((key) => answer.series.includes(key))) return 'series'
  return 'wrong'
}

/** The name of the series a near-miss shares with the answer, for "Right series: …". */
export function sharedSeriesName(guess: SearchGame, answer: PoolGame): string | null {
  return answer.series.find((s) => guess.series.includes(s.key))?.name ?? null
}

export function judgeCharacterGame(pick: SearchGame | null, character: Character, byId: GamesById): Verdict {
  if (!pick) return 'wrong'
  if (character.games.some((id) => isSameGame(pick, id, byId))) return 'correct'
  const seriesKeys = new Set(character.games.flatMap((id) => byId.get(id)?.series ?? []))
  if (pick.series.some((key) => seriesKeys.has(key))) return 'series'
  return 'wrong'
}

export const POINTS: Record<Verdict, number> = { correct: 1, series: 0.5, wrong: 0 }

export function formatPoints(points: number): string {
  return Number.isInteger(points) ? String(points) : points.toFixed(1)
}
