import { useEffect, useState } from 'react'
import { CHARACTERS_PER_ROUND } from '../config'
import { buildSearchIndex, type SearchIndex } from '../lib/search'
import { normalize } from '../lib/text'
import type { Character, CharacterName, DatasetMeta, PoolGame, SearchGame } from './types'

export interface Dataset {
  meta: DatasetMeta
  search: SearchGame[]
  pool: PoolGame[]
  characters: Character[]
  byId: Map<number, SearchGame>
  gameIndex: SearchIndex<SearchGame>
  /** Character names for the name autocomplete, keyed by normalised name. */
  names: Map<string, CharacterName>
  nameIndex: SearchIndex<CharacterName>
}

/** One autocomplete entry per distinct character name, so duplicates (two "Link"s) show once. */
function buildNames(characters: Character[]): Map<string, CharacterName> {
  const names = new Map<string, CharacterName>()
  for (const c of [...characters].sort((a, b) => a.rank - b.rank)) {
    const key = normalize(c.name)
    const existing = names.get(key)
    if (existing) {
      for (const aka of c.akas) if (!existing.alt.includes(aka)) existing.alt.push(aka)
    } else {
      names.set(key, { id: c.id, name: c.name, alt: [...c.akas], rank: names.size + 1 })
    }
  }
  return names
}

export type DatasetState =
  | { status: 'loading' }
  | { status: 'missing' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: Dataset }

async function getJson<T>(file: string, version?: string): Promise<T | null> {
  const url = `${import.meta.env.BASE_URL}data/${file}${version ? `?v=${encodeURIComponent(version)}` : ''}`
  const res = await fetch(url, { cache: version ? 'default' : 'no-cache' })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`Couldn't load data/${file} (HTTP ${res.status}).`)
  // The dev server answers missing files with index.html, so check what came back.
  if (!(res.headers.get('content-type') ?? '').includes('json')) return null
  return (await res.json()) as T
}

let pending: Promise<Dataset | null> | null = null

/** Loads the dataset once. meta.json is always revalidated; its version keys the other files. */
export function loadDataset(): Promise<Dataset | null> {
  pending ??= (async () => {
    const meta = await getJson<DatasetMeta>('meta.json')
    if (!meta) return null
    const [search, pool, characters] = await Promise.all([
      getJson<SearchGame[]>('search.json', meta.version),
      getJson<PoolGame[]>('pool.json', meta.version),
      getJson<Character[]>('characters.json', meta.version),
    ])
    if (!search || !pool || !characters) return null
    if (!pool.length) {
      throw new Error('The game list has no games with enough screenshots. Run npm run dataset again.')
    }
    if (characters.length < CHARACTERS_PER_ROUND) {
      throw new Error('The game list has too few characters for the quiz. Run npm run dataset again.')
    }
    const names = buildNames(characters)
    return {
      meta,
      search,
      pool,
      characters,
      byId: new Map(search.map((game) => [game.id, game])),
      gameIndex: buildSearchIndex(search),
      names,
      nameIndex: buildSearchIndex([...names.values()]),
    }
  })()
  return pending
}

export function useDataset(): DatasetState {
  const [state, setState] = useState<DatasetState>({ status: 'loading' })
  useEffect(() => {
    let alive = true
    loadDataset()
      .then((data) => {
        if (alive) setState(data ? { status: 'ready', data } : { status: 'missing' })
      })
      .catch((err: unknown) => {
        pending = null
        if (alive) setState({ status: 'error', message: err instanceof Error ? err.message : String(err) })
      })
    return () => {
      alive = false
    }
  }, [])
  return state
}
