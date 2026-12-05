import { DECADES, MAX_GUESSES, type Decade, type Difficulty } from '../config'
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

const gameKey = (day: string, difficulty: Difficulty) => `daily:game:${day}:${difficulty}`
const quizKey = (day: string, difficulty: Difficulty) => `daily:quiz:${day}:${difficulty}`

export const loadDailyGame = (day: string, difficulty: Difficulty) =>
  loadJSON<SavedGameRound | null>(gameKey(day, difficulty), null)
export const saveDailyGame = (day: string, difficulty: Difficulty, round: SavedGameRound) =>
  saveJSON(gameKey(day, difficulty), round)
export const loadDailyQuiz = (day: string, difficulty: Difficulty) =>
  loadJSON<SavedQuizRound | null>(quizKey(day, difficulty), null)
export const saveDailyQuiz = (day: string, difficulty: Difficulty, round: SavedQuizRound) =>
  saveJSON(quizKey(day, difficulty), round)

// ----- Daily stats ------------------------------------------------------------------------

export interface GameStats {
  /** Daily games played and won (three a day). */
  played: number
  won: number
  /** Days in a row with all three daily games finished. */
  streak: number
  bestStreak: number
  /** distribution[i] = games won with i + 1 guesses. */
  distribution: number[]
  lastDay: string | null
  /** Rounds already counted, as "day:difficulty". */
  recorded: string[]
}

export interface QuizStats {
  /** Days with all three daily rounds checked. */
  played: number
  points: number
  best: number
  streak: number
  bestStreak: number
  lastDay: string | null
}

function emptyGameStats(): GameStats {
  return {
    played: 0,
    won: 0,
    streak: 0,
    bestStreak: 0,
    distribution: Array(MAX_GUESSES).fill(0),
    lastDay: null,
    recorded: [],
  }
}

export function getGameStats(): GameStats {
  const stats = { ...emptyGameStats(), ...loadJSON<Partial<GameStats>>('stats:game', {}) }
  if (!Array.isArray(stats.distribution) || stats.distribution.length !== MAX_GUESSES) {
    stats.distribution = Array(MAX_GUESSES).fill(0)
  }
  if (!Array.isArray(stats.recorded)) stats.recorded = []
  return stats
}

/** Counts one finished daily game. `dayComplete` is true when it was the last of the three. */
export function recordDailyGame(
  day: string,
  difficulty: Difficulty,
  won: boolean,
  guessesUsed: number,
  dayComplete: boolean,
): GameStats {
  const stats = getGameStats()
  const key = `${day}:${difficulty}`
  if (!stats.recorded.includes(key)) {
    stats.played += 1
    if (won) {
      stats.won += 1
      stats.distribution[Math.min(MAX_GUESSES, guessesUsed) - 1] += 1
    }
    stats.recorded = [key, ...stats.recorded].slice(0, 12)
  }
  if (dayComplete && stats.lastDay !== day) {
    stats.streak = stats.lastDay === previousDateKey(day) ? stats.streak + 1 : 1
    stats.bestStreak = Math.max(stats.bestStreak, stats.streak)
    stats.lastDay = day
  }
  saveJSON('stats:game', stats)
  return stats
}

const QUIZ_STATS_KEY = 'stats:quiz:v2'

export function getQuizStats(): QuizStats {
  return {
    played: 0,
    points: 0,
    best: 0,
    streak: 0,
    bestStreak: 0,
    lastDay: null,
    ...loadJSON<Partial<QuizStats>>(QUIZ_STATS_KEY, {}),
  }
}

/** Counts a day once all three daily quiz rounds are checked. */
export function recordDailyQuiz(day: string, points: number): QuizStats {
  const stats = getQuizStats()
  if (stats.lastDay === day) return stats
  stats.played += 1
  stats.points += points
  stats.best = Math.max(stats.best, points)
  stats.streak = stats.lastDay === previousDateKey(day) ? stats.streak + 1 : 1
  stats.bestStreak = Math.max(stats.bestStreak, stats.streak)
  stats.lastDay = day
  saveJSON(QUIZ_STATS_KEY, stats)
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

export function getDecades(): Set<Decade> {
  const saved = loadJSON<Decade[]>('practice:decades', [])
  const valid = saved.filter((d) => DECADES.some((option) => option.key === d))
  return new Set(valid.length ? valid : DECADES.map((d) => d.key))
}
export const saveDecades = (decades: ReadonlySet<Decade>) => saveJSON('practice:decades', [...decades])

/** Recently seen answers, so practice doesn't repeat itself too soon. */
export function getRecent(kind: 'game' | 'quiz'): number[] {
  return loadJSON<number[]>(`recent:${kind}`, [])
}

export function pushRecent(kind: 'game' | 'quiz', ids: number[], keep = 60): void {
  saveJSON(`recent:${kind}`, [...ids, ...getRecent(kind).filter((id) => !ids.includes(id))].slice(0, keep))
}
