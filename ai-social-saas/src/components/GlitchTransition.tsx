import { AnimatePresence, motion } from 'framer-motion'
import type { ReactNode } from 'react'

type Props = {
  /** Change this key to trigger a page/view transition */
  viewKey: string
  children: ReactNode
}

/**
 * Data-decode route transition:
 * old view RGB-splits / slices, binary burst, then new view settles.
 */
export default function GlitchTransition({ viewKey, children }: Props) {
  return (
    <div className="relative">
      <AnimatePresence mode="wait">
        <motion.div
          key={viewKey}
          initial={{
            opacity: 0,
            filter: 'blur(4px)',
            x: 8,
          }}
          animate={{
            opacity: 1,
            filter: 'blur(0px)',
            x: 0,
            transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] },
          }}
          exit={{
            opacity: 0,
            x: -6,
            filter: 'url(#rgb-split)',
            transition: { duration: 0.28 },
          }}
          className="relative"
        >
          {/* Horizontal slice glitch accents on enter */}
          <motion.div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-1/3 z-20 h-px bg-cyan/60"
            initial={{ scaleX: 0, opacity: 0 }}
            animate={{ scaleX: [0, 1, 0], opacity: [0, 1, 0] }}
            transition={{ duration: 0.45 }}
          />
          <motion.div
            aria-hidden
            className="pointer-events-none absolute inset-0 z-10 overflow-hidden font-mono text-[10px] text-neon/40"
            initial={{ opacity: 0.85 }}
            animate={{ opacity: 0 }}
            transition={{ duration: 0.55, delay: 0.05 }}
          >
            <div className="flex h-full flex-wrap content-center gap-x-3 gap-y-1 px-4 opacity-70">
              {Array.from({ length: 48 }).map((_, i) => (
                <span key={i}>
                  {Math.random() > 0.5 ? '10110' : '01001'}
                </span>
              ))}
            </div>
          </motion.div>
          {children}
        </motion.div>
      </AnimatePresence>

      <svg width="0" height="0" className="absolute" aria-hidden>
        <filter id="rgb-split">
          <feOffset in="SourceGraphic" dx="2" dy="0" result="r" />
          <feOffset in="SourceGraphic" dx="-2" dy="0" result="b" />
          <feBlend in="r" in2="SourceGraphic" mode="screen" result="rb" />
          <feBlend in="rb" in2="b" mode="screen" />
        </filter>
      </svg>
    </div>
  )
}
