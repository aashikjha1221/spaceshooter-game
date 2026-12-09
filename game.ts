import {
  HEIGHT,
  PLAYER_RADIUS,
  PLAYER_Y,
  WIDTH,
  createState,
  update,
  type ShooterState,
} from './logic'

const BEST_KEY = 'arcade:shooter:best'

const canvas = document.getElementById('game') as HTMLCanvasElement
const ctx = canvas.getContext('2d')!
const scoreEl = document.getElementById('score') as HTMLElement
const bestEl = document.getElementById('best') as HTMLElement
const livesEl = document.getElementById('lives') as HTMLElement
const waveEl = document.getElementById('wave') as HTMLElement
const overlay = document.getElementById('overlay') as HTMLElement
const overlayTitle = document.getElementById('overlay-title') as HTMLElement
const overlayText = document.getElementById('overlay-text') as HTMLElement
const startButton = document.getElementById('start') as HTMLButtonElement

type Star = { x: number; y: number; z: number }
type Particle = { x: number; y: number; vx: number; vy: number; life: number; color: string; size: number }
type Mode = 'ready' | 'playing' | 'paused' | 'over'

let state: ShooterState = createState()
let mode: Mode = 'ready'
let best = readBest()
let pointerX: number | null = null
let particles: Particle[] = []
let shake = 0
let lastFrame = performance.now()
let stars: Star[] = []

bestEl.textContent = String(best)

function readBest(): number {
  try {
    return Math.max(0, Number(localStorage.getItem(BEST_KEY)) || 0)
  } catch {
    return 0
  }
}

function writeBest(value: number): void {
  try {
    localStorage.setItem(BEST_KEY, String(value))
  } catch {
    /* ignore */
  }
}

function seedStars(): void {
  stars = []
  for (let i = 0; i < 110; i++) {
    stars.push({
      x: Math.random() * WIDTH,
      y: Math.random() * HEIGHT,
      z: 0.25 + Math.random() * 0.9,
    })
  }
}

function fit(): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  canvas.width = WIDTH * dpr
  canvas.height = HEIGHT * dpr
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
}

function syncHud(): void {
  scoreEl.textContent = String(state.score)
  waveEl.textContent = String(state.wave)
  livesEl.textContent = '♥'.repeat(state.lives) || '—'
}

function showOverlay(title: string, text: string, button: string): void {
  overlayTitle.textContent = title
  overlayText.textContent = text
  startButton.textContent = button
  overlay.classList.remove('hidden')
}

function hideOverlay(): void {
  overlay.classList.add('hidden')
}

function reset(): void {
  state = createState((Date.now() ^ 0x5f3759df) >>> 0)
  particles = []
  mode = 'ready'
  syncHud()
  showOverlay(
    'Orbit run',
    'Drag, move the mouse or use the arrow keys to fly. Guns fire on their own — survive as long as you can.',
    'Launch',
  )
}

function start(): void {
  if (mode === 'over') {
    reset()
    return
  }
  if (mode === 'paused') {
    mode = 'playing'
    hideOverlay()
    lastFrame = performance.now()
    return
  }
  state.status = 'playing'
  state.player.cooldown = 0
  mode = 'playing'
  hideOverlay()
}

function pause(): void {
  if (mode !== 'playing') return
  mode = 'paused'
  state.status = 'ready'
  showOverlay('Paused', 'The stars can wait. Press P to continue.', 'Resume')
}

function gameOver(): void {
  mode = 'over'
  if (state.score > best) {
    best = state.score
    writeBest(best)
    bestEl.textContent = String(best)
    showOverlay('Game over', `Score ${state.score} · wave ${state.wave}. Best: ${best}.`, 'Fly again')
  } else {
    showOverlay('Game over', `Score ${state.score} · wave ${state.wave}. Best: ${best}.`, 'Fly again')
  }
}

function burst(x: number, y: number, color: string, count = 12): void {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2
    const speed = 40 + Math.random() * 240
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0.45 + Math.random() * 0.4,
      color,
      size: 1.5 + Math.random() * 2.5,
    })
  }
}

function pointerToCanvas(event: PointerEvent): number {
  const rect = canvas.getBoundingClientRect()
  return ((event.clientX - rect.left) / rect.width) * WIDTH
}

canvas.addEventListener('pointermove', (event) => {
  pointerX = pointerToCanvas(event)
})
canvas.addEventListener('pointerdown', (event) => {
  pointerX = pointerToCanvas(event)
  if (mode === 'ready' || mode === 'over') start()
})

const held = new Set<string>()
window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase()
  if (key === ' ' || key === 'enter') {
    event.preventDefault()
    start()
    return
  }
  if (key === 'p' || key === 'escape') {
    event.preventDefault()
    if (mode === 'playing') pause()
    else if (mode === 'paused') start()
    return
  }
  if (key === 'arrowleft' || key === 'a') {
    event.preventDefault()
    pointerX = null
    held.add('left')
  }
  if (key === 'arrowright' || key === 'd') {
    event.preventDefault()
    pointerX = null
    held.add('right')
  }
})
window.addEventListener('keyup', (event) => {
  const key = event.key.toLowerCase()
  if (key === 'arrowleft' || key === 'a') held.delete('left')
  if (key === 'arrowright' || key === 'd') held.delete('right')
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause()
})
startButton.addEventListener('click', start)

function drawStars(dt: number): void {
  for (const star of stars) {
    star.y += (30 + star.z * 150) * dt
    if (star.y > HEIGHT) {
      star.y = -4
      star.x = Math.random() * WIDTH
    }
    ctx.globalAlpha = 0.25 + star.z * 0.6
    ctx.fillStyle = '#cfe6ff'
    ctx.fillRect(star.x, star.y, 1 + star.z, 1 + star.z)
  }
  ctx.globalAlpha = 1
}

function drawShip(): void {
  const { x } = state.player
  const blinking =
    state.player.invulnerable > 0 &&
    Math.floor(state.player.invulnerable * 10) % 2 === 0
  ctx.save()
  ctx.translate(x, PLAYER_Y)
  if (blinking) ctx.globalAlpha = 0.3

  // Thrust flame.
  ctx.fillStyle = 'rgba(255, 170, 90, 0.85)'
  ctx.beginPath()
  ctx.moveTo(-6, 16)
  ctx.lineTo(0, 20 + Math.random() * 12)
  ctx.lineTo(6, 16)
  ctx.closePath()
  ctx.fill()

  ctx.shadowColor = 'rgba(130, 200, 255, 0.8)'
  ctx.shadowBlur = 18
  ctx.fillStyle = '#dff1ff'
  ctx.beginPath()
  ctx.moveTo(0, -PLAYER_RADIUS - 4)
  ctx.lineTo(PLAYER_RADIUS * 0.85, PLAYER_RADIUS * 0.7)
  ctx.lineTo(0, PLAYER_RADIUS * 0.35)
  ctx.lineTo(-PLAYER_RADIUS * 0.85, PLAYER_RADIUS * 0.7)
  ctx.closePath()
  ctx.fill()
  ctx.shadowBlur = 0

  ctx.fillStyle = '#4aa8ff'
  ctx.beginPath()
  ctx.moveTo(0, -PLAYER_RADIUS * 0.55)
  ctx.lineTo(PLAYER_RADIUS * 0.35, PLAYER_RADIUS * 0.3)
  ctx.lineTo(-PLAYER_RADIUS * 0.35, PLAYER_RADIUS * 0.3)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

function drawEnemy(enemy: ShooterState['enemies'][number]): void {
  const gunner = enemy.kind === 'gunner'
  ctx.save()
  ctx.translate(enemy.x, enemy.y)
  ctx.rotate(Math.sin(enemy.phase) * 0.18)
  ctx.shadowColor = gunner ? 'rgba(255, 120, 170, 0.9)' : 'rgba(180, 140, 255, 0.8)'
  ctx.shadowBlur = 16
  ctx.fillStyle = gunner ? '#ff7aa8' : '#b98cff'
  ctx.beginPath()
  const sides = gunner ? 6 : 4
  for (let i = 0; i < sides; i++) {
    const angle = (i / sides) * Math.PI * 2 - Math.PI / 2
    const px = Math.cos(angle) * enemy.radius
    const py = Math.sin(angle) * enemy.radius
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
  ctx.fill()
  ctx.shadowBlur = 0
  ctx.fillStyle = 'rgba(10, 8, 22, 0.85)'
  ctx.beginPath()
  ctx.arc(0, 0, enemy.radius * 0.32, 0, Math.PI * 2)
  ctx.fill()
  if (gunner && enemy.hp > 1) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)'
    ctx.lineWidth = 1.6
    ctx.beginPath()
    ctx.arc(0, 0, enemy.radius + 3, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.restore()
}

function draw(): void {
  const sky = ctx.createLinearGradient(0, 0, 0, HEIGHT)
  sky.addColorStop(0, '#0a0a1f')
  sky.addColorStop(0.55, '#0b1026')
  sky.addColorStop(1, '#05060f')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, WIDTH, HEIGHT)

  for (const shot of state.shots) {
    ctx.fillStyle = '#aef7ff'
    ctx.shadowColor = 'rgba(120, 235, 255, 0.9)'
    ctx.shadowBlur = 12
    ctx.fillRect(shot.x - 2, shot.y - 12, 4, 14)
    ctx.shadowBlur = 0
  }

  for (const bullet of state.bullets) {
    ctx.fillStyle = '#ff9db4'
    ctx.beginPath()
    ctx.arc(bullet.x, bullet.y, 4, 0, Math.PI * 2)
    ctx.fill()
  }

  for (const enemy of state.enemies) drawEnemy(enemy)

  for (const particle of particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, particle.life * 2))
    ctx.fillStyle = particle.color
    ctx.fillRect(particle.x, particle.y, particle.size, particle.size)
  }
  ctx.globalAlpha = 1

  drawShip()
}

function frame(now: number): void {
  const dt = Math.min(0.05, (now - lastFrame) / 1000)
  lastFrame = now

  if (mode === 'playing') {
    const events = update(state, dt, {
      pointerX,
      direction: held.has('left') ? -1 : held.has('right') ? 1 : 0,
    })
    for (const event of events) {
      if (event === 'kill') {
        burst(state.player.x, PLAYER_Y - 120, '#ffd0e0', 8)
      } else if (event === 'hit') {
        burst(state.player.x, PLAYER_Y - 160, '#ffe9a8', 5)
      } else if (event === 'damage') {
        shake = 12
        burst(state.player.x, PLAYER_Y, '#9fd8ff', 16)
      } else if (event === 'over') {
        gameOver()
      }
    }
    if (mode === 'playing') syncHud()
  }

  for (const particle of particles) {
    particle.x += particle.vx * dt
    particle.y += particle.vy * dt
    particle.life -= dt
  }
  particles = particles.filter((particle) => particle.life > 0)
  shake = Math.max(0, shake - dt * 40)

  ctx.save()
  ctx.translate(0, 0)
  if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake)
  draw()
  ctx.restore()

  // Stars sit above the world so the whole scene feels like it drifts.
  ctx.save()
  if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake)
  drawStars(dt)
  ctx.restore()

  requestAnimationFrame(frame)
}

seedStars()
fit()
window.addEventListener('resize', () => {
  fit()
  seedStars()
})
reset()
requestAnimationFrame(frame)
