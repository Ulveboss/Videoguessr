import { describe, expect, it } from 'vitest'
import type { Character, PoolGame, SearchGame } from '../data/types'
import { judgeCharacterGame, judgeGameGuess } from './judge'
import { dailyCharacters, dailyGame, pickCharacters } from './rounds'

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

describe('daily picks', () => {
  const pool: PoolGame[] = search.map((g) => ({
    id: g.id,
    name: g.name,
    url: null,
    year: g.year,
    rank: g.rank,
    cover: null,
    shots: ['a', 'b', 'c'],
    genres: [],
    platforms: [],
    developers: [],
    series: [],
  }))

  it('gives the same game for the same day', () => {
    expect(dailyGame(pool, 42).id).toBe(dailyGame(pool, 42).id)
  })

  it('goes through every game before repeating', () => {
    const ids = new Set(Array.from({ length: pool.length }, (_, i) => dailyGame(pool, i + 1).id))
    expect(ids.size).toBe(pool.length)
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
    const round = pickCharacters(cast, byId)
    expect(round.map((c) => c.id)).toEqual([1, 3, 5, 6])
    const daily = dailyCharacters(cast, byId, 3)
    expect(daily).toHaveLength(4)
    expect(dailyCharacters(cast, byId, 3).map((c) => c.id)).toEqual(daily.map((c) => c.id))
  })
})
