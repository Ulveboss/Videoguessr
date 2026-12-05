const PREFIX = 'gameguessr:v1:'

// localStorage can be missing or full (private browsing, strict settings). The game still
// works then; it just won't remember progress between visits.

export function loadJSON<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(PREFIX + key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

export function saveJSON(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(PREFIX + key, JSON.stringify(value))
  } catch {
    // Ignore: see note above.
  }
}
