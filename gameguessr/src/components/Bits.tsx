import { useState } from 'react'
import { DIFFICULTIES, type Difficulty } from '../config'
import { copyText } from '../game/share'

export function DifficultyPicker({ value, onChange }: { value: Difficulty; onChange: (d: Difficulty) => void }) {
  return (
    <div className="difficulty">
      <span className="difficulty-label" id="difficulty-label">
        Difficulty
      </span>
      <div className="segmented" role="radiogroup" aria-labelledby="difficulty-label">
        {(Object.keys(DIFFICULTIES) as Difficulty[]).map((d) => (
          <label key={d}>
            <input type="radio" name="difficulty" value={d} checked={value === d} onChange={() => onChange(d)} />
            <span>{DIFFICULTIES[d].label}</span>
          </label>
        ))}
      </div>
    </div>
  )
}

export function StatTiles({ items }: { items: { label: string; value: string | number }[] }) {
  return (
    <dl className="stat-tiles">
      {items.map((item) => (
        <div key={item.label} className="stat">
          <dt>{item.label}</dt>
          <dd>{item.value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** How many daily games were won with 1, 2, … guesses. */
export function Distribution({ counts, current }: { counts: number[]; current?: number }) {
  const max = Math.max(1, ...counts)
  return (
    <figure className="distribution">
      <figcaption>Wins by number of guesses</figcaption>
      <ol>
        {counts.map((count, i) => (
          <li key={i} className={i === current ? 'is-current' : undefined} title={`${count} won in ${i + 1}`}>
            <span className="dist-label">{i + 1}</span>
            <span className="dist-track">
              {count > 0 && <span className="dist-bar" style={{ width: `${Math.max(4, (count / max) * 100)}%` }} />}
              <span className="dist-value">{count}</span>
            </span>
          </li>
        ))}
      </ol>
    </figure>
  )
}

export function CopyResult({ text }: { text: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')
  return (
    <div className="copy-result">
      <button
        type="button"
        className="button button-primary"
        onClick={async () => setState((await copyText(text)) ? 'copied' : 'failed')}
      >
        {state === 'copied' ? 'Copied' : 'Copy result'}
      </button>
      <p className="copy-status" role="status">
        {state === 'copied' && 'Copied. Paste it wherever your friends are.'}
        {state === 'failed' && 'Your browser blocked copying. Select the text below and copy it.'}
      </p>
      {state === 'failed' && (
        <textarea
          className="copy-fallback"
          readOnly
          value={text}
          rows={4}
          onFocus={(e) => e.currentTarget.select()}
          aria-label="Result to copy"
        />
      )}
    </div>
  )
}
