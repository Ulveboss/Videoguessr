import { normalize, withinEditDistance } from './text'

/** Words that don't identify a character on their own ("Princess", "Commander", "the"). */
const NOT_ENOUGH_ALONE = new Set([
  'the',
  'of',
  'a',
  'an',
  'and',
  'de',
  'da',
  'del',
  'della',
  'di',
  'du',
  'des',
  'la',
  'le',
  'el',
  'los',
  'las',
  'von',
  'van',
  'der',
  'den',
  'mr',
  'mrs',
  'ms',
  'miss',
  'mister',
  'dr',
  'doctor',
  'sir',
  'lady',
  'lord',
  'king',
  'queen',
  'prince',
  'princess',
  'captain',
  'commander',
  'general',
  'sergeant',
  'sgt',
  'agent',
  'master',
  'professor',
  'prof',
  'officer',
  'detective',
  'big',
  'little',
  'old',
  'young',
  'great',
  'black',
  'white',
  'red',
  'blue',
  'green',
  'dark',
  'uncle',
  'aunt',
  'saint',
  'st',
  'jr',
  'sr',
  'ii',
  'iii',
  'iv',
])

/** Every spelling a character answers to: name, akas, and versions without brackets or nicknames. */
function spellings(name: string, akas: string[]): string[] {
  const out = new Set<string>()
  for (const raw of [name, ...akas]) {
    out.add(normalize(raw))
    const withoutBrackets = raw.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    out.add(normalize(withoutBrackets))
    for (const match of raw.matchAll(/["“”]([^"“”]+)["“”]/g)) out.add(normalize(match[1]))
    out.add(normalize(withoutBrackets.replace(/["“”][^"“”]+["“”]/g, ' ')))
  }
  out.delete('')
  return [...out]
}

/** Allowed typos for a whole name of this length. */
function typoAllowance(length: number): number {
  if (length <= 4) return 0
  if (length <= 8) return 1
  return 2
}

/** Allowed typos for a single word of this length. */
function wordTypoAllowance(length: number): number {
  return length >= 6 ? 1 : 0
}

/**
 * Does the guess name this character? Accepts the full name or an aka with small typos,
 * or one distinctive word of it ("Geralt", "Shepard", "Ezio"), or several words that all
 * appear in it ("Ezio Auditore").
 */
export function isCharacterNameMatch(guess: string, name: string, akas: string[] = []): boolean {
  const g = normalize(guess)
  if (!g) return false
  const guessWords = g.split(' ')

  for (const spelling of spellings(name, akas)) {
    if (withinEditDistance(g, spelling, typoAllowance(spelling.length))) return true
    const words = spelling.split(' ')
    if (words.length < 2) continue

    if (guessWords.length === 1) {
      for (const word of words) {
        if (word.length < 3 || NOT_ENOUGH_ALONE.has(word)) continue
        if (withinEditDistance(g, word, wordTypoAllowance(word.length))) return true
      }
    } else {
      const allPresent = guessWords.every((gw) =>
        words.some((word) => withinEditDistance(gw, word, wordTypoAllowance(word.length))),
      )
      const hasDistinctiveWord = guessWords.some((gw) => gw.length >= 3 && !NOT_ENOUGH_ALONE.has(gw))
      if (allPresent && hasDistinctiveWord) return true
    }
  }
  return false
}
