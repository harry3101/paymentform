import { useEffect, useRef, useState } from 'react'
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion'

type Props = {
  text: string
  className?: string
  /** ms per character settle */
  speed?: number
  /** trigger when scrolled into view */
  scrambleOnView?: boolean
  as?: 'h1' | 'h2' | 'h3' | 'p' | 'span'
  showCursor?: boolean
}

const GLYPHS = '01アイウエオABCDEFGHJKLMNPQRSTUVWXYZ#$%<>/\\'

/**
 * Decrypt / scramble-to-reveal text animation.
 */
export default function ScrambleText({
  text,
  className = '',
  speed = 28,
  scrambleOnView = true,
  as: Tag = 'span',
  showCursor = false,
}: Props) {
  const [display, setDisplay] = useState(text)
  const [done, setDone] = useState(false)
  const ref = useRef<HTMLElement | null>(null)
  const started = useRef(false)
  const reduced = usePrefersReducedMotion()

  useEffect(() => {
    if (reduced) {
      setDisplay(text)
      setDone(true)
      return
    }

    const run = () => {
      if (started.current) return
      started.current = true
      let frame = 0
      const total = text.length
      const id = window.setInterval(() => {
        frame += 1
        const revealed = Math.min(total, Math.floor(frame / 1.15))
        const next = text
          .split('')
          .map((ch, i) => {
            if (ch === ' ') return ' '
            if (i < revealed) return text[i]
            return GLYPHS[Math.floor(Math.random() * GLYPHS.length)]
          })
          .join('')
        setDisplay(next)
        if (revealed >= total) {
          clearInterval(id)
          setDisplay(text)
          setDone(true)
        }
      }, speed)
      return () => clearInterval(id)
    }

    if (!scrambleOnView) {
      const cleanup = run()
      return cleanup
    }

    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          run()
          io.disconnect()
        }
      },
      { threshold: 0.35 },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [text, speed, scrambleOnView, reduced])

  return (
    <Tag ref={ref as never} className={className}>
      {display}
      {showCursor ? (
        <span
          className={`ml-1 inline-block w-[0.55ch] translate-y-[0.05em] bg-cyan ${
            done ? 'animate-pulse' : ''
          }`}
          style={{ height: '0.9em' }}
        />
      ) : null}
    </Tag>
  )
}
