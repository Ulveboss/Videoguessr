import { describe, expect, it } from 'vitest'
import type { SearchGame } from '../data/types'
import { buildSearchIndex, searchGames } from './search'

let nextId = 1
function game(name: string, alt: string[] = [], year = 2000): SearchGame {
  const id = nextId++
  return { id, name, year, alt, series: [], rel: [], rank: id }
}

const games = [
  game('The Witcher 3: Wild Hunt', ['TW3']),
  game('The Elder Scrolls V: Skyrim', ['Skyrim']),
  game('Grand Theft Auto V', ['GTA V']),
  game('The Legend of Zelda: Breath of the Wild', ['BotW']),
  game('Final Fantasy VII', ['FF7']),
  game('The Witcher 2: Assassins of Kings'),
  game('The Witcher'),
  game('Ōkami'),
  game('Witchery Simulator'),
]
const index = buildSearchIndex(games)
const top = (query: string) => searchGames(index, query)[0]?.game.name

describe('searchGames', () => {
  it('puts an exact match first, then popular prefix matches', () => {
    const names = searchGames(index, 'witcher').map((hit) => hit.game.name)
    expect(names.slice(0, 3)).toEqual(['The Witcher', 'The Witcher 3: Wild Hunt', 'The Witcher 2: Assassins of Kings'])
    expect(names).toContain('Witchery Simulator')
  })

  it('finds games by alternative names and says so', () => {
    const hit = searchGames(index, 'botw')[0]
    expect(hit.game.name).toBe('The Legend of Zelda: Breath of the Wild')
    expect(hit.matchedAlt).toBe('BotW')
  })

  it('treats roman and arabic numerals the same', () => {
    expect(top('final fantasy 7')).toBe('Final Fantasy VII')
    expect(top('gta 5')).toBe('Grand Theft Auto V')
  })

  it('ignores accents, articles and word order gaps', () => {
    expect(top('okami')).toBe('Ōkami')
    expect(top('legend of zelda')).toBe('The Legend of Zelda: Breath of the Wild')
    expect(top('zelda breath')).toBe('The Legend of Zelda: Breath of the Wild')
  })

  it('forgives small typos', () => {
    expect(top('skyrm')).toBe('The Elder Scrolls V: Skyrim')
  })

  it('returns nothing for an empty query', () => {
    expect(searchGames(index, '   ')).toEqual([])
  })
})
