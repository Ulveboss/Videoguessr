import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import type { CharacterName, SearchGame } from '../data/types'
import { search, type Searchable, type SearchIndex } from '../lib/search'

export interface SearchBoxProps<T extends Searchable> {
  index: SearchIndex<T>
  value: T | null
  onChange: (item: T | null) => void
  /** Small text on the right of each suggestion and of the picked item, e.g. the year. */
  meta?: (item: T) => string | number | null
  /** What the list is of, for the empty message: "games", "characters". */
  noun: string
  /** Enter pressed while an item is picked and the list is closed. */
  onSubmit?: () => void
  label: string
  hideLabel?: boolean
  placeholder?: string
  disabled?: boolean
  autoFocus?: boolean
  /** Receives the input element, e.g. to focus it. */
  inputRef?: (element: HTMLInputElement | null) => void
  /** Items that can't be picked again (already guessed). */
  usedIds?: ReadonlySet<number>
}

/** Accessible autocomplete for picking one item (a game or a character name) from the dataset. */
export function SearchBox<T extends Searchable>({
  index,
  value,
  onChange,
  meta,
  noun,
  onSubmit,
  label,
  hideLabel = false,
  placeholder,
  disabled = false,
  autoFocus = false,
  inputRef,
  usedIds,
}: SearchBoxProps<T>) {
  const id = useId()
  const listId = `${id}-list`
  const localRef = useRef<HTMLInputElement | null>(null)
  const [text, setText] = useState(value?.name ?? '')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)

  // Follow the parent when it sets or clears the picked game.
  const [shownValue, setShownValue] = useState(value)
  if (value !== shownValue) {
    setShownValue(value)
    setText(value?.name ?? '')
  }

  const hits = useMemo(() => (value ? [] : search(index, text)), [index, text, value])
  const showList = open && !value && !disabled && text.trim().length > 0
  const activeId = showList && hits[active] ? `${id}-option-${active}` : undefined

  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: 'nearest' })
  }, [activeId])

  const setRefs = (element: HTMLInputElement | null) => {
    localRef.current = element
    inputRef?.(element)
  }

  const pick = (item: T) => {
    if (usedIds?.has(item.id)) return
    onChange(item)
    setText(item.name)
    setOpen(false)
  }

  const clear = () => {
    onChange(null)
    setText('')
    localRef.current?.focus()
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault()
        if (!showList) setOpen(true)
        else setActive((i) => Math.min(hits.length - 1, i + 1))
        break
      case 'ArrowUp':
        event.preventDefault()
        setActive((i) => Math.max(0, i - 1))
        break
      case 'Enter':
        // Never let Enter submit a surrounding form with a half-typed name.
        event.preventDefault()
        if (showList && hits[active]) pick(hits[active].item)
        else if (value) onSubmit?.()
        break
      case 'Escape':
        if (showList) {
          event.preventDefault()
          setOpen(false)
        } else if (value) {
          event.preventDefault()
          clear()
        }
        break
    }
  }

  return (
    <div className="combo">
      <label htmlFor={id} className={hideLabel ? 'visually-hidden' : 'field-label'}>
        {label}
      </label>
      <div className={value ? 'combo-field is-picked' : 'combo-field'}>
        <input
          id={id}
          ref={setRefs}
          type="text"
          role="combobox"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          aria-autocomplete="list"
          aria-expanded={showList}
          aria-controls={listId}
          aria-activedescendant={activeId}
          value={text}
          placeholder={placeholder}
          disabled={disabled}
          autoFocus={autoFocus}
          onChange={(event) => {
            setText(event.target.value)
            setOpen(true)
            setActive(0)
            if (value) onChange(null)
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
        />
        {value && meta && <span className="combo-year">{meta(value) ?? ''}</span>}
        {value && !disabled && (
          <button type="button" className="combo-clear" aria-label={`Clear ${value.name}`} onClick={clear}>
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
              <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>
        )}
      </div>
      <ul id={listId} role="listbox" aria-label={`${label}: suggestions`} className="combo-list" hidden={!showList}>
        {showList && hits.length === 0 && (
          <li className="combo-empty" role="option" aria-selected="false" aria-disabled="true">
            No {noun} match “{text.trim()}”. Try another spelling or a shorter name.
          </li>
        )}
        {showList &&
          hits.map((hit, i) => {
            const used = usedIds?.has(hit.item.id) ?? false
            return (
              <li
                key={hit.item.id}
                id={`${id}-option-${i}`}
                role="option"
                aria-selected={i === active}
                aria-disabled={used || undefined}
                className={['combo-option', i === active && 'is-active', used && 'is-used'].filter(Boolean).join(' ')}
                onMouseDown={(event) => event.preventDefault()}
                onMouseMove={() => setActive(i)}
                onClick={() => pick(hit.item)}
              >
                <span className="combo-name">
                  <Highlight text={hit.item.name} query={text} />
                </span>
                <span className="combo-meta">{used ? 'Already guessed' : (meta?.(hit.item) ?? '')}</span>
                {hit.matchedAlt && <span className="combo-alt">Also called {hit.matchedAlt}</span>}
              </li>
            )
          })}
      </ul>
    </div>
  )
}

function Highlight({ text, query }: { text: string; query: string }) {
  const q = query.trim()
  const at = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1
  if (at < 0) return <>{text}</>
  return (
    <>
      {text.slice(0, at)}
      <mark>{text.slice(at, at + q.length)}</mark>
      {text.slice(at + q.length)}
    </>
  )
}

type WrapperProps<T extends Searchable> = Omit<SearchBoxProps<T>, 'meta' | 'noun'>

/** Pick a game; shows the release year next to each name. */
export function GameSearch({ placeholder = 'Type a game', ...props }: WrapperProps<SearchGame>) {
  return <SearchBox {...props} placeholder={placeholder} noun="games" meta={(game) => game.year} />
}

/** Pick a character name. Shows no game info, so it can't give away the other answer. */
export function NameSearch({ placeholder = 'Type a name', ...props }: WrapperProps<CharacterName>) {
  return <SearchBox {...props} placeholder={placeholder} noun="characters" />
}
