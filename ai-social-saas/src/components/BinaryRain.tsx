import { useEffect, useRef } from 'react'
import { usePageVisibility } from '@/hooks/usePageVisibility'
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion'

type Props = {
  /** Characters drawn per column tick */
  density?: number
  /** Base fall speed multiplier */
  speed?: number
  /** Head / trail neon colors */
  colors?: { head: string; trail: string }
  /** Overall canvas opacity */
  opacity?: number
  className?: string
}

/**
 * Matrix-style binary rain on a fixed full-screen canvas.
 * Uses rAF; pauses when tab hidden or prefers-reduced-motion.
 */
export default function BinaryRain({
  density = 0.85,
  speed = 1,
  colors = { head: '#39ff14', trail: '#00f0ff' },
  opacity = 0.2,
  className = '',
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const visible = usePageVisibility()
  const reduced = usePrefersReducedMotion()

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d', { alpha: true })
    if (!ctx) return

    let raf = 0
    let w = 0
    let h = 0
    let cols = 0
    let drops: number[] = []
    let speeds: number[] = []
    const glyph = '01'
    const fontSize = 14

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      w = window.innerWidth
      h = window.innerHeight
      canvas.width = Math.floor(w * dpr)
      canvas.height = Math.floor(h * dpr)
      canvas.style.width = `${w}px`
      canvas.style.height = `${h}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

      cols = Math.max(8, Math.floor((w / fontSize) * density))
      drops = Array.from({ length: cols }, () => Math.random() * -40)
      speeds = Array.from(
        { length: cols },
        () => (0.35 + Math.random() * 0.9) * speed,
      )
    }

    resize()
    window.addEventListener('resize', resize)

    // Static faint frame for reduced motion
    if (reduced) {
      ctx.fillStyle = 'rgba(5, 10, 15, 1)'
      ctx.fillRect(0, 0, w, h)
      ctx.font = `${fontSize}px "JetBrains Mono", monospace`
      ctx.fillStyle = colors.trail
      ctx.globalAlpha = opacity * 0.5
      for (let i = 0; i < cols; i += 3) {
        const x = i * fontSize
        for (let y = 0; y < h; y += fontSize * 2) {
          ctx.fillText(glyph[Math.floor(Math.random() * 2)], x, y)
        }
      }
      return () => window.removeEventListener('resize', resize)
    }

    const draw = () => {
      // Trail fade — near-black wipe keeps the matrix ghost trail
      ctx.fillStyle = 'rgba(5, 10, 15, 0.12)'
      ctx.fillRect(0, 0, w, h)

      ctx.font = `${fontSize}px "JetBrains Mono", monospace`
      ctx.textBaseline = 'top'

      for (let i = 0; i < cols; i++) {
        const x = i * fontSize
        const y = drops[i] * fontSize
        const ch = glyph[Math.floor(Math.random() * glyph.length)]

        // Bright head
        ctx.fillStyle = colors.head
        ctx.globalAlpha = opacity + 0.15
        ctx.fillText(ch, x, y)

        // Fading trail glyph behind head
        ctx.fillStyle = colors.trail
        ctx.globalAlpha = opacity * 0.55
        ctx.fillText(
          glyph[Math.floor(Math.random() * glyph.length)],
          x,
          y - fontSize,
        )

        if (y > h && Math.random() > 0.975) {
          drops[i] = Math.random() * -20
        } else {
          drops[i] += speeds[i]
        }
      }

      ctx.globalAlpha = 1
      raf = requestAnimationFrame(draw)
    }

    if (visible) raf = requestAnimationFrame(draw)

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
    }
  }, [visible, reduced, density, speed, colors.head, colors.trail, opacity])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className={`pointer-events-none fixed inset-0 z-0 ${className}`}
      style={{ opacity }}
    />
  )
}
