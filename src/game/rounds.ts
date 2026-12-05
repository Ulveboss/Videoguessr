import { CHARACTERS_PER_ROUND, DECADES, DIFFICULTIES, type Decade, type Difficulty } from '../config'
import type { Character, PoolGame, SearchGame } from '../data/types'
import { seededRandom, shuffle } from '../lib/random'

const mod = (n: number, m: number) => ((n % m) + m) % m

export function decadeOf(year: number | null): Decade | null {
  if (year == null) return null
  if (year < 1990) return 'old'
  if (year >= 2020) return '2020'
  return String(Math.floor(year / 10) * 10) as Decade
}

/** No filter, or every decade selected, lets everything through (including games without a year). */
export function inDecades(year: number | null, decades?: ReadonlySet<Decade> | null): boolean {
  if (!decades || decades.size >= DECADES.length) return true
  const decade = decadeOf(year)
  return decade != null && decades.has(decade)
}

/** One difficulty's share of a list sorted from best to least known. */
function tier<T>(sorted: T[], [from, to]: [number, number], minSize: number): T[] {
  const start = Math.round(sorted.length * from)
  const end = Math.round(sorted.length * to)
  const slice = sorted.slice(start, end)
  // A narrow decade filter can leave a tier nearly empty: then use the whole filtered list.
  return slice.length >= minSize ? slice : sorted
}

export function gamesFor(pool: PoolGame[], difficulty: Difficulty, decades?: ReadonlySet<Decade> | null): PoolGame[] {
  const sorted = pool.filter((game) => inDecades(game.year, decades)).sort((a, b) => a.rank - b.rank)
  return tier(sorted, DIFFICULTIES[difficulty].games, 1)
}

export function charactersFor(
  characters: Character[],
  byId: Map<number, SearchGame>,
  difficulty: Difficulty,
  decades?: ReadonlySet<Decade> | null,
): Character[] {
  const sorted = characters
    .filter((c) => c.games.some((id) => inDecades(byId.get(id)?.year ?? null, decades)))
    .sort((a, b) => a.rank - b.rank)
  return tier(sorted, DIFFICULTIES[difficulty].characters, CHARACTERS_PER_ROUND)
}

/** Everyone gets the same order: the list sorted by id, then shuffled with a fixed seed. */
function stableOrder<T extends { id: number }>(items: T[], salt: string): T[] {
  return shuffle(
    [...items].sort((a, b) => a.id - b.id),
    seededRandom(salt),
  )
}

/** Today's game for one difficulty. Walks through the whole tier before any game repeats. */
export function dailyGame(pool: PoolGame[], day: number, difficulty: Difficulty): PoolGame {
  const order = stableOrder(gamesFor(pool, difficulty), `daily-game:${difficulty}`)
  return order[mod(day - 1, order.length)]
}

/** A random game, or null when nothing matches the filters. */
export function randomGame(
  pool: PoolGame[],
  difficulty: Difficulty,
  decades: ReadonlySet<Decade>,
  avoid: ReadonlySet<number>,
): PoolGame | null {
  const candidates = gamesFor(pool, difficulty, decades)
  if (!candidates.length) return null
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

/** Today's four characters for one difficulty. */
export function dailyCharacters(
  characters: Character[],
  byId: Map<number, SearchGame>,
  day: number,
  difficulty: Difficulty,
): Character[] {
  const order = stableOrder(charactersFor(characters, byId, difficulty), `daily-characters:${difficulty}`)
  return pickCharacters(order, byId, (day - 1) * CHARACTERS_PER_ROUND)
}

/** Four random characters, or an empty list when the filters leave too few. */
export function randomCharacters(
  characters: Character[],
  byId: Map<number, SearchGame>,
  difficulty: Difficulty,
  decades: ReadonlySet<Decade>,
  avoid: ReadonlySet<number>,
): Character[] {
  const candidates = charactersFor(characters, byId, difficulty, decades)
  if (candidates.length < CHARACTERS_PER_ROUND) return []
  const fresh = candidates.filter((c) => !avoid.has(c.id))
  return pickCharacters(shuffle(fresh.length >= CHARACTERS_PER_ROUND * 2 ? fresh : candidates), byId)
}
