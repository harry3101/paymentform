import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion'

type Props = {
  onDone: () => void
  /** Skip delay when reduced motion */
  minMs?: number
}

const STEPS = [
  'Initializing AI engine...',
  'Connecting channels...',
  'Hydrating campaign graph...',
  'Ready.',
]

/**
 * Short first-load terminal boot sequence before hero.
 */
export default function BootScreen({ onDone, minMs = 2200 }: Props) {
  const [step, setStep] = useState(0)
  const [progress, setProgress] = useState(8)
  const [gone, setGone] = useState(false)
  const reduced = usePrefersReducedMotion()

  useEffect(() => {
    if (reduced) {
      onDone()
      return
    }

    const stepTimer = window.setInterval(() => {
      setStep((s) => Math.min(STEPS.length - 1, s + 1))
    }, 480)

    const progTimer = window.setInterval(() => {
      setProgress((p) => Math.min(100, p + 4 + Math.floor(Math.random() * 7)))
    }, 90)

    const doneTimer = window.setTimeout(() => {
      setGone(true)
      window.setTimeout(onDone, 380)
    }, minMs)

    return () => {
      clearInterval(stepTimer)
      clearInterval(progTimer)
      clearTimeout(doneTimer)
    }
  }, [minMs, onDone, reduced])

  const filled = Math.round((progress / 100) * 12)
  const bar = `${'#'.repeat(filled)}${'-'.repeat(12 - filled)}`

  return (
    <AnimatePresence>
      {!gone ? (
        <motion.div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-void"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, filter: 'blur(6px)' }}
          transition={{ duration: 0.35 }}
        >
          <div className="w-[min(92vw,420px)] font-mono text-sm text-cyan/90">
            <p className="mb-4 text-xs tracking-[0.2em] text-white/40">
              PULSEAI // BOOT
            </p>
            <p className="mb-3 text-neon">
              [{bar}] {progress}%
            </p>
            <ul className="space-y-1.5 text-[12px] text-white/55">
              {STEPS.slice(0, step + 1).map((line) => (
                <li key={line}>
                  <span className="text-cyan">➜</span> {line}
                </li>
              ))}
            </ul>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}
