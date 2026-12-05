export type LogLevel = 'INFO' | 'OK' | 'WARN' | 'ERROR' | 'AI' | 'LEAD'

export type FakeLog = {
  level: LogLevel
  message: string
}

const TEMPLATES: FakeLog[] = [
  { level: 'INFO', message: 'Connecting to Instagram API... OK' },
  { level: 'AI', message: 'Generating 30-day content calendar...' },
  { level: 'WARN', message: 'Ad spend anomaly detected on campaign #214' },
  { level: 'LEAD', message: 'New lead captured -> assigned to sales_03' },
  { level: 'OK', message: 'Webhook signature verified · stripe_evt_9f2' },
  { level: 'AI', message: 'A/B caption variants ready (n=12)' },
  { level: 'INFO', message: 'Syncing TikTok insights · lag 38ms' },
  { level: 'ERROR', message: 'Rate limit soft-hit · backoff 2.4s' },
  { level: 'OK', message: 'Campaign #881 scheduled for 18:00 IST' },
  { level: 'LEAD', message: 'Hot lead score 0.91 · CRM push queued' },
  { level: 'AI', message: 'Hashtag cluster optimized · +14% reach est.' },
  { level: 'INFO', message: 'LinkedIn OAuth token refreshed' },
  { level: 'WARN', message: 'Creative fatigue on creative_set_07' },
  { level: 'OK', message: 'Auto-reply engine online · queue=0' },
  { level: 'AI', message: 'Predicting best post window · Fri 11:40' },
  { level: 'INFO', message: 'Pulling Meta Ads insights · page=2' },
  { level: 'LEAD', message: 'Form submit · utm=summer_reels' },
  { level: 'OK', message: 'CDN cache warm · assets/ok' },
]

export function stamp() {
  const d = new Date()
  const p = (n: number, l = 2) => String(n).padStart(l, '0')
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

export function nextFakeLog(): FakeLog {
  return TEMPLATES[Math.floor(Math.random() * TEMPLATES.length)]
}

export const LEVEL_COLOR: Record<LogLevel, string> = {
  INFO: '#00f0ff',
  OK: '#39ff14',
  WARN: '#fbbf24',
  ERROR: '#ef4444',
  AI: '#a855f7',
  LEAD: '#39ff14',
}
