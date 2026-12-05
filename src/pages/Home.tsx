import { useMemo } from 'react'
import { Wordmark } from '../components/Brand'
import { PixelImage } from '../components/PixelImage'
import { CHARACTERS_PER_ROUND, DIFFICULTY_ORDER } from '../config'
import type { Dataset } from '../data/dataset'
import { formatPoints, judgeCharacterGame, judgeCharacterName, QUIZ_GAME_POINTS } from '../game/judge'
import { loadDailyGame, loadDailyQuiz } from '../game/progress'
import { dailyCharacters, dailyGame, dailyShots } from '../game/rounds'
import { dayNumber, localDateKey } from '../lib/dates'
import { igdbImage } from '../lib/images'
import { normalize } from '../lib/text'

/** Where today's three games stand. */
function gameProgress(data: Dataset, today: string) {
  const day = dayNumber(today)
  const rounds = DIFFICULTY_ORDER.map((difficulty) => {
    const game = dailyGame(data.pool, day, difficulty)
    const saved = loadDailyGame(today, difficulty)
    return { game, saved: saved?.answerId === game.id ? saved : null }
  })
  return {
    firstShot: dailyShots(rounds[0].game, today)[0],
    started: rounds.some((r) => r.saved && r.saved.guesses.length > 0),
    finished: rounds.filter((r) => r.saved && r.saved.status !== 'playing').length,
    solved: rounds.filter((r) => r.saved?.status === 'won').length,
  }
}

/** Where today's three quiz rounds stand, and the points so far. */
function quizProgress(data: Dataset, today: string) {
  const day = dayNumber(today)
  const rounds = DIFFICULTY_ORDER.map((difficulty) => {
    const cast = dailyCharacters(data.characters, data.byId, day, difficulty)
    const saved = loadDailyQuiz(today, difficulty)
    return { cast, saved: saved && saved.characterIds.join() === cast.map((c) => c.id).join() ? saved : null }
  })
  let points = 0
  for (const { cast, saved } of rounds) {
    if (!saved?.checked) continue
    cast.forEach((character, i) => {
      const name = saved.names[i] ? (data.names.get(normalize(saved.names[i])) ?? null) : null
      const gameId = saved.gameIds[i]
      const pick = gameId != null ? (data.byId.get(gameId) ?? null) : null
      points +=
        (judgeCharacterName(name, character) ? 1 : 0) + QUIZ_GAME_POINTS[judgeCharacterGame(pick, character, data.byId)]
    })
  }
  return {
    teaser: rounds[0].cast,
    started: rounds.some(
      (r) => r.saved && (r.saved.checked || r.saved.names.some(Boolean) || r.saved.gameIds.some((id) => id != null)),
    ),
    finished: rounds.filter((r) => r.saved?.checked).length,
    points,
  }
}

export function Home({ data }: { data: Dataset }) {
  const today = useMemo(() => localDateKey(), [])
  const dayNo = dayNumber(today)
  const games = useMemo(() => gameProgress(data, today), [data, today])
  const quiz = useMemo(() => quizProgress(data, today), [data, today])
  const rounds = DIFFICULTY_ORDER.length
  const gamesDone = games.finished === rounds
  const quizDone = quiz.finished === rounds

  const gameLine = gamesDone
    ? `You solved ${games.solved} of today's ${rounds} games.`
    : games.started
      ? `${games.finished} of ${rounds} games finished. Keep going.`
      : 'Three games, one easy, one normal, one hard. Six guesses each, with a new screenshot after every miss.'

  const quizMax = rounds * CHARACTERS_PER_ROUND * 2
  const quizLine = quizDone
    ? `You scored ${formatPoints(quiz.points)} out of ${quizMax} today.`
    : quiz.started
      ? `${quiz.finished} of ${rounds} rounds checked. Keep going.`
      : `${rounds * CHARACTERS_PER_ROUND} characters in three rounds, from easy to hard. Name each one and their game.`

  return (
    <div className="home">
      <header className="home-intro">
        <h1 tabIndex={-1}>
          <Wordmark large />
        </h1>
        <p className="lede">Guess the game from a screenshot, then name characters and the games they're from.</p>
      </header>

      <div className="modes">
        <section className="mode mode-game" aria-labelledby="mode-game-title">
          <a className="mode-visual" href="#/game/daily" tabIndex={-1} aria-hidden="true">
            {games.started ? (
              <img src={igdbImage(games.firstShot, 'screenshot_med')} alt="" />
            ) : (
              <PixelImage className="pixel" src={igdbImage(games.firstShot, 'screenshot_med')} pixelSize={18} />
            )}
          </a>
          <div className="mode-text">
            <h2 id="mode-game-title" className="mode-heading">
              Guess the game <span className="mode-day">#{dayNo}</span>
            </h2>
            <p>{gameLine}</p>
            <div className="actions">
              <a className="button button-primary" href="#/game/daily">
                {gamesDone ? "See today's games" : games.started ? "Continue today's games" : "Play today's games"}
              </a>
              <a className="button button-secondary" href="#/game/practice">
                Practice
              </a>
            </div>
          </div>
        </section>

        <section className="mode mode-quiz" aria-labelledby="mode-quiz-title">
          <a className="mode-visual" href="#/characters/daily" tabIndex={-1} aria-hidden="true">
            {quiz.teaser.map((c) => (
              <span key={c.id} className="mode-portrait">
                {quiz.started ? (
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
            <p>{quizLine}</p>
            <div className="actions">
              <a className="button button-primary" href="#/characters/daily">
                {quizDone ? "See today's quiz" : quiz.started ? "Continue today's quiz" : "Play today's quiz"}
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
