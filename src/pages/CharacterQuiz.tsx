import { useMemo, useRef, useState, type ReactNode } from 'react'
import { CopyResult, DecadePicker, DifficultyPicker, RoundTabs, StatTiles, type RoundTab } from '../components/Bits'
import { Mark } from '../components/Mark'
import { GameSearch, NameSearch } from '../components/SearchBox'
import { CHARACTERS_PER_ROUND, DIFFICULTIES, DIFFICULTY_ORDER, type Decade, type Difficulty } from '../config'
import type { Dataset } from '../data/dataset'
import type { Character, CharacterName, SearchGame } from '../data/types'
import { formatPoints, judgeCharacterGame, judgeCharacterName, QUIZ_GAME_POINTS, type Verdict } from '../game/judge'
import {
  getDecades,
  getDifficulty,
  getQuizStats,
  getRecent,
  liveStreak,
  loadDailyQuiz,
  pushRecent,
  recordDailyQuiz,
  saveDailyQuiz,
  saveDecades,
  saveDifficulty,
} from '../game/progress'
import { dailyCharacters, randomCharacters } from '../game/rounds'
import { quizShareText } from '../game/share'
import { dayNumber, localDateKey } from '../lib/dates'
import { igdbImage } from '../lib/images'
import { normalize } from '../lib/text'

type Mode = 'daily' | 'practice'

interface QuizRound {
  cast: Character[]
  names: (CharacterName | null)[]
  picks: (SearchGame | null)[]
  checked: boolean
}

type QuizRounds = Partial<Record<Difficulty, QuizRound | null>>

interface CardResult {
  name: boolean
  game: Verdict
}

const MAX_POINTS = CHARACTERS_PER_ROUND * 2

function emptyRound(cast: Character[]): QuizRound {
  return { cast, names: cast.map(() => null), picks: cast.map(() => null), checked: false }
}

function startDaily(data: Dataset, today: string, difficulty: Difficulty): QuizRound {
  const cast = dailyCharacters(data.characters, data.byId, dayNumber(today), difficulty)
  const saved = loadDailyQuiz(today, difficulty)
  if (saved && saved.characterIds.join() === cast.map((c) => c.id).join()) {
    return {
      cast,
      names: cast.map((_, i) => (saved.names[i] ? (data.names.get(normalize(saved.names[i])) ?? null) : null)),
      picks: cast.map((_, i) => {
        const id = saved.gameIds[i]
        return id != null ? (data.byId.get(id) ?? null) : null
      }),
      checked: saved.checked,
    }
  }
  return emptyRound(cast)
}

function startPractice(data: Dataset, difficulty: Difficulty, decades: ReadonlySet<Decade>): QuizRound | null {
  const cast = randomCharacters(data.characters, data.byId, difficulty, decades, new Set(getRecent('quiz')))
  if (cast.length < CHARACTERS_PER_ROUND) return null
  pushRecent(
    'quiz',
    cast.map((c) => c.id),
    120,
  )
  return emptyRound(cast)
}

function judgeRound(round: QuizRound, data: Dataset): CardResult[] {
  return round.cast.map((c, i) => ({
    name: judgeCharacterName(round.names[i], c),
    game: judgeCharacterGame(round.picks[i], c, data.byId),
  }))
}

const pointsOf = (results: CardResult[]) =>
  results.reduce((sum, r) => sum + (r.name ? 1 : 0) + QUIZ_GAME_POINTS[r.game], 0)

function summary(points: number, max: number): string {
  if (points === max) return 'A perfect score.'
  if (points >= max * 0.75) return 'You know your characters.'
  if (points >= max * 0.4) return 'Not bad. Some of these were tricky.'
  return 'A tough cast. The answers are on the cards.'
}

export function CharacterQuiz({ data, mode }: { data: Dataset; mode: Mode }) {
  const today = useMemo(() => localDateKey(), [])
  const dayNo = dayNumber(today)
  const [decades, setDecades] = useState<Set<Decade>>(getDecades)
  const [rounds, setRounds] = useState<QuizRounds>(() =>
    mode === 'daily'
      ? Object.fromEntries(DIFFICULTY_ORDER.map((d) => [d, startDaily(data, today, d)]))
      : { [getDifficulty()]: startPractice(data, getDifficulty(), getDecades()) },
  )
  const [active, setActive] = useState<Difficulty>(() =>
    mode === 'daily' ? (DIFFICULTY_ORDER.find((d) => !rounds[d]?.checked) ?? 'easy') : getDifficulty(),
  )
  const [stats, setStats] = useState(getQuizStats)

  const round = rounds[active] ?? null
  const nextOpen = mode === 'daily' ? DIFFICULTY_ORDER.find((d) => !rounds[d]?.checked) : undefined
  const allDone = mode === 'daily' && !nextOpen

  function updateRound(next: QuizRound) {
    const nextRounds = { ...rounds, [active]: next }
    setRounds(nextRounds)
    if (mode !== 'daily') return
    saveDailyQuiz(today, active, {
      characterIds: next.cast.map((c) => c.id),
      names: next.names.map((n) => n?.name ?? ''),
      gameIds: next.picks.map((p) => p?.id ?? null),
      checked: next.checked,
    })
    if (next.checked && DIFFICULTY_ORDER.every((d) => nextRounds[d]?.checked)) {
      const total = DIFFICULTY_ORDER.reduce((sum, d) => sum + pointsOf(judgeRound(nextRounds[d]!, data)), 0)
      setStats(recordDailyQuiz(today, total))
    }
  }

  function newPracticeRound(level: Difficulty, filter: ReadonlySet<Decade>) {
    setActive(level)
    setRounds({ [level]: startPractice(data, level, filter) })
  }

  let after: ReactNode = null
  if (mode === 'practice') {
    after = (
      <div className="actions">
        <button
          type="button"
          className="button button-primary"
          autoFocus
          onClick={() => newPracticeRound(active, decades)}
        >
          New round
        </button>
      </div>
    )
  } else if (nextOpen) {
    after = (
      <div className="actions">
        <button type="button" className="button button-primary" autoFocus onClick={() => setActive(nextOpen)}>
          Play the {DIFFICULTIES[nextOpen].label.toLowerCase()} round
        </button>
      </div>
    )
  } else if (allDone) {
    const shared = DIFFICULTY_ORDER.map((d) => {
      const results = judgeRound(rounds[d]!, data)
      return { difficulty: d, results, points: pointsOf(results) }
    })
    const total = shared.reduce((sum, r) => sum + r.points, 0)
    const max = DIFFICULTY_ORDER.length * MAX_POINTS
    after = (
      <div className="day-summary">
        <p className="day-total">
          Today: <strong>{formatPoints(total)}</strong> out of {max}. {summary(total, max)}
        </p>
        <CopyResult text={quizShareText(dayNo, shared)} />
        <StatTiles
          items={[
            { label: 'Days played', value: stats.played },
            {
              label: `Average of ${max}`,
              value: stats.played ? formatPoints(Math.round((stats.points / stats.played) * 10) / 10) : '0',
            },
            { label: 'Best day', value: formatPoints(stats.best) },
            { label: 'Streak', value: liveStreak(stats, today) },
          ]}
        />
        <p className="result-next">
          New characters at midnight. <a href="#/characters/practice">Practice</a> until then.
        </p>
      </div>
    )
  }

  const tabs: RoundTab[] = DIFFICULTY_ORDER.map((d) => {
    const r = rounds[d]
    if (!r) return { difficulty: d, status: 'Not played' }
    if (r.checked)
      return { difficulty: d, status: `${formatPoints(pointsOf(judgeRound(r, data)))} of ${MAX_POINTS} points` }
    const filled = r.names.filter(Boolean).length + r.picks.filter(Boolean).length
    return { difficulty: d, status: filled ? `${filled} of ${MAX_POINTS} filled in` : 'Not played' }
  })

  return (
    <div className="quiz">
      <header className="play-header">
        <div>
          <h1 className="play-title" tabIndex={-1}>
            Character quiz
          </h1>
          <p className="play-sub">
            {mode === 'daily'
              ? `Today's quiz, #${dayNo}: four characters for each difficulty`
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
          </div>
        )}
      </header>

      {mode === 'daily' && <RoundTabs tabs={tabs} active={active} onSelect={setActive} />}

      <p className="quiz-intro">
        Pick each character's name and the game they're from. You get a point for each name and each game. A game from
        the right series counts too, because a picture is often from another game in the series.
      </p>

      {round ? (
        <QuizRoundView
          key={`${active}:${round.cast.map((c) => c.id).join()}`}
          data={data}
          round={round}
          onChange={updateRound}
          after={after}
        />
      ) : (
        <p className="empty-note">Too few characters from those decades. Pick more decades.</p>
      )}
    </div>
  )
}

interface QuizRoundProps {
  data: Dataset
  round: QuizRound
  onChange: (next: QuizRound) => void
  /** Shown under the score once the round is checked. */
  after: ReactNode
}

function QuizRoundView({ data, round, onChange, after }: QuizRoundProps) {
  const nameRefs = useRef<(HTMLInputElement | null)[]>([])
  const checkRef = useRef<HTMLButtonElement>(null)
  const scoreRef = useRef<HTMLHeadingElement>(null)
  const results = useMemo(() => judgeRound(round, data), [round, data])
  const points = pointsOf(results)
  const answered = round.names.filter(Boolean).length + round.picks.filter(Boolean).length

  function check() {
    if (round.checked) return
    onChange({ ...round, checked: true })
    requestAnimationFrame(() => scoreRef.current?.focus())
  }

  return (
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
              onName={(value) => onChange({ ...round, names: round.names.map((n, j) => (j === i ? value : n)) })}
              onPick={(game) => onChange({ ...round, picks: round.picks.map((p, j) => (j === i ? game : p)) })}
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
          {after}
        </section>
      )}
    </form>
  )
}

interface CardProps {
  data: Dataset
  character: Character
  index: number
  name: CharacterName | null
  pick: SearchGame | null
  checked: boolean
  result: CardResult
  nameRef: (el: HTMLInputElement | null) => void
  onName: (value: CharacterName | null) => void
  onPick: (game: SearchGame | null) => void
  onGameDone: () => void
}

/** "Super Mario 64, Super Mario Odyssey and 12 more" */
function gamesText(character: Character, data: Dataset): string {
  const names = character.games.map((id) => data.byId.get(id)?.name).filter(Boolean) as string[]
  if (!names.length) return 'an unknown game'
  const shown = names.slice(0, 2)
  const rest = names.length - shown.length
  if (rest > 0) return `${shown.join(', ')} and ${rest} more`
  return shown.join(' and ')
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
          <NameSearch
            label="Name"
            index={data.nameIndex}
            value={name}
            onChange={onName}
            onSubmit={() => gameRef.current?.focus()}
            disabled={checked}
            inputRef={nameRef}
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
            index={data.gameIndex}
            value={pick}
            onChange={onPick}
            onSubmit={onGameDone}
            disabled={checked}
            inputRef={(element) => {
              gameRef.current = element
            }}
          />
          {checked && (
            <p className="answer">
              <Mark kind={QUIZ_GAME_POINTS[result.game] ? 'correct' : 'wrong'} />
              <span>
                {result.game === 'correct' && <strong>Right game</strong>}
                {result.game === 'series' && (
                  <>
                    <strong>Right series.</strong>{' '}
                    <span className="answer-note">They're in {gamesText(character, data)}.</span>
                  </>
                )}
                {result.game === 'wrong' && (
                  <>
                    They're in <strong>{gamesText(character, data)}</strong>
                  </>
                )}
              </span>
            </p>
          )}
        </div>
      </div>
    </article>
  )
}
