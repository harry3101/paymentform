import { useEffect, useState } from 'react'
import { LEVEL_COLOR, nextFakeLog, stamp, type LogLevel } from '@/lib/fakeLogs'
import { usePageVisibility } from '@/hooks/usePageVisibility'
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion'

type Line = {
  id: number
  ts: string
  level: LogLevel
  message: string
  typed: string
}

type Props = {
  /** left | right edge stream */
  side?: 'left' | 'right'
  /** Max visible lines */
  maxLines?: number
  /** ms between new log starts */
  intervalMs?: number
  /** typewriter chars / tick */
  typeSpeedMs?: number
  className?: string
}

let seq = 1

/**
 * Terminal-style live log stream on screen edges.
 * New lines type in; older lines fade via CSS mask.
 */
export default function LogStream({
  side = 'left',
  maxLines = 14,
  intervalMs = 1600,
  typeSpeedMs = 18,
  className = '',
}: Props) {
  const [lines, setLines] = useState<Line[]>([])
  const visible = usePageVisibility()
  const reduced = usePrefersReducedMotion()

  useEffect(() => {
    if (!visible || reduced) return

    let cancelled = false
    let spawnTimer: ReturnType<typeof setTimeout> | undefined
    let typeTimer: ReturnType<typeof setInterval> | undefined

    const spawn = () => {
      const fake = nextFakeLog()
      const id = seq++
      const full = fake.message
      const line: Line = {
        id,
        ts: stamp(),
        level: fake.level,
        message: full,
        typed: '',
      }
      setLines((prev) => [...prev, line].slice(-maxLines))

      let i = 0
      clearInterval(typeTimer)
      typeTimer = setInterval(() => {
        i += 1
        setLines((prev) =>
          prev.map((l) =>
            l.id === id ? { ...l, typed: full.slice(0, i) } : l,
          ),
        )
        if (i >= full.length) clearInterval(typeTimer)
      }, typeSpeedMs)

      const jitter = intervalMs * (0.65 + Math.random() * 0.7)
      spawnTimer = setTimeout(spawn, jitter)
    }

    spawnTimer = setTimeout(spawn, 400)
    return () => {
      cancelled = true
      clearTimeout(spawnTimer)
      clearInterval(typeTimer)
      void cancelled
    }
  }, [visible, reduced, maxLines, intervalMs, typeSpeedMs])

  // Seed a few static lines for reduced motion
  useEffect(() => {
    if (!reduced) return
    setLines(
      Array.from({ length: 6 }, () => {
        const fake = nextFakeLog()
        return {
          id: seq++,
          ts: stamp(),
          level: fake.level,
          message: fake.message,
          typed: fake.message,
        }
      }),
    )
  }, [reduced])

  return (
    <div
      aria-hidden
      className={`log-stream pointer-events-none fixed top-0 z-[1] hidden h-full w-[min(28vw,280px)] overflow-hidden font-mono text-[10px] leading-[1.55] md:block lg:text-[11px] ${
        side === 'left' ? 'left-0 pl-3' : 'right-0 pr-3 text-right'
      } ${className}`}
    >
      <div className="log-stream__mask flex h-full flex-col justify-end gap-1 py-8">
        {lines.map((line) => (
          <div
            key={line.id}
            className={`whitespace-nowrap opacity-70 ${
              side === 'right' ? 'flex flex-row-reverse gap-2' : 'flex gap-2'
            }`}
          >
            <span className="shrink-0 text-white/25">[{line.ts}]</span>
            <span
              className="w-10 shrink-0 font-semibold"
              style={{ color: LEVEL_COLOR[line.level] }}
            >
              {line.level}
            </span>
            <span className="min-w-0 truncate text-white/45">
              {line.typed}
              {line.typed.length < line.message.length ? (
                <span className="animate-pulse text-cyan">▍</span>
              ) : null}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
