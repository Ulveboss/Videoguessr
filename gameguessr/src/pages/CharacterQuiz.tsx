import { useMemo, useRef, useState } from 'react'
import { CopyResult, DifficultyPicker, StatTiles } from '../components/Bits'
import { GameSearch } from '../components/GameSearch'
import { Mark } from '../components/Mark'
import { CHARACTERS_PER_ROUND, DAILY_DIFFICULTY, type Difficulty } from '../config'
import type { Dataset } from '../data/dataset'
import type { Character, SearchGame } from '../data/types'
import { formatPoints, judgeCharacterGame, POINTS, type Verdict } from '../game/judge'
import {
  getDifficulty,
  getQuizStats,
  getRecent,
  liveStreak,
  loadDailyQuiz,
  pushRecent,
  recordDailyQuiz,
  saveDailyQuiz,
  saveDifficulty,
} from '../game/progress'
import { dailyCharacters, randomCharacters } from '../game/rounds'
import { quizShareText } from '../game/share'
import { dayNumber, localDateKey } from '../lib/dates'
import { igdbImage } from '../lib/images'
import { isCharacterNameMatch } from '../lib/nameMatch'

type Mode = 'daily' | 'practice'

interface QuizRound {
  cast: Character[]
  names: string[]
  picks: (SearchGame | null)[]
  checked: boolean
}

interface CardResult {
  name: boolean
  game: Verdict
}

const MAX_POINTS = CHARACTERS_PER_ROUND * 2

function emptyRound(cast: Character[]): QuizRound {
  return { cast, names: cast.map(() => ''), picks: cast.map(() => null), checked: false }
}

function startDaily(data: Dataset, today: string): QuizRound {
  const cast = dailyCharacters(data.characters, data.byId, dayNumber(today))
  const saved = loadDailyQuiz(today)
  if (saved && saved.characterIds.join() === cast.map((c) => c.id).join()) {
    return {
      cast,
      names: cast.map((_, i) => saved.names[i] ?? ''),
      picks: cast.map((_, i) => {
        const id = saved.gameIds[i]
        return id != null ? (data.byId.get(id) ?? null) : null
      }),
      checked: saved.checked,
    }
  }
  return emptyRound(cast)
}

function startPractice(data: Dataset, difficulty: Difficulty): QuizRound {
  const cast = randomCharacters(data.characters, data.byId, difficulty, new Set(getRecent('quiz')))
  pushRecent(
    'quiz',
    cast.map((c) => c.id),
    120,
  )
  return emptyRound(cast)
}

function summary(points: number): string {
  if (points === MAX_POINTS) return 'A perfect round.'
  if (points >= MAX_POINTS * 0.75) return 'You know your characters.'
  if (points >= MAX_POINTS * 0.4) return 'Not bad. Some of these were tricky.'
  return 'A tough cast. The answers are on the cards.'
}

export function CharacterQuiz({ data, mode }: { data: Dataset; mode: Mode }) {
  const today = useMemo(() => localDateKey(), [])
  const dayNo = dayNumber(today)
  const [difficulty, setDifficulty] = useState<Difficulty>(() =>
    mode === 'daily' ? DAILY_DIFFICULTY : getDifficulty(),
  )
  const [round, setRound] = useState<QuizRound>(() =>
    mode === 'daily' ? startDaily(data, today) : startPractice(data, difficulty),
  )
  const [stats, setStats] = useState(getQuizStats)
  const nameRefs = useRef<(HTMLInputElement | null)[]>([])
  const checkRef = useRef<HTMLButtonElement>(null)
  const scoreRef = useRef<HTMLHeadingElement>(null)

  const results: CardResult[] = useMemo(
    () =>
      round.cast.map((c, i) => ({
        name: isCharacterNameMatch(round.names[i], c.name, c.akas),
        game: judgeCharacterGame(round.picks[i], c, data.byId),
      })),
    [round, data.byId],
  )
  const points = results.reduce((sum, r) => sum + (r.name ? 1 : 0) + POINTS[r.game], 0)
  const answered = round.names.filter((n) => n.trim()).length + round.picks.filter(Boolean).length

  function save(next: QuizRound) {
    setRound(next)
    if (mode === 'daily') {
      saveDailyQuiz(today, {
        characterIds: next.cast.map((c) => c.id),
        names: next.names,
        gameIds: next.picks.map((p) => p?.id ?? null),
        checked: next.checked,
      })
    }
  }

  function setName(i: number, value: string) {
    save({ ...round, names: round.names.map((n, j) => (j === i ? value : n)) })
  }

  function setPick(i: number, game: SearchGame | null) {
    save({ ...round, picks: round.picks.map((p, j) => (j === i ? game : p)) })
  }

  function check() {
    if (round.checked) return
    save({ ...round, checked: true })
    if (mode === 'daily') setStats(recordDailyQuiz(today, points))
    requestAnimationFrame(() => scoreRef.current?.focus())
  }

  function newRound(level = difficulty) {
    setRound(startPractice(data, level))
    requestAnimationFrame(() => nameRefs.current[0]?.focus())
  }

  return (
    <div className="quiz">
      <header className="play-header">
        <div>
          <h1 className="play-title" tabIndex={-1}>
            Character quiz
          </h1>
          <p className="play-sub">
            {mode === 'daily' ? `Today's quiz, #${dayNo}` : 'Practice: as many rounds as you like'}
          </p>
        </div>
        {mode === 'practice' && (
          <div className="play-tools">
            <DifficultyPicker
              value={difficulty}
              onChange={(level) => {
                setDifficulty(level)
                saveDifficulty(level)
                newRound(level)
              }}
            />
          </div>
        )}
      </header>

      <p className="quiz-intro">
        Name each character and pick the game they're from. A first or last name is enough, and small typos are fine.
        You get a point for each name and each game, and half a point for a game from the right series.
      </p>

      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          check()
        }}
      >
        <ul className="roster">
          {round.cast.map((character, i) => (
            <li key={character.id}>
              <CharacterCard
                data={data}
                character={character}
                index={i}
                name={round.names[i]}
                pick={round.picks[i]}
                checked={round.checked}
                result={results[i]}
                nameRef={(el) => {
                  nameRefs.current[i] = el
                }}
                onName={(value) => setName(i, value)}
                onPick={(game) => setPick(i, game)}
                onGameDone={() => (nameRefs.current[i + 1] ?? checkRef.current)?.focus()}
              />
            </li>
          ))}
        </ul>

        {!round.checked ? (
          <div className="quiz-actions">
            <button ref={checkRef} type="submit" className="button button-primary">
              Check answers
            </button>
            <span className="quiz-filled">
              {answered} of {MAX_POINTS} answers filled in
            </span>
          </div>
        ) : (
          <section className="quiz-result" aria-labelledby="quiz-score">
            <h2 id="quiz-score" ref={scoreRef} tabIndex={-1}>
              {formatPoints(points)} out of {MAX_POINTS}
            </h2>
            <p>{summary(points)}</p>
            {mode === 'daily' ? (
              <>
                <CopyResult text={quizShareText(dayNo, results, points)} />
                <StatTiles
                  items={[
                    { label: 'Played', value: stats.played },
                    {
                      label: 'Average',
                      value: stats.played ? formatPoints(Math.round((stats.points / stats.played) * 10) / 10) : '0',
                    },
                    { label: 'Best', value: formatPoints(stats.best) },
                    { label: 'Streak', value: liveStreak(stats, today) },
                  ]}
                />
                <p className="result-next">
                  New characters at midnight. <a href="#/characters/practice">Practice</a> until then.
                </p>
              </>
            ) : (
              <div className="actions">
                <button type="button" className="button button-primary" autoFocus onClick={() => newRound()}>
                  New round
                </button>
              </div>
            )}
          </section>
        )}
      </form>
    </div>
  )
}

interface CardProps {
  data: Dataset
  character: Character
  index: number
  name: string
  pick: SearchGame | null
  checked: boolean
  result: CardResult
  nameRef: (el: HTMLInputElement | null) => void
  onName: (value: string) => void
  onPick: (game: SearchGame | null) => void
  onGameDone: () => void
}

function CharacterCard({
  data,
  character,
  index,
  name,
  pick,
  checked,
  result,
  nameRef,
  onName,
  onPick,
  onGameDone,
}: CardProps) {
  const gameRef = useRef<HTMLInputElement>(null)
  const nameId = `character-${index}-name`
  const mainGame = data.byId.get(character.games[0])
  const otherGames = character.games.length - 1
  const fromText = mainGame ? `${mainGame.name}${mainGame.year ? ` (${mainGame.year})` : ''}` : 'an unknown game'

  return (
    <article className={checked ? 'card is-checked' : 'card'} aria-label={`Character ${index + 1}`}>
      <div className="portrait">
        <img
          src={igdbImage(character.image, 'cover_big')}
          srcSet={`${igdbImage(character.image, 'cover_big', true)} 2x`}
          alt={`Mystery character ${index + 1}`}
        />
      </div>
      <div className="card-fields">
        <div className="field">
          <label htmlFor={nameId} className="field-label">
            Name
          </label>
          <input
            id={nameId}
            ref={nameRef}
            className="text-input"
            type="text"
            value={name}
            placeholder="Type a name"
            disabled={checked}
            autoComplete="off"
            autoCapitalize="words"
            spellCheck={false}
            onChange={(event) => onName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                gameRef.current?.focus()
              }
            }}
          />
          {checked && (
            <p className="answer">
              <Mark kind={result.name ? 'correct' : 'wrong'} />
              <span>
                {result.name ? '' : "It's "}
                <strong>{character.name}</strong>
              </span>
            </p>
          )}
        </div>
        <div className="field">
          <GameSearch
            label="Game"
            index={data.index}
            value={pick}
            onChange={onPick}
            onSubmit={onGameDone}
            disabled={checked}
            inputRef={gameRef}
          />
          {checked && (
            <p className="answer">
              <Mark kind={result.game} />
              <span>
                {result.game === 'correct' && <strong>Right game</strong>}
                {result.game === 'series' && (
                  <>
                    <strong>Right series.</strong> They're from {fromText}
                  </>
                )}
                {result.game === 'wrong' && (
                  <>
                    From <strong>{fromText}</strong>
                  </>
                )}
                {result.game !== 'correct' && otherGames > 0 && (
                  <span className="answer-note">
                    {' '}
                    and {otherGames} other {otherGames === 1 ? 'game' : 'games'}
                  </span>
                )}
              </span>
            </p>
          )}
        </div>
      </div>
    </article>
  )
}
