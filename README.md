# Tandem

Tandem is a zero-signup pickleball round robin and match management web app built for fast court rotation, live score tracking, and instant sharing.

## Philosophy

Tandem is built around frictionless play without the need for accounts and not gating critical features behind paywalls. The interface pairs a focused, dark-mode aesthetic with clear matchday hierarchy so hosts and players can check courts, enter scores, and track standings in seconds without visual clutter.

## Key Features

* **Zero-Signup Live Rooms & Crowd Scoring:** Create a session and share a room code or QR code for instant real-time updates across devices, with optional crowd score entry.

* **Flexible Partner & Matchmaking Modes:** Support rotating or fixed partners across DUPR-balanced, DUPR-grouped, social mix, and King of the Court formats.

* **Custom Court, Scoring & Round Controls:** Configure court counts, custom court numbers, game-to-11/15/21 rules (win by 2 or hard cap), and endless, fixed-count, or full round-robin schedules.

* **Live Leaderboard & Dynamic Roster:** Track wins, losses, win percentage, and point differential while bulk-pasting rosters, managing active/resting players, or adding late arrivals mid-session.

* **Career Stats, Saved Roster & Share Cards:** Save frequent players and fixed pairs locally, mark a "Me" profile with customizable highlighted metrics across 11 lifetime stats, export PNG share cards for session results or career stats, and auto-save in-progress setup drafts.

* **Reusable Match Templates & Local Backups:** Save session settings (with or without rosters) from setup, active rooms, or recent sessions for one-tap reuse, and export or restore local data as JSON.

## Tech Stack

* **Frontend:** React, TypeScript, Tailwind CSS, Motion, Lucide Icons, and HTML5 Canvas (for PNG share card generation).

* **Database & Persistence:** Firebase Cloud Firestore (real-time room sync and automatic TTL cleanup) and browser `localStorage` (saved players, templates, career stats, and draft sessions).

* **Deployment & Domain:** Cloudflare (`tandemrr.com`).

* **Project Management:** Linear (ticket and story tracking).

## AI Development Disclosure

Artificial intelligence was used as a collaborative development assistant during the creation of this project, including brainstorming concepts, drafting and refining code, troubleshooting UI and state behavior, and structuring documentation. All changes and final decisions were reviewed and guided during development.