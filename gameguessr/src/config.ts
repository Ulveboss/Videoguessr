export const APP_NAME = 'GameGuessr'

/** Guesses per round in "Guess the game". Every miss or skip reveals another screenshot. */
export const MAX_GUESSES = 6

/** Hints in "Guess the game", unlocked after this many guesses have been used. */
export const HINTS = [
  { key: 'year', label: 'Release year', after: 2 },
  { key: 'genres', label: 'Genre', after: 3 },
  { key: 'platforms', label: 'Platforms', after: 4 },
  { key: 'developers', label: 'Developer', after: 5 },
] as const

export type Difficulty = 'easy' | 'normal' | 'hard'

/** Each difficulty draws from the N most rated games and most recognisable characters. */
export const DIFFICULTIES: Record<Difficulty, { label: string; games: number; characters: number }> = {
  easy: { label: 'Easy', games: 150, characters: 100 },
  normal: { label: 'Normal', games: 400, characters: 300 },
  hard: { label: 'Hard', games: Number.POSITIVE_INFINITY, characters: Number.POSITIVE_INFINITY },
}

export const DAILY_DIFFICULTY: Difficulty = 'normal'
export const CHARACTERS_PER_ROUND = 4

/** Day 1 of the daily puzzles. Days are counted in the player's local time. */
export const DAILY_EPOCH = '2026-01-01'
