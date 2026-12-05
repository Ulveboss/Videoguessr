// Shapes of the files written by scripts/build-dataset.mjs into public/data.

export interface DatasetMeta {
  version: string
  generatedAt: string
  counts: { search: number; pool: number; characters: number }
  source: 'IGDB'
}

/** search.json: every game a player can pick in the autocomplete. */
export interface SearchGame {
  id: number
  name: string
  year: number | null
  /** Alternative names and abbreviations ("BotW", "GTA V"). */
  alt: string[]
  /** Series keys: "c<collection id>" and "f<franchise id>". */
  series: string[]
  /** Remakes and remasters. Guessing one of these counts as the same game. */
  rel: number[]
  /** 1 = the game with the most ratings on IGDB. */
  rank: number
}

/** pool.json: games that can be the answer in "Guess the game". */
export interface PoolGame {
  id: number
  name: string
  url: string | null
  year: number | null
  rank: number
  cover: string | null
  /** IGDB image ids. */
  shots: string[]
  genres: string[]
  platforms: string[]
  developers: string[]
  series: { key: string; name: string }[]
}

/** characters.json: characters for the quiz, most recognisable first. */
export interface Character {
  id: number
  name: string
  akas: string[]
  /** IGDB image id of the mug shot. */
  image: string
  /** Ids of SearchGames the character appears in, most rated first. */
  games: number[]
  url: string | null
  rank: number
}

/** One entry in the character name autocomplete. Characters sharing a name share an entry. */
export interface CharacterName {
  id: number
  name: string
  /** Akas of every character with this name. */
  alt: string[]
  rank: number
}
