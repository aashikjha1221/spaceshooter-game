# Orbit run

A vertical space shooter: you fly, the guns fire on their own. Enemies stream
down the screen, gunners shoot back, and the waves get denser as your score
climbs. Three lives.

## Run it locally

From the repository root:

```sh
bun install     # first time only
bun run dev
```

Open the URL Vite prints (normally `http://127.0.0.1:5188/`) and pick Orbit run,
or go straight to:

```
http://127.0.0.1:5188/games/space-shooter/
```

The page imports TypeScript modules, so serve it — do not open the file
directly.

## Controls

| Action | Input |
| --- | --- |
| Fly left / right | Mouse, drag, or `←` `→` (also `A` `D`) |
| Shoot | Automatic — no fire button |
| Launch / resume | `Space`, `Enter`, click or tap |
| Pause / resume | `P` or `Esc` |
| Auto-pause | Switching away from the tab |

Auto-fire is deliberate: it keeps the game playable with one finger on a phone
and removes a second thing to do with the mouse taken over by flying.

## Files

| File | Responsibility |
| --- | --- |
| `index.html` | page shell, HUD (score, wave, lives, best), overlay |
| `style.css` | page styling, portrait canvas capped at `78vh` |
| `logic.ts` | ship, shots, enemies, bullets, waves — DOM-free |
| `game.ts` | rendering, starfield, particles, shake, input, best score |
| `assets/icon.svg` | game icon and page favicon |

## How it works

The playfield is a fixed 480 × 720 logical space, so it works in portrait and
scales down on desktop.

`logic.ts` exports `createState(seed)` and `update(state, dt, controls)`, which
returns events (`'shoot' | 'hit' | 'kill' | 'damage' | 'over'`). It steps only
while `state.status === 'playing'`.

- The ship is clamped to `24 … WIDTH - 24` and sits at `PLAYER_Y`.
- `cooldown` counts down to zero, fires a shot, and resets to `FIRE_DELAY`
  (0.19 s).
- The wave is derived from score (`1 + floor(score / 200)`), and drives both
  spawn rate (`max(0.3, 0.95 - wave * 0.06)`) and enemy speed.
- Two enemy kinds: **drones** (4-sided, 1 hp, 15 px radius) and **gunners**
  (6-sided, 2 hp, 19 px, fires slow shots downward). The chance of a gunner
  rises with the wave, capped at 42%.
- A body collision removes the enemy, awards 5 points and calls `damage()`.
  `damage()` ignores hits during the 1.9 s invulnerability window it grants,
  clears incoming bullets and decrements lives.
- All randomness goes through the seeded LCG on `state.random`, so scattering
  and spawns are reproducible in tests.

`game.ts` owns presentation only: a drifting starfield, a particle burst per
event, screen shake on damage, and the blinking invulnerability flicker.

## Scoring

| Event | Points |
| --- | --- |
| Drone destroyed | 10 |
| Gunner destroyed | 25 |
| Ramming an enemy | 5 |

Best score is stored in `localStorage` under `arcade:shooter:best` and appears
on the hub card.

## Tuning

| Constant | Where | Meaning |
| --- | --- | --- |
| `WIDTH`, `HEIGHT` | `logic.ts` | 480 × 720 portrait playfield |
| `PLAYER_SPEED` | `logic.ts` | 460 px/s with keyboard |
| `FIRE_DELAY` | `logic.ts` | seconds between automatic shots (0.19) |
| `PLAYER_RADIUS` | `logic.ts` | player hit radius (17) |
| `3` | `createState` | starting lives |
| `1.9` | `damage` | invulnerability seconds after a hit |
| `0.19`, `0.06`, `0.3` | `update` | spawn gap timing and floor |

## Tests

`tests/games.test.ts` asserts the auto-fire produces shots once playing:

```sh
bun test tests
```
