import { useCallback, useState } from 'react'
import AnimatedBackground from '@/components/AnimatedBackground'
import BootScreen from '@/components/BootScreen'
import FeatureGrid from '@/components/FeatureGrid'
import GlitchTransition from '@/components/GlitchTransition'
import Hero from '@/components/Hero'
import NeonButton from '@/components/NeonButton'
import ScrambleText from '@/components/ScrambleText'
import TerminalLoader from '@/components/TerminalLoader'

type View = 'home' | 'workspace'

export default function App() {
  const [booted, setBooted] = useState(false)
  const [view, setView] = useState<View>('home')

  const finishBoot = useCallback(() => setBooted(true), [])

  return (
    <div className="relative min-h-dvh text-white">
      {!booted ? <BootScreen onDone={finishBoot} /> : null}

      <AnimatedBackground />

      <header className="relative z-20 mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-5 sm:px-6">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-cyan/30 bg-cyan/10 font-mono text-sm font-bold text-cyan">
            {'{AI}'}
          </span>
          <div>
            <p className="text-sm font-bold tracking-wide">PulseAI</p>
            <p className="font-mono text-[10px] text-white/40">
              social marketing os
            </p>
          </div>
        </div>
        <nav className="hidden items-center gap-5 font-mono text-[11px] text-white/50 sm:flex">
          <button
            type="button"
            className="hover:text-cyan"
            onClick={() => setView('home')}
          >
            /home
          </button>
          <button
            type="button"
            className="hover:text-cyan"
            onClick={() => setView('workspace')}
          >
            /workspace
          </button>
        </nav>
        <NeonButton
          className="!px-4 !py-2 text-xs"
          onClick={() => setView('workspace')}
        >
          Launch
        </NeonButton>
      </header>

      {booted ? (
        <GlitchTransition viewKey={view}>
          {view === 'home' ? (
            <>
              <Hero onLaunch={() => setView('workspace')} />
              <FeatureGrid />
            </>
          ) : (
            <section className="relative z-10 mx-auto flex w-full max-w-6xl flex-col items-center gap-8 px-4 py-16 sm:px-6">
              <ScrambleText
                as="h2"
                text="Workspace online. Agents warming up."
                className="text-center text-2xl font-bold sm:text-3xl"
                scrambleOnView={false}
              />
              <TerminalLoader label="Spinning regional agents" />
              <NeonButton variant="ghost" onClick={() => setView('home')}>
                ← Return to command deck
              </NeonButton>
            </section>
          )}
        </GlitchTransition>
      ) : (
        <div className="h-[70vh]" />
      )}

      <footer className="relative z-10 border-t border-white/5 px-4 py-8 text-center font-mono text-[10px] text-white/30">
        PulseAI · encrypted channels · demo UI
      </footer>
    </div>
  )
}
