import { useEffect, useState } from 'react'
import { CHARACTERS_PER_ROUND } from '../config'
import { buildSearchIndex, type SearchIndex } from '../lib/search'
import type { Character, DatasetMeta, PoolGame, SearchGame } from './types'

export interface Dataset {
  meta: DatasetMeta
  search: SearchGame[]
  pool: PoolGame[]
  characters: Character[]
  byId: Map<number, SearchGame>
  index: SearchIndex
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
    return {
      meta,
      search,
      pool,
      characters,
      byId: new Map(search.map((game) => [game.id, game])),
      index: buildSearchIndex(search),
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
