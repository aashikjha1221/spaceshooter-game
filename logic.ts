// Space shooter simulation: player ship, auto-fire, enemy waves, lives.

export const WIDTH = 480
export const HEIGHT = 720
export const PLAYER_RADIUS = 17
export const PLAYER_Y = HEIGHT - 78
export const PLAYER_SPEED = 460
export const FIRE_DELAY = 0.19

export type Shot = { x: number; y: number; vy: number }
export type Bullet = { x: number; y: number; vy: number }
export type EnemyKind = 'drone' | 'gunner'
export type Enemy = {
  baseX: number
  x: number
  y: number
  radius: number
  vy: number
  sway: number
  phase: number
  hp: number
  fireIn: number
  kind: EnemyKind
}

export type Status = 'ready' | 'playing' | 'over'
export type ShooterState = {
  player: { x: number; cooldown: number; invulnerable: number }
  shots: Shot[]
  enemies: Enemy[]
  bullets: Bullet[]
  score: number
  lives: number
  wave: number
  spawnIn: number
  status: Status
  random: number
}

export type ShooterEvent = 'shoot' | 'hit' | 'kill' | 'damage' | 'over'
export type Controls = { pointerX: number | null; direction: -1 | 0 | 1 }

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function random(state: ShooterState): number {
  state.random = (Math.imul(1664525, state.random) + 1013904223) >>> 0
  return state.random / 4294967296
}

export function createState(seed = 1337): ShooterState {
  return {
    player: { x: WIDTH / 2, cooldown: 0.4, invulnerable: 0 },
    shots: [],
    enemies: [],
    bullets: [],
    score: 0,
    lives: 3,
    wave: 1,
    spawnIn: 0.7,
    status: 'ready',
    random: seed >>> 0,
  }
}

function spawnEnemy(state: ShooterState): void {
  const roll = random(state)
  const gunner = roll < Math.min(0.42, 0.08 + state.wave * 0.05)
  const radius = gunner ? 19 : 15
  const baseX = radius + 10 + random(state) * (WIDTH - radius * 2 - 20)
  state.enemies.push({
    baseX,
    x: baseX,
    y: -radius - 8,
    radius,
    vy: 72 + state.wave * 9 + random(state) * 42,
    sway: 22 + random(state) * 46,
    phase: random(state) * Math.PI * 2,
    hp: gunner ? 2 : 1,
    fireIn: 1.1 + random(state) * 1.5,
    kind: gunner ? 'gunner' : 'drone',
  })
}

function damage(state: ShooterState, events: ShooterEvent[]): void {
  const player = state.player
  if (player.invulnerable > 0) return
  state.lives -= 1
  player.invulnerable = 1.9
  state.bullets = []
  events.push('damage')
  if (state.lives <= 0) {
    state.lives = 0
    state.status = 'over'
    events.push('over')
  }
}

export function update(
  state: ShooterState,
  dt: number,
  controls: Controls,
): ShooterEvent[] {
  const events: ShooterEvent[] = []
  if (state.status !== 'playing') return events

  const player = state.player
  if (controls.pointerX !== null) {
    player.x = controls.pointerX
  } else if (controls.direction !== 0) {
    player.x += controls.direction * PLAYER_SPEED * dt
  }
  player.x = clamp(player.x, 24, WIDTH - 24)
  player.invulnerable = Math.max(0, player.invulnerable - dt)

  // Auto-fire keeps the game playable with one finger or one hand.
  player.cooldown -= dt
  if (player.cooldown <= 0) {
    state.shots.push({ x: player.x, y: PLAYER_Y - 26, vy: -720 })
    player.cooldown = FIRE_DELAY
    events.push('shoot')
  }

  for (const shot of state.shots) shot.y += shot.vy * dt
  state.shots = state.shots.filter((shot) => shot.y > -24)

  state.wave = 1 + Math.floor(state.score / 200)
  state.spawnIn -= dt
  if (state.spawnIn <= 0) {
    spawnEnemy(state)
    state.spawnIn = Math.max(0.3, 0.95 - state.wave * 0.06)
  }

  for (const enemy of state.enemies) {
    enemy.phase += dt * 1.5
    enemy.y += enemy.vy * dt
    enemy.x = enemy.baseX + Math.sin(enemy.phase) * enemy.sway
    if (enemy.kind === 'gunner' && enemy.y > 30) {
      enemy.fireIn -= dt
      if (enemy.fireIn <= 0) {
        state.bullets.push({ x: enemy.x, y: enemy.y + enemy.radius, vy: 310 })
        enemy.fireIn = 1.7 + random(state) * 1.5
      }
    }
  }
  state.enemies = state.enemies.filter(
    (enemy) => enemy.y - enemy.radius < HEIGHT + 40,
  )

  for (const bullet of state.bullets) bullet.y += bullet.vy * dt
  state.bullets = state.bullets.filter((bullet) => bullet.y < HEIGHT + 20)

  // Shots versus enemies.
  for (let i = state.shots.length - 1; i >= 0; i--) {
    const shot = state.shots[i]
    for (let j = state.enemies.length - 1; j >= 0; j--) {
      const enemy = state.enemies[j]
      const dx = shot.x - enemy.x
      const dy = shot.y - enemy.y
      if (dx * dx + dy * dy > enemy.radius * enemy.radius) continue
      state.shots.splice(i, 1)
      enemy.hp -= 1
      events.push('hit')
      if (enemy.hp <= 0) {
        state.enemies.splice(j, 1)
        state.score += enemy.kind === 'gunner' ? 25 : 10
        events.push('kill')
      }
      break
    }
  }

  // Body collisions and incoming fire.
  for (let j = state.enemies.length - 1; j >= 0; j--) {
    const enemy = state.enemies[j]
    const dx = enemy.x - player.x
    const dy = enemy.y - PLAYER_Y
    const reach = enemy.radius + PLAYER_RADIUS - 4
    if (dx * dx + dy * dy > reach * reach) continue
    state.enemies.splice(j, 1)
    state.score += 5
    damage(state, events)
  }

  if (player.invulnerable <= 0) {
    for (let i = state.bullets.length - 1; i >= 0; i--) {
      const bullet = state.bullets[i]
      const dx = bullet.x - player.x
      const dy = bullet.y - PLAYER_Y
      if (dx * dx + dy * dy > (PLAYER_RADIUS + 5) ** 2) continue
      state.bullets.splice(i, 1)
      damage(state, events)
      break
    }
  }

  return events
}
