import { describe, expect, it } from 'vitest'
import { isCharacterNameMatch as matches } from './nameMatch'

describe('isCharacterNameMatch', () => {
  it('accepts the full name, any case, with small typos', () => {
    expect(matches('geralt of rivia', 'Geralt of Rivia')).toBe(true)
    expect(matches('Gerlat of Rivia', 'Geralt of Rivia')).toBe(true)
    expect(matches('Mairo', 'Mario')).toBe(true)
  })

  it('accepts one distinctive word of a longer name', () => {
    expect(matches('Geralt', 'Geralt of Rivia')).toBe(true)
    expect(matches('Gerlat', 'Geralt of Rivia')).toBe(true)
    expect(matches('Zelda', 'Princess Zelda')).toBe(true)
    expect(matches('Shepard', 'Commander Shepard')).toBe(true)
    expect(matches('Chief', 'Master Chief')).toBe(true)
  })

  it('rejects words that do not identify anyone on their own', () => {
    expect(matches('of', 'Geralt of Rivia')).toBe(false)
    expect(matches('Princess', 'Princess Zelda')).toBe(false)
    expect(matches('Commander', 'Commander Shepard')).toBe(false)
    expect(matches('Big', 'Big Boss')).toBe(false)
  })

  it('accepts several words that all appear in the name', () => {
    expect(matches('Ezio Auditore', 'Ezio Auditore da Firenze')).toBe(true)
    expect(matches('Leon Kennedy', 'Leon S. Kennedy')).toBe(true)
    expect(matches('Ezio Kennedy', 'Ezio Auditore da Firenze')).toBe(false)
  })

  it('uses akas, nicknames and bracketed qualifiers', () => {
    expect(matches('Joel Miller', 'Joel', ['Joel Miller'])).toBe(true)
    expect(matches('Dee', 'Dennis "Dee" Reynolds')).toBe(true)
    expect(matches('Link', 'Link (Breath of the Wild)')).toBe(true)
  })

  it('ignores accents and handles very short names exactly', () => {
    expect(matches('Altair', "Altaïr Ibn-La'Ahad")).toBe(true)
    expect(matches('2b', '2B')).toBe(true)
    expect(matches('9S', '2B')).toBe(false)
    expect(matches('V', 'V')).toBe(true)
    expect(matches('X', 'V')).toBe(false)
  })

  it('rejects other characters', () => {
    expect(matches('Luigi', 'Mario')).toBe(false)
    expect(matches('Daisy', 'Princess Peach')).toBe(false)
    expect(matches('', 'Mario')).toBe(false)
  })
})
