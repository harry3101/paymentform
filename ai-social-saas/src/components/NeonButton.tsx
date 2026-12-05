import { useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { motion } from 'framer-motion'

type Props = {
  children: ReactNode
  variant?: 'primary' | 'ghost'
  className?: string
  type?: ButtonHTMLAttributes<HTMLButtonElement>['type']
  onClick?: ButtonHTMLAttributes<HTMLButtonElement>['onClick']
  disabled?: boolean
}

/**
 * Neon CTA — hover scan line + glow; click glitch + binary ripple.
 */
export default function NeonButton({
  children,
  variant = 'primary',
  className = '',
  onClick,
  type = 'button',
  disabled,
}: Props) {
  const [ripples, setRipples] = useState<{ id: number; x: number; y: number }[]>(
    [],
  )
  const [glitch, setGlitch] = useState(false)

  return (
    <motion.button
      type={type}
      disabled={disabled}
      whileHover={{ scale: 1.02 }}
      whileTap={{ scale: 0.98 }}
      className={`neon-btn relative overflow-hidden rounded-full px-7 py-3.5 font-semibold tracking-wide transition ${
        variant === 'primary'
          ? 'bg-cyan/15 text-cyan'
          : 'bg-white/5 text-white/85'
      } ${glitch ? 'neon-btn--glitch' : ''} ${className}`}
      onClick={(e) => {
        const rect = e.currentTarget.getBoundingClientRect()
        const x = e.clientX - rect.left
        const y = e.clientY - rect.top
        const id = Date.now()
        setRipples((r) => [...r, { id, x, y }])
        setGlitch(true)
        window.setTimeout(() => setGlitch(false), 220)
        window.setTimeout(
          () => setRipples((r) => r.filter((p) => p.id !== id)),
          700,
        )
        onClick?.(e)
      }}
    >
      <span className="neon-btn__scan" aria-hidden />
      <span className="relative z-10">{children}</span>
      {ripples.map((r) => (
        <span
          key={r.id}
          className="neon-btn__ripple pointer-events-none absolute font-mono text-[9px] text-neon/80"
          style={{ left: r.x, top: r.y }}
          aria-hidden
        >
          01001101
        </span>
      ))}
    </motion.button>
  )
}
