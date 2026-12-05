import { useMemo } from 'react'
import { Wordmark } from '../components/Brand'
import { PixelImage } from '../components/PixelImage'
import type { Dataset } from '../data/dataset'
import { formatPoints, judgeCharacterGame, POINTS } from '../game/judge'
import { loadDailyGame, loadDailyQuiz } from '../game/progress'
import { dailyCharacters, dailyGame, dailyShots } from '../game/rounds'
import { dayNumber, localDateKey } from '../lib/dates'
import { igdbImage } from '../lib/images'
import { isCharacterNameMatch } from '../lib/nameMatch'

export function Home({ data }: { data: Dataset }) {
  const today = useMemo(() => localDateKey(), [])
  const dayNo = dayNumber(today)

  const game = useMemo(() => dailyGame(data.pool, dayNo), [data, dayNo])
  const firstShot = useMemo(() => dailyShots(game, today)[0], [game, today])
  const savedGame = loadDailyGame(today)
  const gameState = savedGame?.answerId === game.id ? savedGame : null
  const gameDone = gameState != null && gameState.status !== 'playing'

  const cast = useMemo(() => dailyCharacters(data.characters, data.byId, dayNo), [data, dayNo])
  const savedQuiz = loadDailyQuiz(today)
  const quizState = savedQuiz && savedQuiz.characterIds.join() === cast.map((c) => c.id).join() ? savedQuiz : null
  const quizDone = quizState?.checked ?? false
  const quizPoints = quizDone
    ? cast.reduce((sum, c, i) => {
        const pick = quizState?.gameIds[i] != null ? (data.byId.get(quizState.gameIds[i]!) ?? null) : null
        return (
          sum +
          (isCharacterNameMatch(quizState?.names[i] ?? '', c.name, c.akas) ? 1 : 0) +
          POINTS[judgeCharacterGame(pick, c, data.byId)]
        )
      }, 0)
    : 0

  const gameLine = gameDone
    ? gameState.status === 'won'
      ? `You got today's game in ${gameState.guesses.length}.`
      : "Today's game got away. See what it was."
    : 'Six guesses. Every miss shows another screenshot.'

  return (
    <div className="home">
      <header className="home-intro">
        <h1 tabIndex={-1}>
          <Wordmark large />
        </h1>
        <p className="lede">Guess the game from a screenshot, then name four characters and the games they're from.</p>
      </header>

      <div className="modes">
        <section className="mode mode-game" aria-labelledby="mode-game-title">
          <a className="mode-visual" href="#/game/daily" tabIndex={-1} aria-hidden="true">
            {gameDone ? (
              <img src={igdbImage(firstShot, 'screenshot_med')} alt="" />
            ) : (
              <PixelImage className="pixel" src={igdbImage(firstShot, 'screenshot_med')} pixelSize={18} />
            )}
          </a>
          <div className="mode-text">
            <h2 id="mode-game-title" className="mode-heading">
              Guess the game <span className="mode-day">#{dayNo}</span>
            </h2>
            <p>{gameLine}</p>
            <div className="actions">
              <a className="button button-primary" href="#/game/daily">
                {gameDone ? "See today's game" : gameState ? "Continue today's game" : "Play today's game"}
              </a>
              <a className="button button-secondary" href="#/game/practice">
                Practice
              </a>
            </div>
          </div>
        </section>

        <section className="mode mode-quiz" aria-labelledby="mode-quiz-title">
          <a className="mode-visual" href="#/characters/daily" tabIndex={-1} aria-hidden="true">
            {cast.map((c) => (
              <span key={c.id} className="mode-portrait">
                {quizDone ? (
                  <img src={igdbImage(c.image, 'cover_small', true)} alt="" />
                ) : (
                  <PixelImage className="pixel" src={igdbImage(c.image, 'cover_small')} pixelSize={9} />
                )}
              </span>
            ))}
          </a>
          <div className="mode-text">
            <h2 id="mode-quiz-title" className="mode-heading">
              Character quiz <span className="mode-day">#{dayNo}</span>
            </h2>
            <p>
              {quizDone
                ? `You scored ${formatPoints(quizPoints)} out of 8 today.`
                : 'Four characters. Name each one and the game they come from.'}
            </p>
            <div className="actions">
              <a className="button button-primary" href="#/characters/daily">
                {quizDone ? "See today's quiz" : quizState ? "Continue today's quiz" : "Play today's quiz"}
              </a>
              <a className="button button-secondary" href="#/characters/practice">
                Practice
              </a>
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}
