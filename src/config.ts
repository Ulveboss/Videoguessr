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
export const DIFFICULTY_ORDER: Difficulty[] = ['easy', 'normal', 'hard']

/**
 * The tiers don't overlap. Games and characters are sorted from best to least known and split
 * at these fractions: Easy is the best-known 20 % of games, Hard the less-known half, and so on.
 * Practice applies the decade filter first, so "Easy, 1990s" means the best-known 90s games.
 */
export const DIFFICULTIES: Record<
  Difficulty,
  { label: string; games: [number, number]; characters: [number, number] }
> = {
  easy: { label: 'Easy', games: [0, 0.2], characters: [0, 0.12] },
  normal: { label: 'Normal', games: [0.2, 0.5], characters: [0.12, 0.35] },
  hard: { label: 'Hard', games: [0.5, 1], characters: [0.35, 1] },
}

export type Decade = 'old' | '1990' | '2000' | '2010' | '2020'

export const DECADES: { key: Decade; label: string }[] = [
  { key: 'old', label: 'Before 1990' },
  { key: '1990', label: '1990s' },
  { key: '2000', label: '2000s' },
  { key: '2010', label: '2010s' },
  { key: '2020', label: '2020s' },
]

export const CHARACTERS_PER_ROUND = 4

/** Day 1 of the daily puzzles. Days are counted in the player's local time. */
export const DAILY_EPOCH = '2026-01-01'
