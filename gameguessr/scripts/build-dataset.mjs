#!/usr/bin/env node
/**
 * Builds the GameGuessr dataset from IGDB.
 *
 *   npm run dataset     writes public/data/*.json (used by `npm run dev`, copied by `npm run build`)
 *   npm run refresh     writes public/data and dist/data, so a built site updates in place
 *
 * Reads TWITCH_CLIENT_ID and TWITCH_CLIENT_SECRET from the environment or from .env in the
 * project root. Uses only Node built-ins (Node 20+), so a server that just refreshes data
 * doesn't need `npm install`.
 *
 * The secret is only ever sent to Twitch/IGDB. Nothing in the output files contains it.
 */
import { existsSync } from 'node:fs'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const DEFAULTS = {
  out: ['public/data'],
  search: 3000, // games offered in autocomplete; characters must come from one of these
  pool: 800, // games that can be the answer in "Guess the game"
  minShots: 3, // a game needs this many screenshots to be in the pool
  maxShots: 6, // screenshots kept per game (one per guess)
  characters: 1000, // characters kept for the quiz, most recognisable first
  minMugShot: 100, // skip character pictures smaller than this (px)
}

const HELP = `Build the GameGuessr dataset from IGDB.

Usage: node scripts/build-dataset.mjs [options]

Options:
  --out <dir>          Output folder; repeat it to write to several (default: ${DEFAULTS.out[0]})
  --search <n>         Games in the autocomplete list (default: ${DEFAULTS.search})
  --pool <n>           Games that can be the answer (default: ${DEFAULTS.pool})
  --characters <n>     Characters kept for the quiz (default: ${DEFAULTS.characters})
  --help               Show this help

Needs TWITCH_CLIENT_ID and TWITCH_CLIENT_SECRET in .env or the environment.`

// Game types that count as "a game" (not DLC, bundles, mods, episodes or ports).
const WANTED_GAME_TYPES = ['main game', 'remake', 'remaster', 'expanded game', 'standalone expansion']
// IGDB's ids for those types, used if the game_types endpoint can't be read.
const FALLBACK_GAME_TYPE_IDS = [0, 4, 8, 9, 10]

// Names have to be typeable on a normal keyboard.
const LATIN_TEXT = /^[\p{Script=Latin}\p{M}\p{N}\p{P}\p{S}\p{Zs}]+$/u

class FriendlyError extends Error {}

async function main() {
  const options = parseArgs(process.argv.slice(2))
  if (options.help) {
    console.log(HELP)
    return
  }
  await loadEnvFile(path.join(ROOT, '.env'))

  const clientId = process.env.TWITCH_CLIENT_ID?.trim()
  const clientSecret = process.env.TWITCH_CLIENT_SECRET?.trim()
  if (!clientId || !clientSecret) {
    throw new FriendlyError(
      'TWITCH_CLIENT_ID and TWITCH_CLIENT_SECRET are missing.\n' +
        'Copy .env.example to .env and fill in the values from https://dev.twitch.tv/console/apps',
    )
  }
  const tokenUrl = process.env.TWITCH_TOKEN_URL || 'https://id.twitch.tv/oauth2/token'
  const apiUrl = (process.env.IGDB_API_URL || 'https://api.igdb.com/v4').replace(/\/$/, '')
  const outDirs = options.out.map((dir) => path.resolve(ROOT, dir))
  const started = Date.now()

  step('Getting an app access token from Twitch')
  const token = await getAppToken(tokenUrl, clientId, clientSecret)
  const igdb = createIgdbClient({ apiUrl, clientId, token })
  const blocklist = await loadBlocklist(path.join(ROOT, 'scripts', 'blocklist.json'))

  step('Reading game types')
  const gameTypeIds = await resolveGameTypes(igdb)

  step(`Fetching the ${options.search} most rated games`)
  const searchGames = await fetchSearchGames(igdb, gameTypeIds, options.search)
  log(`${searchGames.length} games`)

  step('Fetching screenshots and details for the answer pool')
  const pool = await fetchPool(igdb, searchGames, options, blocklist)
  log(`${pool.length} games with at least ${options.minShots} screenshots`)

  step('Fetching characters with pictures')
  const characters = await fetchCharacters(igdb, searchGames, options, blocklist)
  log(`${characters.length} characters`)

  const version = new Date()
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d+Z$/, 'Z')
  const search = searchGames.map(({ ratings: _ratings, shotCount: _shotCount, ...game }) => game)
  const meta = {
    version,
    generatedAt: new Date().toISOString(),
    counts: { search: search.length, pool: pool.length, characters: characters.length },
    source: 'IGDB',
  }
  for (const outDir of outDirs) {
    step(`Writing files to ${path.relative(process.cwd(), outDir) || '.'}`)
    await mkdir(outDir, { recursive: true })
    await writeJsonAtomic(path.join(outDir, 'search.json'), search)
    await writeJsonAtomic(path.join(outDir, 'pool.json'), pool)
    await writeJsonAtomic(path.join(outDir, 'characters.json'), characters)
    // meta.json goes last: the game reads it first and uses `version` to fetch the other files.
    await writeJsonAtomic(path.join(outDir, 'meta.json'), meta)
  }

  const seconds = ((Date.now() - started) / 1000).toFixed(1)
  console.log(`\nDone in ${seconds}s with ${igdb.requestCount} IGDB requests.`)
  if (pool.length < 50) console.warn('Warning: fewer than 50 games in the pool. Try a larger --search value.')
  if (characters.length < 40) console.warn('Warning: fewer than 40 characters. The quiz will repeat a lot.')
}

// ---------------------------------------------------------------------------------------------
// IGDB access

async function getAppToken(tokenUrl, clientId, clientSecret) {
  const url = new URL(tokenUrl)
  url.searchParams.set('client_id', clientId)
  url.searchParams.set('client_secret', clientSecret)
  url.searchParams.set('grant_type', 'client_credentials')
  let res
  try {
    res = await fetch(url, { method: 'POST', signal: AbortSignal.timeout(20_000) })
  } catch (err) {
    throw new FriendlyError(`Couldn't reach Twitch (${tokenUrl}): ${err.message}`)
  }
  if (res.status === 400 || res.status === 401 || res.status === 403) {
    throw new FriendlyError('Twitch rejected the credentials. Check TWITCH_CLIENT_ID and TWITCH_CLIENT_SECRET in .env.')
  }
  if (!res.ok) throw new FriendlyError(`Twitch token request failed with HTTP ${res.status}.`)
  const body = await res.json()
  if (!body.access_token) throw new FriendlyError('Twitch answered without an access token.')
  return body.access_token
}

/** Sequential IGDB client that stays under the 4 requests/second limit and retries 429/5xx. */
function createIgdbClient({ apiUrl, clientId, token }) {
  const MIN_GAP_MS = 275
  let lastStart = 0
  let requestCount = 0

  async function query(endpoint, body, attempt = 1) {
    const wait = lastStart + MIN_GAP_MS - Date.now()
    if (wait > 0) await sleep(wait)
    lastStart = Date.now()
    requestCount++

    let res
    try {
      res = await fetch(`${apiUrl}/${endpoint}`, {
        method: 'POST',
        headers: {
          'Client-ID': clientId,
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
          'Content-Type': 'text/plain',
        },
        body,
        signal: AbortSignal.timeout(30_000),
      })
    } catch (err) {
      if (attempt < 5) {
        await sleep(1000 * attempt)
        return query(endpoint, body, attempt + 1)
      }
      throw new FriendlyError(`Couldn't reach IGDB (/${endpoint}): ${err.message}`)
    }

    if ((res.status === 429 || res.status >= 500) && attempt < 6) {
      await sleep(500 * 2 ** attempt)
      return query(endpoint, body, attempt + 1)
    }
    if (res.status === 401 || res.status === 403) {
      throw new FriendlyError(`IGDB refused the request (HTTP ${res.status}). Check the Twitch credentials in .env.`)
    }
    if (!res.ok) {
      const text = (await res.text()).slice(0, 400)
      throw new FriendlyError(`IGDB /${endpoint} failed with HTTP ${res.status}: ${text}`)
    }
    return res.json()
  }

  /** Pages through a query with limit/offset until `max` rows or the end of the results. */
  async function queryAll(endpoint, baseQuery, max = Number.POSITIVE_INFINITY) {
    const PAGE = 500
    const rows = []
    for (let offset = 0; rows.length < max; offset += PAGE) {
      const limit = Math.min(PAGE, max - rows.length)
      const page = await query(endpoint, `${baseQuery} limit ${limit}; offset ${offset};`)
      rows.push(...page)
      if (page.length < limit) break
    }
    return rows
  }

  return {
    query,
    queryAll,
    get requestCount() {
      return requestCount
    },
  }
}

async function resolveGameTypes(igdb) {
  try {
    const types = await igdb.query('game_types', 'fields id,type; limit 100;')
    const ids = types.filter((t) => WANTED_GAME_TYPES.includes(String(t.type).trim().toLowerCase())).map((t) => t.id)
    if (ids.length) return ids
    log('game_types returned no known types, using defaults')
  } catch (err) {
    log(`couldn't read game_types (${err.message}), using defaults`)
  }
  return FALLBACK_GAME_TYPE_IDS
}

async function fetchSearchGames(igdb, gameTypeIds, max) {
  const rows = await igdb.queryAll(
    'games',
    'fields name,first_release_date,total_rating_count,alternative_names.name,franchise,franchises,collections,remakes,remasters,screenshots;' +
      ` where total_rating_count > 0 & version_parent = null & game_type = (${gameTypeIds.join(',')});` +
      ' sort total_rating_count desc;',
    max,
  )

  const seen = new Set()
  const games = []
  for (const row of rows) {
    if (seen.has(row.id) || !row.name || !LATIN_TEXT.test(row.name)) continue
    seen.add(row.id)
    games.push({
      id: row.id,
      name: row.name.trim(),
      year: yearOf(row.first_release_date),
      alt: cleanNames(
        (row.alternative_names ?? []).map((a) => a.name),
        row.name,
        8,
      ),
      series: unique([
        ...(row.collections ?? []).map((id) => `c${id}`),
        ...[row.franchise, ...(row.franchises ?? [])].filter(Boolean).map((id) => `f${id}`),
      ]),
      rel: unique([...(row.remakes ?? []), ...(row.remasters ?? [])]),
      rank: games.length + 1,
      ratings: row.total_rating_count ?? 0,
      shotCount: (row.screenshots ?? []).length,
    })
  }

  // A remake counts as the same game in both directions.
  const byId = new Map(games.map((g) => [g.id, g]))
  for (const game of games) {
    for (const other of game.rel) {
      const target = byId.get(other)
      if (target && !target.rel.includes(game.id)) target.rel.push(game.id)
    }
  }
  for (const game of games) game.rel = game.rel.filter((id) => byId.has(id))
  return games
}

async function fetchPool(igdb, searchGames, options, blocklist) {
  const candidates = searchGames.filter((g) => g.shotCount >= options.minShots && !blocklist.games.has(g.id))
  const wanted = candidates.slice(0, Math.ceil(options.pool * 1.15)) // a few spares for games that lose shots below
  const details = new Map()
  for (const ids of chunk(
    wanted.map((g) => g.id),
    500,
  )) {
    const rows = await igdb.query(
      'games',
      'fields name,url,first_release_date,cover.image_id,screenshots.image_id,screenshots.width,' +
        'genres.name,platforms.abbreviation,platforms.name,involved_companies.developer,involved_companies.company.name,' +
        'collections.name,franchise.name,franchises.name;' +
        ` where id = (${ids.join(',')}); limit 500;`,
    )
    for (const row of rows) details.set(row.id, row)
  }

  const pool = []
  for (const game of wanted) {
    const d = details.get(game.id)
    if (!d) continue
    const shots = (d.screenshots ?? [])
      .filter((s) => s.image_id && !blocklist.screenshots.has(s.image_id) && !(s.width && s.width < 640))
      .map((s) => s.image_id)
      .slice(0, options.maxShots)
    if (shots.length < options.minShots) continue

    const series = []
    for (const c of d.collections ?? []) if (c?.name) series.push({ key: `c${c.id}`, name: c.name })
    for (const f of [d.franchise, ...(d.franchises ?? [])]) if (f?.name) series.push({ key: `f${f.id}`, name: f.name })

    pool.push({
      id: game.id,
      name: game.name,
      url: d.url ?? null,
      year: game.year,
      rank: game.rank,
      cover: d.cover?.image_id ?? null,
      shots,
      genres: unique((d.genres ?? []).map((g) => g.name).filter(Boolean)).slice(0, 3),
      platforms: unique((d.platforms ?? []).map((p) => p.abbreviation || p.name).filter(Boolean)).slice(0, 8),
      developers: unique(
        (d.involved_companies ?? []).filter((c) => c.developer && c.company?.name).map((c) => c.company.name),
      ).slice(0, 3),
      series: uniqueBy(series, (s) => s.key),
    })
    if (pool.length >= options.pool) break
  }
  return pool
}

async function fetchCharacters(igdb, searchGames, options, blocklist) {
  const gameById = new Map(searchGames.map((g) => [g.id, g]))
  const raw = new Map()
  for (const ids of chunk(
    searchGames.map((g) => g.id),
    200,
  )) {
    const rows = await igdb.queryAll(
      'characters',
      'fields name,akas,url,games,description,mug_shot.image_id,mug_shot.width,mug_shot.height;' +
        ` where mug_shot != null & games = (${ids.join(',')});`,
    )
    for (const row of rows) raw.set(row.id, row)
  }

  const scored = []
  for (const c of raw.values()) {
    if (blocklist.characters.has(c.id)) continue
    const name = c.name?.trim()
    const picture = c.mug_shot
    if (!name || !LATIN_TEXT.test(name) || !picture?.image_id) continue
    if (picture.width && picture.height && Math.min(picture.width, picture.height) < options.minMugShot) continue
    const games = unique(c.games ?? [])
      .filter((id) => gameById.has(id))
      .sort((a, b) => gameById.get(a).rank - gameById.get(b).rank)
    if (!games.length) continue

    // Recognisability: appearing in many well-known games counts most. Characters with a
    // written description tend to be main characters rather than background NPCs.
    let score = games.reduce((sum, id) => sum + Math.sqrt(gameById.get(id).ratings), 0)
    if (c.description && c.description.length > 40) score *= 1.25

    scored.push({
      id: c.id,
      name,
      akas: cleanNames(c.akas ?? [], name, 8),
      image: picture.image_id,
      games,
      url: c.url ?? null,
      score,
    })
  }

  scored.sort((a, b) => b.score - a.score || a.id - b.id)
  return scored.slice(0, options.characters).map(({ score: _score, ...c }, i) => ({ ...c, rank: i + 1 }))
}

// ---------------------------------------------------------------------------------------------
// Helpers

function parseArgs(argv) {
  const options = { ...DEFAULTS, out: [], help: false }
  const numeric = { '--search': 'search', '--pool': 'pool', '--characters': 'characters' }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--help' || arg === '-h') options.help = true
    else if (arg === '--out') options.out.push(requireValue(argv, ++i, arg))
    else if (arg in numeric) {
      const value = Number(requireValue(argv, ++i, arg))
      if (!Number.isInteger(value) || value < 1) throw new FriendlyError(`${arg} needs a positive whole number.`)
      options[numeric[arg]] = value
    } else throw new FriendlyError(`Unknown option ${arg}. Run with --help to see the options.`)
  }
  if (!options.out.length) options.out = [...DEFAULTS.out]
  options.search = Math.max(options.search, options.pool)
  return options
}

function requireValue(argv, index, flag) {
  const value = argv[index]
  if (value === undefined || value.startsWith('--')) throw new FriendlyError(`${flag} needs a value.`)
  return value
}

/** Minimal .env reader: KEY=value lines, # comments, optional quotes. Real env vars win. */
async function loadEnvFile(file) {
  if (!existsSync(file)) return
  const text = await readFile(file, 'utf8')
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/)
    if (!match) continue
    const [, key, rawValue] = match
    let value = rawValue
    if (/^(['"]).*\1$/.test(value)) value = value.slice(1, -1)
    else value = value.replace(/\s+#.*$/, '')
    if (process.env[key] === undefined) process.env[key] = value
  }
}

async function loadBlocklist(file) {
  const empty = { games: new Set(), screenshots: new Set(), characters: new Set() }
  if (!existsSync(file)) return empty
  try {
    const data = JSON.parse(await readFile(file, 'utf8'))
    return {
      games: new Set((data.games ?? []).map(Number)),
      screenshots: new Set((data.screenshots ?? []).map(String)),
      characters: new Set((data.characters ?? []).map(Number)),
    }
  } catch (err) {
    throw new FriendlyError(`scripts/blocklist.json isn't valid JSON: ${err.message}`)
  }
}

/** Writes to a temp file first, so a live site never serves a half-written file. */
async function writeJsonAtomic(file, data) {
  const temp = `${file}.${process.pid}.tmp`
  await writeFile(temp, JSON.stringify(data))
  await rename(temp, file)
}

function cleanNames(names, mainName, max) {
  const main = mainName.trim().toLowerCase()
  const seen = new Set([main])
  const out = []
  for (const raw of names) {
    const name = String(raw ?? '').trim()
    const key = name.toLowerCase()
    if (!name || seen.has(key) || !LATIN_TEXT.test(name)) continue
    seen.add(key)
    out.push(name)
    if (out.length >= max) break
  }
  return out
}

function yearOf(unixSeconds) {
  return typeof unixSeconds === 'number' ? new Date(unixSeconds * 1000).getUTCFullYear() : null
}

function unique(values) {
  return [...new Set(values)]
}

function uniqueBy(items, keyOf) {
  const seen = new Set()
  return items.filter((item) => {
    const key = keyOf(item)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

function chunk(items, size) {
  const out = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function step(message) {
  console.log(`\n> ${message}`)
}

function log(message) {
  console.log(`  ${message}`)
}

main().catch((err) => {
  console.error(`\nError: ${err instanceof FriendlyError ? err.message : err.stack || err}`)
  process.exit(1)
})
