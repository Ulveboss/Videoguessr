import { MAX_GUESSES, type Difficulty } from '../config'
import { previousDateKey } from '../lib/dates'
import { loadJSON, saveJSON } from '../lib/storage'
import type { Verdict } from './judge'

// ----- Saved rounds -----------------------------------------------------------------------

export type GuessRecord = { kind: 'guess'; gameId: number; verdict: Verdict } | { kind: 'skip' }
export type RoundStatus = 'playing' | 'won' | 'lost'

export interface SavedGameRound {
  answerId: number
  guesses: GuessRecord[]
  status: RoundStatus
}

export interface SavedQuizRound {
  characterIds: number[]
  names: string[]
  gameIds: (number | null)[]
  checked: boolean
}

export const loadDailyGame = (day: string) => loadJSON<SavedGameRound | null>(`daily:game:${day}`, null)
export const saveDailyGame = (day: string, round: SavedGameRound) => saveJSON(`daily:game:${day}`, round)
export const loadDailyQuiz = (day: string) => loadJSON<SavedQuizRound | null>(`daily:quiz:${day}`, null)
export const saveDailyQuiz = (day: string, round: SavedQuizRound) => saveJSON(`daily:quiz:${day}`, round)

// ----- Daily stats ------------------------------------------------------------------------

export interface GameStats {
  played: number
  won: number
  streak: number
  bestStreak: number
  /** distribution[i] = games won with i + 1 guesses. */
  distribution: number[]
  lastDay: string | null
}

export interface QuizStats {
  played: number
  points: number
  best: number
  streak: number
  bestStreak: number
  lastDay: string | null
}

function emptyGameStats(): GameStats {
  return { played: 0, won: 0, streak: 0, bestStreak: 0, distribution: Array(MAX_GUESSES).fill(0), lastDay: null }
}

export function getGameStats(): GameStats {
  const stats = { ...emptyGameStats(), ...loadJSON<Partial<GameStats>>('stats:game', {}) }
  if (!Array.isArray(stats.distribution) || stats.distribution.length !== MAX_GUESSES) {
    stats.distribution = Array(MAX_GUESSES).fill(0)
  }
  return stats
}

export function recordDailyGame(day: string, won: boolean, guessesUsed: number): GameStats {
  const stats = getGameStats()
  if (stats.lastDay === day) return stats
  const continues = stats.lastDay === previousDateKey(day)
  stats.played += 1
  if (won) {
    stats.won += 1
    stats.streak = continues ? stats.streak + 1 : 1
    stats.bestStreak = Math.max(stats.bestStreak, stats.streak)
    stats.distribution[Math.min(MAX_GUESSES, guessesUsed) - 1] += 1
  } else {
    stats.streak = 0
  }
  stats.lastDay = day
  saveJSON('stats:game', stats)
  return stats
}

export function getQuizStats(): QuizStats {
  return {
    played: 0,
    points: 0,
    best: 0,
    streak: 0,
    bestStreak: 0,
    lastDay: null,
    ...loadJSON<Partial<QuizStats>>('stats:quiz', {}),
  }
}

export function recordDailyQuiz(day: string, points: number): QuizStats {
  const stats = getQuizStats()
  if (stats.lastDay === day) return stats
  stats.played += 1
  stats.points += points
  stats.best = Math.max(stats.best, points)
  stats.streak = stats.lastDay === previousDateKey(day) ? stats.streak + 1 : 1
  stats.bestStreak = Math.max(stats.bestStreak, stats.streak)
  stats.lastDay = day
  saveJSON('stats:quiz', stats)
  return stats
}

/** A streak only counts if the last daily was today or yesterday. */
export function liveStreak(stats: { streak: number; lastDay: string | null }, today: string): number {
  return stats.lastDay === today || stats.lastDay === previousDateKey(today) ? stats.streak : 0
}

// ----- Practice ---------------------------------------------------------------------------

export interface PracticeRun {
  run: number
  best: number
}

export const getPracticeRun = () => loadJSON<PracticeRun>('practice:run', { run: 0, best: 0 })

export function recordPracticeGame(won: boolean): PracticeRun {
  const current = getPracticeRun()
  const run = won ? current.run + 1 : 0
  const next = { run, best: Math.max(current.best, run) }
  saveJSON('practice:run', next)
  return next
}

export const getDifficulty = () => loadJSON<Difficulty>('practice:difficulty', 'normal')
export const saveDifficulty = (difficulty: Difficulty) => saveJSON('practice:difficulty', difficulty)

/** Recently seen answers, so practice doesn't repeat itself too soon. */
export function getRecent(kind: 'game' | 'quiz'): number[] {
  return loadJSON<number[]>(`recent:${kind}`, [])
}

export function pushRecent(kind: 'game' | 'quiz', ids: number[], keep = 60): void {
  saveJSON(`recent:${kind}`, [...ids, ...getRecent(kind).filter((id) => !ids.includes(id))].slice(0, keep))
}
