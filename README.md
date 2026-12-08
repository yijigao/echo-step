# Echo Step — Daily Time-Echo Architectural Puzzle

**Echo Step** is a bite-sized daily puzzle game built natively for Reddit with **Devvit Web** (React, TypeScript, Hono, Redis, and the Reddit API).

Every day brings a fresh 7×7 architectural blueprint where pressure plates must be held simultaneously to unlock linked gates—but you only have **one** body. Move onto a plate, press **REWIND**, and your past self replays your recorded actions as an amber **Echo** while you run the next loop in real time.

**▶ Play now:** [Demo Post on r/echostep_dev](https://www.reddit.com/r/echostep_dev/comments/1yfqpdj/echo_step_bp01_first_reflection_20261208/) · **App Listing:** [developers.reddit.com/apps/echo-step-daily](https://developers.reddit.com/apps/echo-step-daily)

---

## How to Play

1. **Move or Wait**: Use **Arrow Keys / WASD** (or click any adjacent tile / tap the on-screen D-Pad) to move. Press **Space** (or tap your current tile / **WAIT**) to hold position for 1 tick.
2. **Rewind & Cooperate**: Press **R** (or **REWIND & SPAWN ECHO**) to reset time to tick `0`. Your previous loop becomes an **Echo** (`E1` amber, `E2` vermilion) that faithfully replays every action you recorded.
3. **Unlock Linked Gates**: Stand on pressure plates (`A`, `B`) simultaneously with your echoes to open linked gates (`A`, `B`, `A+B`) and reach the Exit Beacon (`E`).
4. **Beat Par**: Every daily blueprint is deterministically verified for solvability and calibrated with a **Par** target for both Loops and Steps.

### Controls
- **Move**: `WASD` / `Arrow Keys` / Click adjacent tile / On-screen D-Pad
- **Wait (1 tick)**: `Space` / Click current tile / `WAIT` button
- **Rewind & Spawn Echo**: `R` / `REWIND` button
- **Undo Step**: `Z` / `Backspace` / `Undo` button
- **Reset Loop / Reset All**: `Loop 0` / `Reset` buttons

---

## Reddit-Native Features

- **Inline Feed Preview & Instant Expand**: Renders a live SVG miniature of today's blueprint right in the Reddit feed (`splash.html`) and expands cleanly into full-screen interactive play (`game.html`).
- **Real-Time Community Distribution (Devvit Redis)**: Tracks daily solves, step efficiency histograms (`≤ Par`, `+1–2`, `+3–5`, `+6+`), percentile rank, personal streaks, and the daily Top 5 leaderboard using real Reddit usernames.
- **Server-Side Solution Verification**: Every submitted solve is replayed deterministically on the Hono server (`verifySolution`) before updating Redis stats or leaderboards.
- **Spoiler-Free Comment Sharing (`reddit.submitComment`)**: One click posts a spoiler-free emoji loop card to the post's comment thread to spark community discussion around optimal routes.
- **Automatic Subreddit User Flair (`reddit.setUserFlair`)**: Awards `◎ Echo Runner`, `★ Time Architect` (Par clear), or `🔥 X-Day Looper` (3+ day streak) directly inside the subreddit.
- **Daily Rotation + 5-Day Archive**: Deterministically rotates across 14 curated blueprints by UTC date, with an in-game Archive drawer to play recent days.

---

## Architecture

```text
echo-step/
├── devvit.json                  # Devvit Web app manifest (client/server entrypoints, menu, triggers, permissions)
├── src/
│   ├── shared/
│   │   ├── types.ts             # Shared game, puzzle, and API contracts
│   │   ├── engine.ts            # Deterministic causal Time-Echo simulation & server verifier
│   │   ├── puzzles.ts           # 14 curated 7x7 architectural blueprints
│   │   └── daily.ts             # UTC date mapping, countdown, spoiler-free comment formatter
│   ├── server/
│   │   ├── index.ts             # Hono server entry (@devvit/web/server)
│   │   ├── core/post.ts         # Custom interactive post creator
│   │   ├── core/storage.ts      # Redis leaderboards, histograms, streaks, and per-user records
│   │   └── routes/              # /api/init, /api/stats, /api/submit, /api/share-comment, menu & triggers
│   └── client/
│       ├── splash.tsx           # Feed splash card with live SVG blueprint preview
│       ├── game.tsx             # Full-screen Swiss-blueprint interactive game
│       ├── components/          # Board.tsx, ResultCard.tsx, MiniBlueprint.tsx
│       └── audio/synth.ts       # Zero-dependency Web Audio API tactile synthesizer
```

---

## Local Development & Verification

Requires **Node.js >= 24.0.0**.

```bash
npm install
npm run test:types   # Strict TypeScript build check
npm run test:unit    # Verifies engine rules + all 14 blueprints (unsolvable in 1 loop, solvable <= Par)
npm run lint         # ESLint check
npm run build        # Builds dist/client and dist/server via Vite + @devvit/start
npm run dev          # Starts Devvit playtest on your test subreddit
```
