import { useEffect, useMemo, useRef, useState } from 'react'
import { CopyResult, DifficultyPicker, Distribution, StatTiles } from '../components/Bits'
import { GameSearch } from '../components/GameSearch'
import { Mark } from '../components/Mark'
import { PixelImage } from '../components/PixelImage'
import { DAILY_DIFFICULTY, HINTS, MAX_GUESSES, type Difficulty } from '../config'
import type { Dataset } from '../data/dataset'
import type { PoolGame, SearchGame } from '../data/types'
import { judgeGameGuess, sharedSeriesName } from '../game/judge'
import {
  getDifficulty,
  getGameStats,
  getPracticeRun,
  getRecent,
  liveStreak,
  loadDailyGame,
  pushRecent,
  recordDailyGame,
  recordPracticeGame,
  saveDailyGame,
  saveDifficulty,
  type GuessRecord,
  type RoundStatus,
} from '../game/progress'
import { dailyGame, dailyShots, orderShots, randomGame } from '../game/rounds'
import { gameShareText } from '../game/share'
import { dayNumber, localDateKey } from '../lib/dates'
import { igdbImage, screenshotSrcSet } from '../lib/images'

type Mode = 'daily' | 'practice'

interface Round {
  answer: PoolGame
  shots: string[]
  guesses: GuessRecord[]
  status: RoundStatus
  /** A brand new round plays the pixel-to-picture intro. */
  fresh: boolean
}

function startDaily(data: Dataset, today: string): Round {
  const answer = dailyGame(data.pool, dayNumber(today))
  const shots = dailyShots(answer, today)
  const saved = loadDailyGame(today)
  if (saved && saved.answerId === answer.id) {
    return { answer, shots, guesses: saved.guesses, status: saved.status, fresh: saved.guesses.length === 0 }
  }
  return { answer, shots, guesses: [], status: 'playing', fresh: true }
}

function startPractice(data: Dataset, difficulty: Difficulty): Round {
  const answer = randomGame(data.pool, difficulty, new Set(getRecent('game')))
  pushRecent('game', [answer.id])
  return { answer, shots: orderShots(answer), guesses: [], status: 'playing', fresh: true }
}

function hintValue(answer: PoolGame, key: (typeof HINTS)[number]['key']): string {
  const value = key === 'year' ? (answer.year ? String(answer.year) : '') : answer[key].join(', ')
  return value || 'Unknown'
}

export function GuessGame({ data, mode }: { data: Dataset; mode: Mode }) {
  const today = useMemo(() => localDateKey(), [])
  const dayNo = dayNumber(today)
  const [difficulty, setDifficulty] = useState<Difficulty>(() =>
    mode === 'daily' ? DAILY_DIFFICULTY : getDifficulty(),
  )
  const [round, setRound] = useState<Round>(() =>
    mode === 'daily' ? startDaily(data, today) : startPractice(data, difficulty),
  )
  const [pick, setPick] = useState<SearchGame | null>(null)
  const [viewing, setViewing] = useState(() => Math.min(round.shots.length, round.guesses.length + 1) - 1)
  const [intro, setIntro] = useState(round.fresh)
  const [message, setMessage] = useState('')
  const [stats, setStats] = useState(getGameStats)
  const [practice, setPractice] = useState(getPracticeRun)
  const inputRef = useRef<HTMLInputElement>(null)

  const { answer, shots, guesses, status } = round
  const finished = status !== 'playing'
  const used = guesses.length
  const unlocked = finished ? shots.length : Math.min(shots.length, used + 1)
  const guessedIds = useMemo(() => new Set(guesses.flatMap((g) => (g.kind === 'guess' ? [g.gameId] : []))), [guesses])

  // Fetch the next screenshot early so it appears instantly after a miss.
  useEffect(() => {
    const next = shots[unlocked]
    if (next) new Image().src = igdbImage(next, '720p')
  }, [shots, unlocked])

  function commit(entry: GuessRecord) {
    const nextGuesses = [...guesses, entry]
    const won = entry.kind === 'guess' && entry.verdict === 'correct'
    const nextStatus: RoundStatus = won ? 'won' : nextGuesses.length >= MAX_GUESSES ? 'lost' : 'playing'
    setRound({ ...round, guesses: nextGuesses, status: nextStatus, fresh: false })
    setPick(null)
    setIntro(false)

    if (mode === 'daily') {
      saveDailyGame(today, { answerId: answer.id, guesses: nextGuesses, status: nextStatus })
      if (nextStatus !== 'playing') setStats(recordDailyGame(today, nextStatus === 'won', nextGuesses.length))
    } else if (nextStatus !== 'playing') {
      setPractice(recordPracticeGame(nextStatus === 'won'))
    }

    if (nextStatus === 'playing') {
      setViewing(Math.min(shots.length, nextGuesses.length + 1) - 1)
      const left = MAX_GUESSES - nextGuesses.length
      const name = entry.kind === 'guess' ? data.byId.get(entry.gameId)?.name : null
      const lead =
        entry.kind === 'skip'
          ? 'Skipped.'
          : entry.verdict === 'series'
            ? `${name} is in the right series, but it's not this game.`
            : `Not ${name}.`
      setMessage(`${lead} ${left} ${left === 1 ? 'guess' : 'guesses'} left.`)
      requestAnimationFrame(() => inputRef.current?.focus())
    } else {
      setMessage(nextStatus === 'won' ? `Correct. It's ${answer.name}.` : `Out of guesses. It was ${answer.name}.`)
    }
  }

  function submitGuess() {
    if (!pick || finished) return
    if (guessedIds.has(pick.id)) {
      setMessage(`You already guessed ${pick.name}.`)
      return
    }
    commit({ kind: 'guess', gameId: pick.id, verdict: judgeGameGuess(pick, answer.id, data.byId) })
  }

  function nextPracticeRound(level = difficulty) {
    const next = startPractice(data, level)
    setRound(next)
    setPick(null)
    setViewing(0)
    setIntro(true)
    setMessage('')
    requestAnimationFrame(() => inputRef.current?.focus())
  }

  function changeDifficulty(level: Difficulty) {
    setDifficulty(level)
    saveDifficulty(level)
    nextPracticeRound(level)
  }

  return (
    <div className="play">
      <header className="play-header">
        <div>
          <h1 className="play-title" tabIndex={-1}>
            Guess the game
          </h1>
          <p className="play-sub">
            {mode === 'daily' ? `Today's game, #${dayNo}` : 'Practice: as many rounds as you like'}
          </p>
        </div>
        {mode === 'practice' && (
          <div className="play-tools">
            <DifficultyPicker value={difficulty} onChange={changeDifficulty} />
            <p className="run">
              <span>
                Run <strong>{practice.run}</strong>
              </span>
              <span>
                Best <strong>{practice.best}</strong>
              </span>
            </p>
          </div>
        )}
      </header>

      <div className="play-grid">
        <div className="play-col">
          <div className="play-stage">
            <figure className="viewer">
              <div className="viewer-frame">
                <ShotImage key={shots[viewing]} shot={shots[viewing]} index={viewing} />
                {intro && (
                  <PixelImage
                    className="viewer-overlay"
                    src={igdbImage(shots[0], 'screenshot_med')}
                    pixelSize={28}
                    fit="contain"
                    resolve
                    onResolved={() => setIntro(false)}
                  />
                )}
              </div>
              <figcaption className="visually-hidden">
                Screenshot {viewing + 1} of {unlocked} unlocked
              </figcaption>
            </figure>

            <div className="strip" role="group" aria-label="Screenshots">
              {shots.map((shot, i) =>
                i < unlocked ? (
                  <button
                    key={shot}
                    type="button"
                    className={i === viewing ? 'strip-shot is-current' : 'strip-shot'}
                    aria-pressed={i === viewing}
                    aria-label={`Show screenshot ${i + 1}`}
                    onClick={() => setViewing(i)}
                  >
                    <img src={igdbImage(shot, 'cover_small', true)} alt="" loading="lazy" />
                    <span className="strip-num">{i + 1}</span>
                  </button>
                ) : (
                  <span key={shot} className="strip-shot is-locked" title="Unlocks after a wrong guess or skip">
                    <span className="strip-num">{i + 1}</span>
                  </span>
                ),
              )}
            </div>
          </div>

          <section className="hints" aria-labelledby="hints-title">
            <h2 id="hints-title" className="panel-heading">
              Hints
            </h2>
            <dl>
              {HINTS.map((hint) => {
                const open = finished || used >= hint.after
                return (
                  <div key={hint.key} className={open ? 'hint' : 'hint is-locked'}>
                    <dt>{hint.label}</dt>
                    <dd>{open ? hintValue(answer, hint.key) : `After ${hint.after} guesses`}</dd>
                  </div>
                )
              })}
            </dl>
          </section>
        </div>

        <div className="play-col">
          <div className="play-form">
            {finished ? (
              <section className={status === 'won' ? 'result' : 'result result-lost'} aria-labelledby="result-title">
                <p className="result-verdict">
                  {status === 'won' ? `Solved in ${used} ${used === 1 ? 'guess' : 'guesses'}` : 'Out of guesses'}
                </p>
                <div className="result-game">
                  {answer.cover && (
                    <img
                      className="result-cover"
                      src={igdbImage(answer.cover, 'cover_big')}
                      srcSet={`${igdbImage(answer.cover, 'cover_big', true)} 2x`}
                      alt={`Cover of ${answer.name}`}
                    />
                  )}
                  <div>
                    <h2 id="result-title">{answer.name}</h2>
                    <p className="result-facts">{[answer.year, answer.developers[0]].filter(Boolean).join(', ')}</p>
                    {answer.url && (
                      <a href={answer.url} target="_blank" rel="noopener noreferrer">
                        View on IGDB
                      </a>
                    )}
                  </div>
                </div>
                {mode === 'daily' ? (
                  <>
                    <CopyResult text={gameShareText(dayNo, guesses, status === 'won')} />
                    <StatTiles
                      items={[
                        { label: 'Played', value: stats.played },
                        {
                          label: 'Win rate',
                          value: stats.played ? `${Math.round((stats.won / stats.played) * 100)}%` : '0%',
                        },
                        { label: 'Streak', value: liveStreak(stats, today) },
                        { label: 'Best streak', value: stats.bestStreak },
                      ]}
                    />
                    <Distribution counts={stats.distribution} current={status === 'won' ? used - 1 : undefined} />
                    <p className="result-next">
                      A new game unlocks at midnight. <a href="#/game/practice">Practice</a> until then.
                    </p>
                  </>
                ) : (
                  <div className="actions">
                    <button
                      type="button"
                      className="button button-primary"
                      autoFocus
                      onClick={() => nextPracticeRound()}
                    >
                      Next game
                    </button>
                  </div>
                )}
              </section>
            ) : (
              <form
                className="guess-form"
                onSubmit={(event) => {
                  event.preventDefault()
                  submitGuess()
                }}
              >
                <GameSearch
                  label="Your guess"
                  index={data.index}
                  value={pick}
                  onChange={setPick}
                  onSubmit={submitGuess}
                  usedIds={guessedIds}
                  inputRef={inputRef}
                  autoFocus
                />
                <div className="guess-actions">
                  <button type="submit" className="button button-primary" disabled={!pick}>
                    Guess
                  </button>
                  <button type="button" className="button button-secondary" onClick={() => commit({ kind: 'skip' })}>
                    Skip
                  </button>
                  <span className="guesses-left">
                    {MAX_GUESSES - used} of {MAX_GUESSES} guesses left
                  </span>
                </div>
              </form>
            )}

            <p className={finished ? 'live visually-hidden' : 'live'} role="status" aria-live="polite">
              {message}
            </p>
          </div>

          {guesses.length > 0 && (
            <ol className="guess-list" aria-label="Your guesses">
              {guesses.map((g, i) => {
                if (g.kind === 'skip') {
                  return (
                    <li key={i} className="guess">
                      <Mark kind="skip" />
                      <span className="guess-name">Skipped</span>
                    </li>
                  )
                }
                const game = data.byId.get(g.gameId)
                const series = g.verdict === 'series' && game ? sharedSeriesName(game, answer) : null
                return (
                  <li key={i} className="guess">
                    <Mark kind={g.verdict} />
                    <span className="guess-name">
                      {game?.name ?? 'Unknown game'} {game?.year && <span className="guess-year">{game.year}</span>}
                    </span>
                    <span className="guess-note">
                      {g.verdict === 'correct' && 'Correct'}
                      {g.verdict === 'series' && (series ? `Right series: ${series}` : 'Right series')}
                      {g.verdict === 'wrong' && 'Wrong game'}
                    </span>
                  </li>
                )
              })}
            </ol>
          )}

          {!finished && (
            <details className="how">
              <summary>How to play</summary>
              <p>
                Pick the game from the list and press Guess. You have {MAX_GUESSES} tries. Every wrong guess or skip
                shows another screenshot, and hints unlock as you go. Yellow means you picked the right series but the
                wrong game. Remakes and remasters count as the original.
              </p>
            </details>
          )}
        </div>
      </div>
    </div>
  )
}

function ShotImage({ shot, index }: { shot: string; index: number }) {
  const [failed, setFailed] = useState(false)
  if (failed) {
    return (
      <div className="viewer-missing">
        <p>This screenshot didn't load.</p>
        <p>Check your connection, or skip to see another one.</p>
      </div>
    )
  }
  return (
    <img
      className="viewer-img"
      src={igdbImage(shot, '720p')}
      srcSet={screenshotSrcSet(shot)}
      sizes="(min-width: 1180px) 780px, (min-width: 920px) 62vw, 100vw"
      alt={`Screenshot ${index + 1} from the mystery game`}
      onError={() => setFailed(true)}
    />
  )
}
