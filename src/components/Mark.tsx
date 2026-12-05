import type { Verdict } from '../game/judge'

const PATHS: Record<Verdict | 'skip', string> = {
  correct: 'M3 8.5l3.2 3.2L13 4.8',
  series: 'M2.5 6.2c1.8-1.6 3.6-1.6 5.5 0s3.7 1.6 5.5 0M2.5 10.8c1.8-1.6 3.6-1.6 5.5 0s3.7 1.6 5.5 0',
  wrong: 'M4 4l8 8M12 4l-8 8',
  skip: 'M3 8h10',
}

/** Coloured square with an icon. Always paired with text, so colour is never the only signal. */
export function Mark({ kind }: { kind: Verdict | 'skip' }) {
  return (
    <span className={`mark mark-${kind}`} aria-hidden="true">
      <svg
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={PATHS[kind]} />
      </svg>
    </span>
  )
}
