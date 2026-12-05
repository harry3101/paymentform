import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion'
import type { MouseEvent } from 'react'
import NeonButton from '@/components/NeonButton'
import ScrambleText from '@/components/ScrambleText'

type Props = {
  onLaunch?: () => void
}

/**
 * Hero — scramble headline, blinking cursor, glass dashboard with parallax.
 */
export default function Hero({ onLaunch }: Props) {
  const mx = useMotionValue(0)
  const my = useMotionValue(0)
  const sx = useSpring(mx, { stiffness: 60, damping: 18 })
  const sy = useSpring(my, { stiffness: 60, damping: 18 })
  const rotateX = useTransform(sy, [-40, 40], [8, -8])
  const rotateY = useTransform(sx, [-40, 40], [-10, 10])

  const onMove = (e: MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    mx.set(e.clientX - (rect.left + rect.width / 2))
    my.set(e.clientY - (rect.top + rect.height / 2))
  }

  return (
    <section className="relative z-10 mx-auto flex w-full max-w-6xl flex-col gap-10 px-4 pb-20 pt-16 sm:px-6 lg:flex-row lg:items-center lg:gap-14 lg:pt-24">
      <div className="flex-1 text-center lg:text-left">
        <p className="mb-4 font-mono text-[11px] font-semibold uppercase tracking-[0.22em] text-cyan/80">
          // AI social marketing OS
        </p>
        <ScrambleText
          as="h1"
          text="Automate growth. Ship campaigns at machine speed."
          className="max-w-xl font-sans text-3xl font-extrabold leading-[1.15] tracking-tight text-white sm:text-5xl lg:text-[3.1rem]"
          scrambleOnView={false}
          showCursor
          speed={22}
        />
        <p className="mx-auto mt-5 max-w-lg text-[15px] leading-relaxed text-white/60 lg:mx-0">
          PulseAI plans content, scores leads, and watches ad spend in one
          neon-lit command center — built for teams that ship daily.
        </p>
        <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row lg:justify-start">
          <NeonButton onClick={onLaunch}>Initialize workspace</NeonButton>
          <NeonButton variant="ghost" type="button">
            View live demo
          </NeonButton>
        </div>
      </div>

      <motion.div
        className="relative mx-auto w-full max-w-md flex-1 perspective-[1200px]"
        style={{ rotateX, rotateY }}
        onMouseMove={onMove}
        onMouseLeave={() => {
          mx.set(0)
          my.set(0)
        }}
      >
        <div className="gradient-border glass-panel relative overflow-hidden rounded-2xl p-4 shadow-[0_0_60px_rgba(0,240,255,0.12)] sm:p-5">
          <div className="mb-4 flex items-center justify-between font-mono text-[10px] text-white/45">
            <span className="text-cyan">pulseai://dashboard</span>
            <span className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-neon" />
              LIVE
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {[
              { label: 'Reach', value: '2.4M', delta: '+18%' },
              { label: 'Leads', value: '861', delta: '+42%' },
              { label: 'ROAS', value: '4.7x', delta: '+0.6' },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-xl border border-white/10 bg-black/35 px-2.5 py-3"
              >
                <p className="font-mono text-[9px] uppercase tracking-wider text-white/40">
                  {stat.label}
                </p>
                <p className="mt-1 font-display text-lg font-bold text-white">
                  {stat.value}
                </p>
                <p className="text-[10px] text-neon">{stat.delta}</p>
              </div>
            ))}
          </div>

          <div className="mt-3 space-y-1.5 rounded-xl border border-white/10 bg-black/40 p-3 font-mono text-[10px]">
            <p className="text-violet">AI · drafting reel captions…</p>
            <p className="text-cyan">INFO · Instagram queue flushed</p>
            <p className="text-amber">WARN · creative fatigue #07</p>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
              <motion.div
                className="h-full rounded-full bg-gradient-to-r from-cyan via-violet to-neon"
                initial={{ width: '18%' }}
                animate={{ width: ['18%', '86%', '64%'] }}
                transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
              />
            </div>
          </div>
        </div>
      </motion.div>
    </section>
  )
}
