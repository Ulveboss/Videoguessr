import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Wordmark } from './components/Brand'
import { APP_NAME } from './config'
import { useDataset } from './data/dataset'
import { formatLongDate } from './lib/dates'
import { CharacterQuiz } from './pages/CharacterQuiz'
import { GuessGame } from './pages/GuessGame'
import { Home } from './pages/Home'
import { LoadError, SetupNeeded } from './pages/SetupNeeded'

const TITLES: Record<string, string> = {
  '/game/daily': `Today's game – ${APP_NAME}`,
  '/game/practice': `Practice – ${APP_NAME}`,
  '/characters/daily': `Today's character quiz – ${APP_NAME}`,
  '/characters/practice': `Character practice – ${APP_NAME}`,
}

function useHashRoute(): string {
  const read = () => window.location.hash.replace(/^#/, '') || '/'
  const [route, setRoute] = useState(read)
  useEffect(() => {
    const onChange = () => setRoute(read())
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return route
}

export default function App() {
  const state = useDataset()
  const route = useHashRoute()
  const known = route in TITLES ? route : '/'
  const firstRender = useRef(true)

  useEffect(() => {
    document.title = TITLES[known] ?? `${APP_NAME}: guess the game`
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    // Land keyboard and screen reader users on the new page: in the guess box if the page
    // focused one itself, otherwise on the page heading.
    window.scrollTo(0, 0)
    const main = document.querySelector('main')
    if (!main?.contains(document.activeElement)) {
      main?.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true })
    }
  }, [known])

  let page: ReactNode
  if (state.status === 'loading') page = <p className="loading">Loading games…</p>
  else if (state.status === 'missing') page = <SetupNeeded />
  else if (state.status === 'error') page = <LoadError message={state.message} />
  else {
    const { data } = state
    if (known === '/game/daily') page = <GuessGame key={known} data={data} mode="daily" />
    else if (known === '/game/practice') page = <GuessGame key={known} data={data} mode="practice" />
    else if (known === '/characters/daily') page = <CharacterQuiz key={known} data={data} mode="daily" />
    else if (known === '/characters/practice') page = <CharacterQuiz key={known} data={data} mode="practice" />
    else page = <Home data={data} />
  }

  const meta = state.status === 'ready' ? state.data.meta : null
  return (
    <div className="app">
      {known !== '/' && (
        <header className="site-header">
          <a className="home-link" href="#/" aria-label={`${APP_NAME} home`}>
            <Wordmark />
          </a>
        </header>
      )}
      <main className="page">{page}</main>
      <footer className="site-footer">
        <p>
          Game data and images from{' '}
          <a href="https://www.igdb.com" target="_blank" rel="noopener noreferrer">
            IGDB.com
          </a>
          . {APP_NAME} isn't affiliated with IGDB, Twitch or the publishers of these games.
        </p>
        {meta && <p>Game list updated {formatLongDate(meta.generatedAt)}.</p>}
      </footer>
    </div>
  )
}
