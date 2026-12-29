# CRUST THRUST

**Deliver Hot. Fly Wild.**

A fast-paced 2D arcade browser game where a jetpack-powered pizza courier blasts across neon rooftops, dodges airborne hazards, and lands fragile deliveries while using the **jetpack exhaust flame as a flying pizza oven**.

![Gameplay Screenshot](docs/screenshot-placeholder.png)
<!-- Replace docs/screenshot-placeholder.png with your own gameplay screenshot (recommended 1280×720). -->

---

## About the Game

In **CRUST THRUST** (currently titled *CRUST CONTROL: The Last Delivery* in the in-game header), you pilot a reckless courier across a futuristic skyline with an oversized pizza box dangling underneath on an elastic rope.

There is one catch: **your jetpack exhaust is also the oven.**

- Fire your thrusters while the pizza hangs beneath the nozzle and the exhaust cone heats it up.
- Let it dangle in the flame too long and you'll char the crust (`BURNT`).
- Leave it swinging out of the heat zone for too long and the night air turns it lukewarm (`COLD`).
- Keep the temperature inside the target **`PERFECT`** window, avoid drones, antennas, and sagging power lines, ride through crosswinds, and touch down gently on the customer's green rooftop landing pad.

---

## Features

- **Jetpack Physics & Momentum** — Responsive thrust with a gradual power ramp, crisp tap-bursts, gravity, horizontal acceleration, exponential air/ground drag, and velocity limits.
- **Elastic Swinging Pizza** — Multi-substep pendulum simulation attached beneath the courier with rope stretch limits, wind drift, downwash flutter inside the flame, and visible tilting inertia.
- **Exhaust-Powered Temperature System** — Pizza heats **only** when its hitbox intersects the jetpack exhaust cone, cools dynamically over time, tracks burn damage, and displays live feedback on both a diegetic mini-bar beneath the box and the HUD temperature gauge.
- **Dynamic Rooftop Hazards & 3 Drone Archetypes**
  - **Horizontal Patrol Drones** sweeping across lanes
  - **Vertical Patrol Drones** bobbing across gaps
  - **Seeker Interceptors** that telegraph, lunge, and recover when you enter range
  - **Rooftop Antennas**, **sagging electric power lines**, and **gusting wind zones**
- **Separate Courier & Pizza Collisions** — Both the courier and the dangling pizza box collide independently with buildings, antennas, power lines, and drones, with hit cooldowns, screen shake, particle bursts, and hard-landing penalties.
- **Procedural City Visuals** — Custom HTML5 2D Canvas rendering with parallax skylines, cached sky/sunset backdrops per district, neon billboards, rooftop restaurants, water towers, animated courier scarf, waving customers, and particle effects (flames, sparks, steam, smoke, frost, dust, confetti).
- **Procedural Web Audio** — Zero external audio files; synthesized jetpack roar, ignition thump, pizza sizzle, drone hum, electric zap, collision impacts, landing thuds, perfect-temp chime, burn alert, and delivery fanfare.
- **Tutorial + 5 Delivery Challenges** — Six stages across five visual districts (`sunset`, `midtown`, `windward`, `foundry`, `penthouse`), each with its own length, time limit, cooling rate, target temperature window, and bonus objective.
- **Scoring, Ratings & Persistence** — S–F delivery ratings with customer reactions and local progress saving (`localStorage`) for high scores, stage unlocks, best ratings, and mute preference.
- **Full Mouse, Keyboard & Touch Playability** — Play comfortably using only left-click hold/tap/release (with automatic forward cruise), full keyboard controls, or on-screen mobile touch buttons.

---

## Controls

| Action | Mouse | Keyboard | Touch (Mobile) |
| --- | --- | --- | --- |
| **Fire Jetpack / Fly Up** | Left-click & hold | `Space`, `W`, or `ArrowUp` | Hold **THRUST** button |
| **Short Upward Burst** | Repeated short left-clicks | Tap `Space`, `W`, or `ArrowUp` | Tap **THRUST** button |
| **Stop Thrust / Fall** | Release left-click | Release thrust key | Release **THRUST** button |
| **Fly Left / Brake** | — | `A` or `ArrowLeft` | Hold **Left** arrow |
| **Fly Right / Speed Up** | — | `D` or `ArrowRight` | Hold **Right** arrow |
| **Start / Next / Retry** | Click menu buttons | `Enter` or `Space` (on title/results/game over) | Tap menu buttons |
| **Restart Stage** | Click restart button | `R` (when paused, results, or game over) | Tap restart button |
| **Pause / Resume** | Click pause button | `P` or `Esc` | Tap pause button |
| **Mute / Unmute Audio** | Click mute button | `M` | Tap mute button |

> **Note on mouse controls:** Moving the mouse cursor has **no effect** on the courier's position, direction, or speed. When no left/right keyboard input is held, a smooth forward auto-cruise keeps the courier gliding toward the destination pad and automatically eases off over the landing zone.

---

## Gameplay Mechanics

### 1. Thrust, Gravity & Movement

The courier moves under a custom 2D arcade physics loop driven by `requestAnimationFrame` (clamped to `0.001s`–`0.05s` per frame):

- **Gravity:** `540 px/s²`
- **Max Thrust Acceleration:** `1090 px/s²` (scaled by `thrustPower`, which ramps from `0.32` to `1.0` while holding thrust)
- **Tap Burst Impulse:** `145 px/s` upward kick (`1.15×` when grounded/coyote-time, `0.85×` midair)
- **Horizontal Acceleration:** `740 px/s²` (`1.22×` grounded traction)
- **Drag & Caps:** Air drag (`1.7` X, `0.42` Y), ground drag (`7.0` X), capped at `±360 px/s` horizontal, `-460 px/s` upward, and `560 px/s` downward
- **Safe Landing Speed:** `≤ 265 px/s` vertical impact speed (`lastLandingVy`) avoids hard-landing penalties and earns the safe-landing bonus

### 2. Swinging Pizza & Temperature Management

The pizza box hangs on an elastic rope (`78 px` rest length, `108 px` soft max stretch) simulated with 4 substeps per frame:

- **Heating:** Each frame, the engine computes the intersection of the pizza circle with the courier's tilted exhaust cone. Exposure scales with thrust intensity, depth along the cone, and lateral proximity to the flame core.
- **Cooling:** Outside the heat zone, temperature drops according to the stage's `coolingRate` and current heat level (radiative cooling).
- **Temperature States:**
  - **`COLD`** — Below the stage's minimum target temperature (frost particles, lower score).
  - **`PERFECT`** — Inside `[targetTempMin, targetTempMax]` (steam puffs, bonus time tracked for objectives & ratings).
  - **`BURNT`** — Above the maximum target temperature (smoke particles, persistent char marks, warning chime, and gradual pizza condition drain when severely overheated).

### 3. Stages & Districts

| Stage | Title | District | Length | Time Limit | Target Temp | Bonus Objective |
| --- | --- | --- | --- | --- | --- | --- |
| Tutorial | Hot Start | `sunset` | 1950 px | 95 s | 38–74 | Finish in the Perfect Temp zone |
| 1 | Neon Strip | `sunset` | 2500 px | 72 s | 40–74 | Keep Pizza Condition above 85% |
| 2 | Drone Alley | `midtown` | 3000 px | 78 s | 42–72 | Take 1 hit or fewer |
| 3 | Gale Quarter | `windward` | 3350 px | 82 s | 42–70 | Never burn the pizza |
| 4 | Scorched Heights | `foundry` | 3650 px | 86 s | 46–68 | Spend 12s+ in Perfect Temp |
| 5 | The Last Delivery | `penthouse` | 4150 px | 92 s | 46–68 | No damage & Perfect landing |

### 4. Delivery Scoring & Ratings

Land on the green destination pad with the pizza box intact to complete a delivery. Total score is calculated from five components:

- **Temperature Score:** Up to `1200` pts (`850`–`1200` in the `PERFECT` zone based on distance from center; reduced penalties for `COLD` or `BURNT`)
- **Condition Score:** Up to `900` pts (`(pizzaCondition / 100) × 900`)
- **Time Bonus:** Up to `500` pts proportional to remaining time
- **Safe Landing Bonus:** `250` pts if landing impact speed is within the safe threshold
- **Stage Objective Bonus:** `300` pts when the stage's bonus check is met

| Rating | Requirements |
| --- | --- |
| **S** | Score ≥ `2450`, `PERFECT` temp, and Pizza Condition ≥ `75%` |
| **A** | Score ≥ `1900` and Pizza Condition ≥ `55%` |
| **B** | Score ≥ `1350` and Pizza Condition ≥ `35%` |
| **C** | Score ≥ `800` |
| **F** | Score < `800` or Pizza Condition ≤ `5%` |

---

## Tech Stack

Technologies verified directly in this repository:

- **UI & App Shell:** [React 19](https://react.dev/) (`react`, `react-dom`)
- **Language:** [TypeScript](https://www.typescriptlang.org/) (`^7.0.2`)
- **Build Tool & Dev Server:** [Vite](https://vite.dev/) (`^8.3.0`) with `@vitejs/plugin-react`
- **Styling:** [Tailwind CSS v4](https://tailwindcss.com/) (`tailwindcss`, `@tailwindcss/vite`)
- **Icons:** [`lucide-react`](https://lucide.dev/)
- **Graphics & Loop:** HTML5 2D Canvas API (`CanvasRenderingContext2D`) + `requestAnimationFrame`
- **Audio:** Browser Web Audio API (procedural synthesis)
- **Persistence:** Browser `localStorage` (`crust_control_save_v1`)
- **Typography:** Google Fonts (`Bricolage Grotesque`, `Plus Jakarta Sans`, `JetBrains Mono`)
- **Testing:** Node.js built-in test runner (`node:test` + `node:assert/strict`) executed via `tsx`

> **Note:** `package.json` also lists `@google/genai`, `express`, and `dotenv` from the initial workspace template, though the current game runs entirely client-side in the browser and does not import them.

---

## Getting Started

### Prerequisites

- **Node.js** (with `npm`)

### Installation

```bash
npm install
```

### Run Locally

```bash
npm run dev
```

This starts the Vite development server on port `3000` (`http://localhost:3000`).

### Run Unit Tests

```bash
npx tsx --test src/game/physics.test.ts
```

### Type-Check

```bash
npm run lint
```

This runs `tsc --noEmit` to verify TypeScript types across the codebase.

---

## Project Structure

```text
.
├── .env.example
├── .gitignore
├── bun.lock
├── index.html                    # Entry HTML, metadata & Google Fonts
├── metadata.json                 # Workspace app metadata
├── package.json                  # Dependencies & npm scripts
├── tsconfig.json                 # TypeScript configuration
├── vite.config.ts                # Vite, React & Tailwind v4 configuration
└── src
    ├── App.tsx                   # Top-level game shell & modal wiring
    ├── index.css                 # Tailwind import, theme tokens & arcade styles
    ├── main.tsx                  # React root mount
    ├── components
    │   ├── GameHud.tsx           # Active gameplay HUD overlay
    │   ├── MobileControls.tsx    # Touch buttons for mobile viewports
    │   ├── Modals.tsx            # Stage select, Pause, Results & Game Over modals
    │   ├── TemperatureGauge.tsx  # Live pizza heat gauge component
    │   └── TitleEmblem.tsx       # Main title artwork/emblem
    └── game
        ├── audio.ts              # Procedural Web Audio synthesizer
        ├── engine.ts             # Main game loop, inputs, collisions & state
        ├── physics.test.ts       # Unit tests for physics, stages & scoring
        ├── physics.ts            # Courier, pendulum, heat cone & collision math
        ├── renderer.ts           # HTML5 2D Canvas renderer & parallax city
        ├── scoring.ts            # Score calculation, S–F ratings & reactions
        ├── stages.ts             # Tutorial + 5 stage definitions & generator
        ├── storage.ts            # localStorage save/load helper
        └── types.ts              # Shared TypeScript interfaces & physics constants
```

---

## Building for Production

Generate an optimized static bundle in `dist/`:

```bash
npm run build
```

Preview the production build locally:

```bash
npm run preview
```

Remove generated build artifacts:

```bash
npm run clean
```

---

## Deployment (Cloudflare Pages)

Because **CRUST THRUST** builds to a purely static bundle in `dist/`, it can be deployed directly to [Cloudflare Pages](https://pages.cloudflare.com/):

### Option 1: Git Integration (Recommended)

1. Push this repository to GitHub or GitLab.
2. In the **Cloudflare Dashboard**, go to **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
3. Select your repository and configure the build settings:
   - **Framework preset:** `Vite` (or `None`)
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
4. Click **Save and Deploy**.

### Option 2: Direct Upload

1. Build the project locally:
   ```bash
   npm run build
   ```
2. In the **Cloudflare Dashboard**, go to **Workers & Pages** → **Create** → **Pages** → **Upload assets**.
3. Upload the contents of the generated `dist/` folder and deploy.

> No backend server or environment variables are required for the current client-side build.

---

## Future Improvements

Ideas for expanding the game beyond the current build:

- Endless arcade mode with procedurally chained rooftop districts
- Additional pizza box hazards (rainstorms that accelerate cooling, flying traffic lanes, moving cranes)
- Unlockable courier helmets, jetpack flame trails, and custom pizza boxes
- Local replay ghost or best-time split comparisons per stage
- Optional online leaderboard backed by a lightweight API
- Accessibility options (reduced screen shake, alternate colorblind-safe temperature indicators)

---

## Credits and License

- **License:** No license is currently specified for this repository.
- **Contributors & Assets:** All gameplay visuals and sound effects are procedurally generated in code (Canvas 2D and Web Audio API). Icons are provided by `lucide-react` and typography is loaded from Google Fonts.
