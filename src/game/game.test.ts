import { describe, expect, it } from 'vitest'
import type { Character, PoolGame, SearchGame } from '../data/types'
import { judgeCharacterGame, judgeCharacterName, judgeGameGuess } from './judge'
import { charactersFor, dailyCharacters, dailyGame, decadeOf, gamesFor, pickCharacters } from './rounds'

const search: SearchGame[] = [
  { id: 1, name: 'The Last of Us', year: 2013, alt: [], series: ['c11'], rel: [2], rank: 1 },
  { id: 2, name: 'The Last of Us Part I', year: 2022, alt: [], series: ['c11'], rel: [1], rank: 5 },
  { id: 3, name: 'The Last of Us Part II', year: 2020, alt: [], series: ['c11'], rel: [], rank: 3 },
  { id: 4, name: 'Celeste', year: 2018, alt: [], series: [], rel: [], rank: 2 },
  { id: 5, name: 'Hades', year: 2020, alt: [], series: [], rel: [], rank: 4 },
  { id: 6, name: 'Portal', year: 2007, alt: [], series: ['c7'], rel: [], rank: 6 },
  { id: 7, name: 'Portal 2', year: 2011, alt: [], series: ['c7'], rel: [], rank: 7 },
]
const byId = new Map(search.map((g) => [g.id, g]))

function character(id: number, games: number[]): Character {
  return { id, name: `C${id}`, akas: [], image: `img${id}`, games, url: null, rank: id }
}

describe('judgeGameGuess', () => {
  it('counts remakes as the same game', () => {
    expect(judgeGameGuess(byId.get(1)!, 1, byId)).toBe('correct')
    expect(judgeGameGuess(byId.get(2)!, 1, byId)).toBe('correct')
    expect(judgeGameGuess(byId.get(1)!, 2, byId)).toBe('correct')
  })

  it('gives "series" for another game in the same series', () => {
    expect(judgeGameGuess(byId.get(3)!, 1, byId)).toBe('series')
    expect(judgeGameGuess(byId.get(4)!, 1, byId)).toBe('wrong')
  })
})

describe('judgeCharacterGame', () => {
  const ellie = character(100, [1, 3])
  it('accepts any game the character is in, and remakes of them', () => {
    expect(judgeCharacterGame(byId.get(3)!, ellie, byId)).toBe('correct')
    expect(judgeCharacterGame(byId.get(2)!, ellie, byId)).toBe('correct')
  })

  it('gives half credit for the right series and none for nothing', () => {
    const joelInFirstOnly = character(101, [1])
    expect(judgeCharacterGame(byId.get(3)!, joelInFirstOnly, byId)).toBe('series')
    expect(judgeCharacterGame(byId.get(4)!, ellie, byId)).toBe('wrong')
    expect(judgeCharacterGame(null, ellie, byId)).toBe('wrong')
  })
})

describe('judgeCharacterName', () => {
  const zelda = character(200, [1])
  zelda.name = 'Princess Zelda'
  it('accepts a pick that names the character either way round', () => {
    expect(judgeCharacterName({ id: 1, name: 'Princess Zelda', alt: [], rank: 1 }, zelda)).toBe(true)
    expect(judgeCharacterName({ id: 2, name: 'Zelda', alt: [], rank: 2 }, zelda)).toBe(true)
    expect(judgeCharacterName({ id: 3, name: 'Princess Peach', alt: [], rank: 3 }, zelda)).toBe(false)
    expect(judgeCharacterName(null, zelda)).toBe(false)
  })
})

describe('difficulty tiers and decades', () => {
  const pool: PoolGame[] = Array.from({ length: 20 }, (_, i) => ({
    id: 100 + i,
    name: `G${i}`,
    url: null,
    year: 1985 + i * 2,
    rank: i + 1,
    cover: null,
    shots: ['a', 'b', 'c'],
    genres: [],
    platforms: [],
    developers: [],
    series: [],
  }))

  it('splits the pool into tiers that do not overlap', () => {
    const ids = (list: PoolGame[]) => list.map((g) => g.id)
    const easy = ids(gamesFor(pool, 'easy'))
    const normal = ids(gamesFor(pool, 'normal'))
    const hard = ids(gamesFor(pool, 'hard'))
    expect(easy).toEqual([100, 101, 102, 103])
    expect(normal).toHaveLength(6)
    expect(hard).toHaveLength(10)
    expect(new Set([...easy, ...normal, ...hard]).size).toBe(20)
  })

  it('filters by decade before splitting into tiers', () => {
    expect(decadeOf(1987)).toBe('old')
    expect(decadeOf(1999)).toBe('1990')
    expect(decadeOf(2024)).toBe('2020')
    const nineties = gamesFor(pool, 'easy', new Set(['1990'] as const))
    expect(nineties.length).toBeGreaterThan(0)
    expect(nineties.every((g) => decadeOf(g.year) === '1990')).toBe(true)
  })

  it('gives each difficulty its own daily game, the same all day', () => {
    const picks = (['easy', 'normal', 'hard'] as const).map((d) => dailyGame(pool, 42, d).id)
    expect(new Set(picks).size).toBe(3)
    expect(dailyGame(pool, 42, 'hard').id).toBe(picks[2])
  })

  it('goes through a whole tier before repeating a daily game', () => {
    const tier = gamesFor(pool, 'hard')
    const ids = new Set(Array.from({ length: tier.length }, (_, i) => dailyGame(pool, i + 1, 'hard').id))
    expect(ids.size).toBe(tier.length)
  })

  it('gives each difficulty four different daily characters', () => {
    const cast = Array.from({ length: 60 }, (_, i) => character(300 + i, [1000 + i]))
    const all = (['easy', 'normal', 'hard'] as const).flatMap((d) => dailyCharacters(cast, byId, 7, d).map((c) => c.id))
    expect(all).toHaveLength(12)
    expect(new Set(all).size).toBe(12)
    expect(charactersFor(cast, byId, 'easy').map((c) => c.id)).toEqual(cast.slice(0, 7).map((c) => c.id))
  })

  it('never puts two characters from the same game or series in one round', () => {
    const cast = [
      character(1, [1]),
      character(2, [3]),
      character(3, [4]),
      character(4, [4]),
      character(5, [5]),
      character(6, [6]),
      character(7, [7]),
      character(8, [2]),
    ]
    expect(pickCharacters(cast, byId).map((c) => c.id)).toEqual([1, 3, 5, 6])
  })
})
