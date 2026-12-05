import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  CopyResult,
  DecadePicker,
  DifficultyPicker,
  Distribution,
  RoundTabs,
  StatTiles,
  type RoundTab,
} from '../components/Bits'
import { Mark } from '../components/Mark'
import { PixelImage } from '../components/PixelImage'
import { GameSearch } from '../components/SearchBox'
import { DIFFICULTIES, DIFFICULTY_ORDER, HINTS, MAX_GUESSES, type Decade, type Difficulty } from '../config'
import type { Dataset } from '../data/dataset'
import type { PoolGame, SearchGame } from '../data/types'
import { judgeGameGuess, sharedSeriesName } from '../game/judge'
import {
  getDecades,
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
  saveDecades,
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

/** Rounds by difficulty. Daily has all three; practice only the current one (null: nothing matches). */
type Rounds = Partial<Record<Difficulty, Round | null>>

const isFinished = (round: Round | null | undefined) => round != null && round.status !== 'playing'

function startDaily(data: Dataset, today: string, difficulty: Difficulty): Round {
  const answer = dailyGame(data.pool, dayNumber(today), difficulty)
  const shots = dailyShots(answer, today)
  const saved = loadDailyGame(today, difficulty)
  if (saved && saved.answerId === answer.id) {
    return { answer, shots, guesses: saved.guesses, status: saved.status, fresh: saved.guesses.length === 0 }
  }
  return { answer, shots, guesses: [], status: 'playing', fresh: true }
}

function startPractice(data: Dataset, difficulty: Difficulty, decades: ReadonlySet<Decade>): Round | null {
  const answer = randomGame(data.pool, difficulty, decades, new Set(getRecent('game')))
  if (!answer) return null
  pushRecent('game', [answer.id])
  return { answer, shots: orderShots(answer), guesses: [], status: 'playing', fresh: true }
}

function hintValue(answer: PoolGame, key: (typeof HINTS)[number]['key']): string {
  const value = key === 'year' ? (answer.year ? String(answer.year) : '') : answer[key].join(', ')
  return value || 'Unknown'
}

function tabFor(difficulty: Difficulty, round: Round | null | undefined): RoundTab {
  if (!round || (round.status === 'playing' && round.guesses.length === 0)) return { difficulty, status: 'Not played' }
  if (round.status === 'won') return { difficulty, verdict: 'correct', status: `Solved in ${round.guesses.length}` }
  if (round.status === 'lost') return { difficulty, verdict: 'wrong', status: 'Missed' }
  return { difficulty, status: `${round.guesses.length} of ${MAX_GUESSES} used` }
}

export function GuessGame({ data, mode }: { data: Dataset; mode: Mode }) {
  const today = useMemo(() => localDateKey(), [])
  const dayNo = dayNumber(today)
  const [decades, setDecades] = useState<Set<Decade>>(getDecades)
  const [rounds, setRounds] = useState<Rounds>(() =>
    mode === 'daily'
      ? Object.fromEntries(DIFFICULTY_ORDER.map((d) => [d, startDaily(data, today, d)]))
      : { [getDifficulty()]: startPractice(data, getDifficulty(), getDecades()) },
  )
  const [active, setActive] = useState<Difficulty>(() =>
    mode === 'daily' ? (DIFFICULTY_ORDER.find((d) => !isFinished(rounds[d])) ?? 'easy') : getDifficulty(),
  )
  const [stats, setStats] = useState(getGameStats)
  const [practice, setPractice] = useState(getPracticeRun)

  const round = rounds[active] ?? null
  const allDone = mode === 'daily' && DIFFICULTY_ORDER.every((d) => isFinished(rounds[d]))
  const nextOpen = mode === 'daily' ? DIFFICULTY_ORDER.find((d) => !isFinished(rounds[d])) : undefined

  function updateRound(next: Round) {
    const nextRounds = { ...rounds, [active]: next }
    setRounds(nextRounds)
    if (mode === 'daily') {
      saveDailyGame(today, active, { answerId: next.answer.id, guesses: next.guesses, status: next.status })
      if (next.status !== 'playing') {
        const dayComplete = DIFFICULTY_ORDER.every((d) => isFinished(nextRounds[d]))
        setStats(recordDailyGame(today, active, next.status === 'won', next.guesses.length, dayComplete))
      }
    } else if (next.status !== 'playing') {
      setPractice(recordPracticeGame(next.status === 'won'))
    }
  }

  function newPracticeRound(level: Difficulty, filter: ReadonlySet<Decade>) {
    setActive(level)
    setRounds({ [level]: startPractice(data, level, filter) })
  }

  let resultActions: ReactNode = null
  if (round && mode === 'practice') {
    resultActions = (
      <div className="actions">
        <button
          type="button"
          className="button button-primary"
          autoFocus
          onClick={() => newPracticeRound(active, decades)}
        >
          Next game
        </button>
      </div>
    )
  } else if (round && nextOpen) {
    resultActions = (
      <div className="actions">
        <button type="button" className="button button-primary" autoFocus onClick={() => setActive(nextOpen)}>
          Play the {DIFFICULTIES[nextOpen].label.toLowerCase()} game
        </button>
      </div>
    )
  } else if (round && allDone) {
    const lastWin = round.status === 'won' ? round.guesses.length - 1 : undefined
    resultActions = (
      <>
        <CopyResult
          text={gameShareText(
            dayNo,
            DIFFICULTY_ORDER.map((d) => ({
              difficulty: d,
              guesses: rounds[d]?.guesses ?? [],
              won: rounds[d]?.status === 'won',
            })),
          )}
        />
        <StatTiles
          items={[
            { label: 'Played', value: stats.played },
            { label: 'Win rate', value: stats.played ? `${Math.round((stats.won / stats.played) * 100)}%` : '0%' },
            { label: 'Streak', value: liveStreak(stats, today) },
            { label: 'Best streak', value: stats.bestStreak },
          ]}
        />
        <Distribution counts={stats.distribution} current={lastWin} />
        <p className="result-next">
          New games unlock at midnight. <a href="#/game/practice">Practice</a> until then.
        </p>
      </>
    )
  }

  return (
    <div className="play">
      <header className="play-header">
        <div>
          <h1 className="play-title" tabIndex={-1}>
            Guess the game
          </h1>
          <p className="play-sub">
            {mode === 'daily'
              ? `Today's games, #${dayNo}: one of each difficulty`
              : 'Practice: as many rounds as you like'}
          </p>
        </div>
        {mode === 'practice' && (
          <div className="play-tools">
            <DifficultyPicker
              value={active}
              onChange={(level) => {
                saveDifficulty(level)
                newPracticeRound(level, decades)
              }}
            />
            <DecadePicker
              value={decades}
              onChange={(next) => {
                setDecades(next)
                saveDecades(next)
                newPracticeRound(active, next)
              }}
            />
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

      {mode === 'daily' && (
        <RoundTabs tabs={DIFFICULTY_ORDER.map((d) => tabFor(d, rounds[d]))} active={active} onSelect={setActive} />
      )}

      {round ? (
        <GameRound
          key={`${active}:${round.answer.id}`}
          data={data}
          round={round}
          onChange={updateRound}
          resultActions={resultActions}
        />
      ) : (
        <p className="empty-note">No games from those decades are in the game list. Pick more decades.</p>
      )}
    </div>
  )
}

interface GameRoundProps {
  data: Dataset
  round: Round
  onChange: (next: Round) => void
  /** What the result panel offers once the round is over. */
  resultActions: ReactNode
}

function GameRound({ data, round, onChange, resultActions }: GameRoundProps) {
  const [pick, setPick] = useState<SearchGame | null>(null)
  const [viewing, setViewing] = useState(() => Math.min(round.shots.length, round.guesses.length + 1) - 1)
  const [intro, setIntro] = useState(round.fresh)
  const [message, setMessage] = useState('')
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
    onChange({ ...round, guesses: nextGuesses, status: nextStatus, fresh: false })
    setPick(null)
    setIntro(false)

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

  return (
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
              {resultActions}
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
                index={data.gameIndex}
                value={pick}
                onChange={setPick}
                onSubmit={submitGuess}
                usedIds={guessedIds}
                inputRef={(element) => {
                  inputRef.current = element
                }}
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
              Pick the game from the list and press Guess. You have {MAX_GUESSES} tries. Every wrong guess or skip shows
              another screenshot, and hints unlock as you go. Yellow means you picked the right series but the wrong
              game. Remakes and remasters count as the original.
            </p>
          </details>
        )}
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
