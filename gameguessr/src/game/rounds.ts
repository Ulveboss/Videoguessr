import { CHARACTERS_PER_ROUND, DAILY_DIFFICULTY, DIFFICULTIES, type Difficulty } from '../config'
import type { Character, PoolGame, SearchGame } from '../data/types'
import { seededRandom, shuffle } from '../lib/random'

const mod = (n: number, m: number) => ((n % m) + m) % m

export function gamesFor(pool: PoolGame[], difficulty: Difficulty): PoolGame[] {
  const sorted = [...pool].sort((a, b) => a.rank - b.rank)
  return sorted.slice(0, Math.max(1, Math.min(DIFFICULTIES[difficulty].games, sorted.length)))
}

export function charactersFor(characters: Character[], difficulty: Difficulty): Character[] {
  const sorted = [...characters].sort((a, b) => a.rank - b.rank)
  const wanted = Math.max(CHARACTERS_PER_ROUND * 2, DIFFICULTIES[difficulty].characters)
  return sorted.slice(0, Math.min(wanted, sorted.length))
}

/** Everyone gets the same order: the list sorted by id, then shuffled with a fixed seed. */
function stableOrder<T extends { id: number }>(items: T[], salt: string): T[] {
  return shuffle(
    [...items].sort((a, b) => a.id - b.id),
    seededRandom(salt),
  )
}

/** Today's game. Walks through the whole pool before any game repeats. */
export function dailyGame(pool: PoolGame[], day: number): PoolGame {
  const order = stableOrder(gamesFor(pool, DAILY_DIFFICULTY), 'daily-game')
  return order[mod(day - 1, order.length)]
}

export function randomGame(pool: PoolGame[], difficulty: Difficulty, avoid: ReadonlySet<number>): PoolGame {
  const candidates = gamesFor(pool, difficulty)
  const fresh = candidates.filter((game) => !avoid.has(game.id))
  const source = fresh.length ? fresh : candidates
  return source[Math.floor(Math.random() * source.length)]
}

/** Screenshot order for a round. Seeded for the daily game so everyone sees the same first shot. */
export function orderShots(game: PoolGame, seed?: string): string[] {
  return shuffle(game.shots, seed ? seededRandom(seed) : Math.random)
}

export function dailyShots(game: PoolGame, day: string): string[] {
  return orderShots(game, `daily-shots:${day}:${game.id}`)
}

/** Takes characters in order, skipping ones whose main game or series is already in the round. */
export function pickCharacters(
  ordered: Character[],
  byId: Map<number, SearchGame>,
  start = 0,
  count = CHARACTERS_PER_ROUND,
): Character[] {
  const picked: Character[] = []
  const usedGames = new Set<number>()
  const usedSeries = new Set<string>()
  for (let i = 0; i < ordered.length && picked.length < count; i++) {
    const character = ordered[mod(start + i, ordered.length)]
    const mainGame = character.games[0]
    const series = byId.get(mainGame)?.series ?? []
    if (usedGames.has(mainGame) || series.some((key) => usedSeries.has(key))) continue
    picked.push(character)
    usedGames.add(mainGame)
    series.forEach((key) => usedSeries.add(key))
  }
  // Tiny datasets can't always satisfy the rule; fill up anyway.
  for (let i = 0; i < ordered.length && picked.length < count; i++) {
    const character = ordered[mod(start + i, ordered.length)]
    if (!picked.includes(character)) picked.push(character)
  }
  return picked
}

export function dailyCharacters(characters: Character[], byId: Map<number, SearchGame>, day: number): Character[] {
  const order = stableOrder(charactersFor(characters, DAILY_DIFFICULTY), 'daily-characters')
  return pickCharacters(order, byId, (day - 1) * CHARACTERS_PER_ROUND)
}

export function randomCharacters(
  characters: Character[],
  byId: Map<number, SearchGame>,
  difficulty: Difficulty,
  avoid: ReadonlySet<number>,
): Character[] {
  const candidates = charactersFor(characters, difficulty)
  const fresh = candidates.filter((c) => !avoid.has(c.id))
  return pickCharacters(shuffle(fresh.length >= CHARACTERS_PER_ROUND * 2 ? fresh : candidates), byId)
}
