import { useEffect, useRef, useState, type RefObject } from 'react'

interface Props {
  src: string
  /** Accessible name. Leave out for decorative images. */
  label?: string
  /** Size of one "pixel" block in CSS pixels. */
  pixelSize: number
  fit?: 'cover' | 'contain'
  /** Animate from blocks to the full picture. */
  resolve?: boolean
  onResolved?: () => void
  className?: string
}

const RESOLVE_MS = 900

/**
 * Draws an image as a coarse pixel mosaic on a canvas. Drawing a cross-origin image is fine
 * here: the canvas is only displayed, never read back.
 */
export function PixelImage({ src, label, pixelSize, fit = 'cover', resolve = false, onResolved, className }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const bufferRef = useRef<HTMLCanvasElement | null>(null)
  const blockRef = useRef(pixelSize)
  const resolvedRef = useRef(onResolved)
  const [image, setImage] = useState<HTMLImageElement | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    resolvedRef.current = onResolved
  })

  useEffect(() => {
    let alive = true
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => alive && setImage(img)
    img.onerror = () => alive && setFailed(true)
    img.src = src
    return () => {
      alive = false
    }
  }, [src])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!image || !canvas) return
    const paint = () => drawMosaic(canvas, image, blockRef.current, fit, bufferRef)
    paint()
    const observer = new ResizeObserver(paint)
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [image, fit])

  useEffect(() => {
    if (!resolve) return
    if (failed) {
      resolvedRef.current?.()
      return
    }
    const canvas = canvasRef.current
    if (!image || !canvas) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      resolvedRef.current?.()
      return
    }
    let frame = 0
    let start = 0
    const tick = (now: number) => {
      start ||= now
      const t = Math.min(1, (now - start) / RESOLVE_MS)
      const block = Math.max(1, Math.round(pixelSize ** (1 - t)))
      if (block !== blockRef.current) {
        blockRef.current = block
        drawMosaic(canvas, image, block, fit, bufferRef)
      }
      if (t < 1) frame = requestAnimationFrame(tick)
      else resolvedRef.current?.()
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [resolve, image, failed, pixelSize, fit])

  return (
    <canvas
      ref={canvasRef}
      className={className}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    />
  )
}

function drawMosaic(
  canvas: HTMLCanvasElement,
  image: HTMLImageElement,
  block: number,
  fit: 'cover' | 'contain',
  bufferRef: RefObject<HTMLCanvasElement | null>,
) {
  const dpr = window.devicePixelRatio || 1
  const width = Math.max(1, Math.round(canvas.clientWidth * dpr))
  const height = Math.max(1, Math.round(canvas.clientHeight * dpr))
  if (canvas.width !== width) canvas.width = width
  if (canvas.height !== height) canvas.height = height
  const ctx = canvas.getContext('2d')
  const iw = image.naturalWidth || image.width
  const ih = image.naturalHeight || image.height
  if (!ctx || !iw || !ih) return
  ctx.clearRect(0, 0, width, height)

  let [sx, sy, sw, sh] = [0, 0, iw, ih]
  let [dx, dy, dw, dh] = [0, 0, width, height]
  if (fit === 'cover') {
    const scale = Math.max(width / iw, height / ih)
    sw = width / scale
    sh = height / scale
    sx = (iw - sw) / 2
    sy = (ih - sh) / 2
  } else {
    const scale = Math.min(width / iw, height / ih)
    dw = iw * scale
    dh = ih * scale
    dx = (width - dw) / 2
    dy = (height - dh) / 2
  }

  const px = block * dpr
  if (px <= 1.5) {
    ctx.imageSmoothingEnabled = true
    ctx.drawImage(image, sx, sy, sw, sh, dx, dy, dw, dh)
    return
  }
  const cols = Math.max(1, Math.round(dw / px))
  const rows = Math.max(1, Math.round(dh / px))
  const buffer = bufferRef.current ?? document.createElement('canvas')
  bufferRef.current = buffer
  buffer.width = cols
  buffer.height = rows
  const bctx = buffer.getContext('2d')
  if (!bctx) return
  bctx.imageSmoothingEnabled = true
  bctx.drawImage(image, sx, sy, sw, sh, 0, 0, cols, rows)
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(buffer, 0, 0, cols, rows, dx, dy, dw, dh)
}
