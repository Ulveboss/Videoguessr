const COMBINING_MARKS = /[̀-ͯ]/g

/** Lowercase, strip accents and punctuation: "Pokémon: Let's Go!" → "pokemon lets go". */
export function normalize(input: string): string {
  return input
    .normalize('NFKD')
    .replace(COMBINING_MARKS, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’‘`´]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

const ROMAN: Record<string, string> = {
  ii: '2',
  iii: '3',
  iv: '4',
  v: '5',
  vi: '6',
  vii: '7',
  viii: '8',
  ix: '9',
  x: '10',
  xi: '11',
  xii: '12',
  xiii: '13',
  xiv: '14',
  xv: '15',
  xvi: '16',
}

/** "final fantasy vii" → "final fantasy 7", so either spelling finds the game. */
export function arabicNumerals(normalized: string): string {
  return normalized
    .split(' ')
    .map((word) => ROMAN[word] ?? word)
    .join(' ')
}

/**
 * True when `a` can be turned into `b` with at most `max` edits
 * (insert, delete, substitute, or swap two neighbouring letters).
 */
export function withinEditDistance(a: string, b: string, max: number): boolean {
  if (a === b) return true
  if (Math.abs(a.length - b.length) > max) return false
  const n = b.length
  let before: number[] = []
  let previous = Array.from({ length: n + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const current = new Array<number>(n + 1)
    current[0] = i
    let rowMin = i
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      let value = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        value = Math.min(value, before[j - 2] + 1)
      }
      current[j] = value
      if (value < rowMin) rowMin = value
    }
    if (rowMin > max) return false
    before = previous
    previous = current
  }
  return previous[n] <= max
}
