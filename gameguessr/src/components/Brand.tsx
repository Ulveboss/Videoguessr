import { APP_NAME } from '../config'

/** Four controller face buttons. Their colours are the game's feedback colours. */
export function FaceButtons({ size }: { size: number }) {
  return (
    <svg className="face-buttons" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <circle cx="16" cy="7.4" r="4.7" fill="var(--close)" />
      <circle cx="7.4" cy="16" r="4.7" fill="var(--hint)" />
      <circle cx="24.6" cy="16" r="4.7" fill="var(--bad)" />
      <circle cx="16" cy="24.6" r="4.7" fill="var(--good)" />
    </svg>
  )
}

export function Wordmark({ large = false }: { large?: boolean }) {
  return (
    <span className={large ? 'wordmark wordmark-large' : 'wordmark'}>
      <FaceButtons size={large ? 52 : 26} />
      <span>{APP_NAME}</span>
    </span>
  )
}
