import { useEffect, useState } from 'react'
import { nextFakeLog, stamp } from '@/lib/fakeLogs'

type Props = {
  label?: string
}

/** Terminal-style loading bar with live log lines underneath. */
export default function TerminalLoader({ label = 'Deploying agents' }: Props) {
  const [progress, setProgress] = useState(12)
  const [logs, setLogs] = useState<string[]>([])

  useEffect(() => {
    const p = window.setInterval(() => {
      setProgress((v) => (v >= 98 ? 14 : v + 3 + Math.floor(Math.random() * 5)))
    }, 180)
    const l = window.setInterval(() => {
      const fake = nextFakeLog()
      setLogs((prev) =>
        [`[${stamp()}] ${fake.level.padEnd(5)} ${fake.message}`, ...prev].slice(
          0,
          5,
        ),
      )
    }, 900)
    return () => {
      clearInterval(p)
      clearInterval(l)
    }
  }, [])

  const filled = Math.round((progress / 100) * 12)
  const bar = `${'#'.repeat(filled)}${'-'.repeat(12 - filled)}`

  return (
    <div className="glass-panel mx-auto w-full max-w-lg rounded-2xl p-5 font-mono text-xs">
      <p className="text-white/45">{label}</p>
      <p className="mt-2 text-neon">
        [{bar}] {progress}%
      </p>
      <ul className="mt-3 space-y-1 text-white/40">
        {logs.map((line) => (
          <li key={line} className="truncate">
            {line}
          </li>
        ))}
      </ul>
    </div>
  )
}
