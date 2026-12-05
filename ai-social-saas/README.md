# PulseAI — Futuristic AI Social Marketing SaaS UI

React + Vite + Tailwind CSS v4 + Framer Motion + HTML Canvas.

Neon hacker aesthetic with matrix rain, edge log streams, scramble text, glitch page transitions, and a boot sequence.

## Setup

```bash
cd ai-social-saas
npm install
npm run dev
```

Open the URL Vite prints (usually `http://localhost:5173`).

```bash
npm run build    # production build
npm run preview  # preview build
```

## Stack

- **React 19** + **TypeScript**
- **Vite 8**
- **Tailwind CSS v4** (`@tailwindcss/vite`)
- **Framer Motion** (transitions, parallax, stagger)
- **Canvas** matrix rain (`BinaryRain`)

## Components

| Component | Role |
| --- | --- |
| `BinaryRain` | Full-screen canvas binary rain (configurable speed/density/colors) |
| `LogStream` | Left/right terminal logs with typewriter + fade mask |
| `ScrambleText` | Decrypt / scramble-to-reveal headings |
| `GlitchTransition` | View switch with RGB slice + binary burst |
| `BootScreen` | First-load terminal boot sequence |
| `NeonButton` | Neon glow, scan line, click glitch + binary ripple |
| `AnimatedBackground` | Stacks rain, logs, grid, scanline, CRT, mouse glow |
| `Hero` | Headline + glass dashboard with parallax |
| `TerminalLoader` | `[####----] 72%` style progress + live logs |

## Performance

- Animations use `requestAnimationFrame` and pause on `visibilitychange`
- Honors `prefers-reduced-motion`
- Canvas DPR capped at 2; rain opacity kept low for readable copy

## Project layout

```
src/
  components/   # reusable UI + animation primitives
  hooks/        # visibility, reduced-motion, mouse
  lib/          # fake log generator
  styles/       # neon / scan / mask effects
  App.tsx       # shell + view switching
```
