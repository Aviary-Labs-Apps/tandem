# Tandem

Tandem is a zero-signup pickleball round robin and match management web app built for fast court rotation, live score tracking, and instant sharing.

## Philosophy

Tandem is built around frictionless play without accounts or paywalls. The interface follows a dark-first Material 3 inspired design with full light-mode support and a clear matchday hierarchy so hosts and players can check courts, enter scores, and track standings in seconds without visual clutter.

## Key Features

* **Zero-Signup Live Rooms & Crowd Scoring:** Create a session and share a 6-character room code, link, or QR code for instant real-time updates across devices, with optional crowd score entry.

* **Flexible Partner & Matchmaking Modes:** Support rotating or fixed partners across DUPR-balanced (with automatic median or custom fallback for unrated players), DUPR-grouped, social mix/standard round robin, and King of the Court formats.

* **Custom Court, Scoring & Round Controls:** Configure court counts, custom court labels, game-to-11/15/21 rules (win by 2 or hard cap) with mid-session rule changes, manual score overrides, host undo history, and endless, fixed-count, or full round-robin schedules.

* **Live Leaderboard & Dynamic Roster:** Track wins, losses, win percentage, points scored, and point differential while bulk-pasting rosters, managing active/resting players, editing players inline, or adding late arrivals mid-session.

* **Career Stats, Saved Roster & Share Cards:** Save frequent players and fixed pairs locally, mark a "Me" profile with customizable highlighted metrics across 11 lifetime stats, export theme-aware PNG share cards for session results or career stats, and auto-save in-progress setup drafts.

* **Reusable Match Templates, Light/Dark Mode & Local Backups:** Save session settings (with or without rosters) from setup, active rooms, or recent sessions, switch between dark and light themes at any time, export or restore local data as JSON, and install Tandem as a PWA.

## Tech Stack

* **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Motion, Lucide Icons, `qrcode.react`, and HTML5 Canvas.

* **Database & Persistence:** Firebase Authentication (anonymous sessions), Cloud Firestore (real-time room sync and automatic 7-day TTL cleanup), and browser `localStorage` (saved players, templates, career stats, recent rooms, draft sessions, and theme preference).

* **PWA & Feedback:** `vite-plugin-pwa` for installability and BugDrop for theme-synced in-app bug reporting and feature suggestions.

* **Deployment & Domain:** Cloudflare (`tandemrr.com`).

* **Project Management:** Linear (ticket and story tracking).

## Development

```bash
npm install
npm run dev        # Start local dev server
npm run typecheck  # TypeScript check
npm run build      # Typecheck + production build
```

## AI Development Disclosure

Artificial intelligence was used as a collaborative development assistant during the creation of this project, including brainstorming concepts, drafting and refining code, troubleshooting UI and state behavior, and structuring documentation. All changes and final decisions were reviewed and guided during development.

## License

Tandem is licensed under the [MIT License](LICENSE).