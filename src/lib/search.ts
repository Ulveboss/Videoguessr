import { arabicNumerals, normalize, withinEditDistance } from './text'

interface Key {
  text: string
  compact: string
  words: string[]
  primary: boolean
  /** The original spelling, shown as "matches …" when an alternative name was hit. */
  label: string
}

/** Anything with a name, alternative names and a popularity rank (1 = best known). */
export interface Searchable {
  id: number
  name: string
  alt: string[]
  rank: number
}

interface Entry<T extends Searchable> {
  item: T
  keys: Key[]
}

export interface SearchIndex<T extends Searchable> {
  entries: Entry<T>[]
  total: number
}

export interface SearchHit<T extends Searchable> {
  item: T
  /** Set when the query matched an alternative name, e.g. "BotW". */
  matchedAlt: string | null
  score: number
}

interface Query {
  text: string
  compact: string
  words: string[]
}

export function buildSearchIndex<T extends Searchable>(items: T[]): SearchIndex<T> {
  const entries = items.map((item) => {
    const keys: Key[] = []
    const seen = new Set<string>()
    const add = (text: string, primary: boolean, label: string) => {
      if (!text || seen.has(text)) return
      seen.add(text)
      keys.push({ text, compact: text.replace(/ /g, ''), words: text.split(' '), primary, label })
    }
    ;[item.name, ...item.alt].forEach((raw, i) => {
      const normalized = normalize(raw)
      for (const variant of [normalized, normalized.replace(/^(the|a|an) /, '')]) {
        add(variant, i === 0, raw)
        add(arabicNumerals(variant), i === 0, raw)
      }
    })
    return { item, keys }
  })
  return { entries, total: items.length }
}

function wordsInOrder(query: string[], key: string[]): boolean {
  let j = 0
  for (const word of query) {
    while (j < key.length && !key[j].startsWith(word)) j++
    if (j === key.length) return false
    j++
  }
  return true
}

function exactScore(q: Query, key: Key): number {
  const k = key.text
  if (k === q.text) return 100
  if (k.startsWith(q.text)) return 90 - Math.min(8, (k.length - q.text.length) / 6)
  if (k.includes(` ${q.text}`)) return 72
  if (q.words.length > 1 && wordsInOrder(q.words, key.words)) return 64
  if (k.includes(q.text)) return 52
  if (q.compact.length >= 3 && key.compact.includes(q.compact)) return 46
  return 0
}

function fuzzyScore(q: Query, key: Key): number {
  if (q.text.length < 4) return 0
  const max = q.text.length >= 8 ? 2 : 1
  if (withinEditDistance(q.text, key.text.slice(0, q.text.length), max)) return 30
  if (withinEditDistance(q.text, key.text, max)) return 30
  return 0
}

/** Best matches for what the player has typed so far, most likely first. */
export function search<T extends Searchable>(index: SearchIndex<T>, rawQuery: string, limit = 8): SearchHit<T>[] {
  const base = normalize(rawQuery)
  if (!base) return []
  const queries: Query[] = [...new Set([base, arabicNumerals(base)])].map((text) => ({
    text,
    compact: text.replace(/ /g, ''),
    words: text.split(' '),
  }))

  const hits: SearchHit<T>[] = []
  const found = new Set<number>()
  const run = (scorer: (q: Query, key: Key) => number) => {
    for (const entry of index.entries) {
      if (found.has(entry.item.id)) continue
      let best = 0
      let bestKey: Key | null = null
      for (const key of entry.keys) {
        for (const q of queries) {
          const raw = scorer(q, key)
          const score = raw > 0 ? raw + (key.primary ? 3 : 0) : 0
          if (score > best) {
            best = score
            bestKey = key
          }
        }
      }
      if (best > 0 && bestKey) {
        found.add(entry.item.id)
        const popularity = 10 * (1 - (entry.item.rank - 1) / Math.max(1, index.total))
        hits.push({ item: entry.item, matchedAlt: bestKey.primary ? null : bestKey.label, score: best + popularity })
      }
    }
  }

  run(exactScore)
  if (hits.length < limit) run(fuzzyScore)
  hits.sort((a, b) => b.score - a.score || a.item.rank - b.item.rank)
  return hits.slice(0, limit)
}
