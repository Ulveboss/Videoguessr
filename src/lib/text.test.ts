import { describe, expect, it } from 'vitest'
import { arabicNumerals, normalize, withinEditDistance } from './text'

describe('normalize', () => {
  it('strips accents, case and punctuation', () => {
    expect(normalize("Pokémon: Let's Go, Pikachu!")).toBe('pokemon lets go pikachu')
    expect(normalize('  Ōkami ')).toBe('okami')
    expect(normalize('NieR:Automata')).toBe('nier automata')
  })

  it('spells out ampersands', () => {
    expect(normalize('Ratchet & Clank')).toBe('ratchet and clank')
  })
})

describe('arabicNumerals', () => {
  it('converts standalone roman numerals', () => {
    expect(arabicNumerals('final fantasy vii')).toBe('final fantasy 7')
    expect(arabicNumerals('grand theft auto v')).toBe('grand theft auto 5')
    expect(arabicNumerals('vivid')).toBe('vivid')
  })
})

describe('withinEditDistance', () => {
  it('counts swaps of neighbouring letters as one edit', () => {
    expect(withinEditDistance('gerlat', 'geralt', 1)).toBe(true)
  })

  it('handles substitutions and length differences', () => {
    expect(withinEditDistance('gerald', 'geralt', 1)).toBe(true)
    expect(withinEditDistance('geral', 'geralt', 1)).toBe(true)
    expect(withinEditDistance('mario', 'luigi', 2)).toBe(false)
    expect(withinEditDistance('abc', 'abcdef', 2)).toBe(false)
  })
})
