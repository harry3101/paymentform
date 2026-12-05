import { motion } from 'framer-motion'
import ScrambleText from '@/components/ScrambleText'

const FEATURES = [
  {
    title: 'Content OS',
    body: '30-day calendars, auto-variants, and channel-native formatting in one pipeline.',
  },
  {
    title: 'Lead Radar',
    body: 'Score, route, and nudge hot leads before your competitors even open CRM.',
  },
  {
    title: 'Spend Guard',
    body: 'Anomaly detection on ad burn with instant pause rules and AI explanations.',
  },
  {
    title: 'Channel Mesh',
    body: 'Instagram, TikTok, LinkedIn, and Meta Ads — one authenticated graph.',
  },
]

/**
 * Staggered glass cards with 3D tilt hover + animated gradient border.
 */
export default function FeatureGrid() {
  return (
    <section className="relative z-10 mx-auto w-full max-w-6xl px-4 py-16 sm:px-6">
      <ScrambleText
        as="h2"
        text="Operators, not dashboards."
        className="mb-8 text-center font-sans text-2xl font-bold text-white sm:text-3xl"
      />
      <div className="grid gap-4 sm:grid-cols-2">
        {FEATURES.map((f, i) => (
          <motion.article
            key={f.title}
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.35 }}
            transition={{ delay: i * 0.08, duration: 0.45 }}
            whileHover={{
              rotateX: 4,
              rotateY: -4,
              y: -4,
              transition: { type: 'spring', stiffness: 220, damping: 18 },
            }}
            className="gradient-border glass-panel rounded-2xl p-5 [transform-style:preserve-3d]"
          >
            <h3 className="font-mono text-sm font-semibold text-cyan">
              {f.title}
            </h3>
            <p className="mt-2 text-[14px] leading-relaxed text-white/60">
              {f.body}
            </p>
          </motion.article>
        ))}
      </div>
    </section>
  )
}
