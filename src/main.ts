import { SoundEngine } from './audio.ts'
import { tuning } from './tuning.ts'
import { crateColorHex, View } from './view.ts'
import { World, type SimEvent } from './world.ts'

const BEST_KEY = 'time-sprint:best'

const element = (id: string) => document.getElementById(id)!
const scoreEl = element('score')
const distEl = element('dist')
const comboEl = element('combo')
const weaponBar = element('weaponBar')
const weaponLabel = element('weaponLabel')
const weaponFill = element('weaponFill')
const muteBtn = element('mute')
const popupsEl = element('popups')
const message = element('message')
const titleEl = element('title')
const reason = element('reason')
const prompt = element('prompt')
const bestChip = element('bestChip')
const statsEl = element('stats')
const newBestEl = element('newBest')
const statBest = element('statBest')
const statDist = element('statDist')
const statCombo = element('statCombo')

const ICON_SOUND_ON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a9.5 9.5 0 0 1 0 14"/></svg>'
const ICON_SOUND_OFF =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="22" y1="9" x2="16" y2="15"/><line x1="16" y1="9" x2="22" y2="15"/></svg>'

const sound = new SoundEngine()
function syncMuteIcon() {
  const muted = sound.isMuted()
  muteBtn.innerHTML = muted ? ICON_SOUND_OFF : ICON_SOUND_ON
  muteBtn.setAttribute('aria-pressed', String(muted))
}
syncMuteIcon()
muteBtn.addEventListener('pointerdown', (event) => {
  event.stopPropagation()
})
muteBtn.addEventListener('click', (event) => {
  event.stopPropagation()
  sound.unlock()
  sound.toggleMute()
  syncMuteIcon()
})

let bestScore = 0
try {
  bestScore = Number(localStorage.getItem(BEST_KEY)) || 0
} catch {
  bestScore = 0
}
function saveBest(value: number) {
  bestScore = value
  try {
    localStorage.setItem(BEST_KEY, String(bestScore))
  } catch {
    // Ignore storage errors inside restricted WebViews.
  }
}

let world = new World()
let isNewBest = false
let lastScore = -1
let scoreBumpTimer = 0
const view = new View(element('game') as HTMLCanvasElement, world)

const resize = () => view.resize(innerWidth, innerHeight)
resize()
addEventListener('resize', resize)

let finger: number | null = null
let fingerX = 0
let fingerY = 0
let deadFor = 0

addEventListener('pointerdown', (event) => {
  if (event.target instanceof Element && event.target.closest('#mute')) return
  sound.unlock()
  if (world.death && deadFor > tuning.restartDelaySeconds) {
    world = new World()
    deadFor = 0
    isNewBest = false
    lastScore = -1
    popupsEl.textContent = ''
    finger = event.pointerId
    fingerX = event.clientX
    fingerY = event.clientY
    return
  }
  if (finger !== null) return
  finger = event.pointerId
  fingerX = event.clientX
  fingerY = event.clientY
})
addEventListener('pointermove', (event) => {
  if (event.pointerId !== finger) return
  world.drag((event.clientX - fingerX) / view.cellPixels, (event.clientY - fingerY) / view.cellPixels)
  fingerX = event.clientX
  fingerY = event.clientY
})
const lift = (event: PointerEvent) => {
  if (event.pointerId === finger) finger = null
}
addEventListener('pointerup', lift)
addEventListener('pointercancel', lift)

function spawnPopup(x: number, y: number, z: number, text: string, color: string, big = false) {
  if (popupsEl.childElementCount > 18) return
  const pos = view.project(x, y, z)
  const el = document.createElement('div')
  el.className = big ? 'popup big' : 'popup'
  el.textContent = text
  el.style.left = `${pos.x}px`
  el.style.top = `${pos.y}px`
  el.style.color = color
  popupsEl.appendChild(el)
  el.addEventListener('animationend', () => el.remove(), { once: true })
}

function handleEvents(events: SimEvent[]) {
  for (const ev of events) {
    if (ev.type === 'shoot') {
      sound.shoot(ev.weapon)
      view.triggerMuzzle(ev.weapon === 'pierce' ? 0x9ef0ff : ev.weapon === 'normal' ? 0xfff8dc : crateColorHex[ev.weapon])
    } else if (ev.type === 'hit') {
      sound.hit(ev.heavy)
      if (ev.heavy) view.addShake(0.08)
    } else if (ev.type === 'kill') {
      sound.kill(ev.combo, ev.kind === 'boss')
      if (ev.kind === 'boss') {
        view.addShake(0.42)
        view.triggerRing(ev.x, ev.z, 0xf2b134, 4.2, 0.55)
        spawnPopup(ev.x, 0.9, ev.z, `BOSS +${ev.points}`, '#b92e3b', true)
      } else if (ev.kind === 'tank') {
        view.addShake(0.18)
        spawnPopup(ev.x, 0.55, ev.z, `+${ev.points}`, '#6b4d7c')
      } else {
        view.addShake(0.07)
        if (ev.points > 1 || ev.combo % 4 === 0) {
          const color = ev.kind === 'flanker' ? '#d97706' : ev.kind === 'shooter' ? '#d9386b' : '#f0603f'
          spawnPopup(ev.x, 0.5, ev.z, `+${ev.points}`, color)
        }
      }
    } else if (ev.type === 'enemyShoot') {
      sound.enemyShoot()
    } else if (ev.type === 'pickup') {
      sound.pickup(ev.kind)
      const hex = `#${crateColorHex[ev.kind].toString(16).padStart(6, '0')}`
      view.triggerRing(ev.x, ev.z, crateColorHex[ev.kind], 2.1, 0.34)
      const label =
        ev.kind === 'bomb' ? 'BOOM!' :
        ev.kind === 'shield' ? 'SHIELD!' :
        world.weapon === ev.kind && world.weaponTier >= 2 ? `${ev.kind.toUpperCase()} II!` :
        `${ev.kind.toUpperCase()}!`
      spawnPopup(ev.x, 0.72, ev.z, label, hex, true)
    } else if (ev.type === 'shieldBreak') {
      sound.shieldBreak()
      view.addShake(0.32)
      view.triggerRing(ev.x, ev.z, 0x22b573, tuning.player.shieldBlastRadius + 0.6, 0.42)
      spawnPopup(ev.x, 0.75, ev.z, 'SHIELD BREAK', '#22b573', true)
    } else if (ev.type === 'bomb') {
      sound.bomb()
      view.addShake(0.45)
      view.triggerRing(ev.x, ev.z, 0xf59e0b, tuning.crate.bombRadius, 0.52)
    } else if (ev.type === 'bossSpawn') {
      sound.bossSpawn()
      view.addShake(0.22)
      spawnPopup(ev.x, 0.9, ev.z + 1, 'BOSS!', '#b92e3b', true)
    } else if (ev.type === 'death') {
      sound.death(ev.cause)
      view.addShake(0.38)
      view.triggerRing(ev.x, ev.z, ev.cause === 'darkness' ? 0x202d37 : 0x13848e, 2.8, 0.5)
      if (world.score > bestScore) {
        saveBest(world.score)
        isNewBest = true
      }
    }
  }
}

// Writing text costs a layout even when unchanged, so only write changes.
function show(target: HTMLElement, text: string) {
  if (target.textContent !== text) target.textContent = text
}

function showStatus(dt: number) {
  show(scoreEl, String(world.score))
  show(distEl, world.started ? `${world.distance}m` : '')

  if (world.score !== lastScore) {
    lastScore = world.score
    if (world.score > 0) {
      scoreBumpTimer = 0.11
      scoreEl.classList.add('bump')
    } else {
      scoreEl.classList.remove('bump')
    }
  } else if (scoreBumpTimer > 0) {
    scoreBumpTimer -= dt
    if (scoreBumpTimer <= 0) scoreEl.classList.remove('bump')
  }

  const mult = world.comboMultiplier
  const showCombo = world.started && !world.death && mult > 1
  comboEl.classList.toggle('hidden', !showCombo)
  if (showCombo) show(comboEl, `×${mult}`)

  const activeWeapon = world.weapon
  const hasWeapon = world.started && !world.death && activeWeapon !== 'normal'
  weaponBar.classList.toggle('hidden', !hasWeapon)
  if (activeWeapon !== 'normal' && hasWeapon) {
    const color = `#${crateColorHex[activeWeapon].toString(16).padStart(6, '0')}`
    const name = world.weaponTier >= 2 ? `${activeWeapon.toUpperCase()} II` : activeWeapon.toUpperCase()
    show(weaponLabel, name)
    weaponLabel.style.color = color
    weaponFill.style.background = color
    const pct = Math.max(0, Math.min(100, (world.weaponFuel / tuning.crate.weaponFuelTravel) * 100))
    weaponFill.style.width = `${pct.toFixed(1)}%`
  }

  const danger = world.started && !world.death ? world.darknessDanger : 0
  document.documentElement.style.setProperty('--danger', danger.toFixed(3))
  sound.setDarknessTension(danger)

  message.hidden = world.started && !world.death
  if (message.hidden) return

  const dead = Boolean(world.death)
  message.classList.toggle('is-dead', dead)
  titleEl.hidden = dead
  show(
    reason,
    { none: 'Drag to run', enemy: 'You were hit', darkness: 'The dark caught you' }[world.death ?? 'none'],
  )
  show(prompt, dead ? 'Tap to run again' : 'Time moves when you do')
  prompt.classList.toggle('waiting', dead && deadFor <= tuning.restartDelaySeconds)

  bestChip.hidden = dead || bestScore <= 0
  if (!bestChip.hidden) show(bestChip, `BEST ${bestScore}`)

  statsEl.hidden = !dead
  if (dead) {
    show(statBest, String(Math.max(bestScore, world.score)))
    statDist.parentElement!.hidden = false
    statCombo.parentElement!.hidden = false
    show(statDist, `${world.distance}m`)
    show(statCombo, `×${Math.max(1, Math.min(tuning.combo.maxMultiplier, 1 + Math.floor(world.maxCombo / tuning.combo.killsPerTier)))}`)
  }
  newBestEl.hidden = !(dead && isNewBest)
}

let previous = performance.now()
function frame(now: number) {
  const seconds = Math.min((now - previous) / 1000, tuning.maxFrameSeconds)
  previous = now
  if (seconds > 0) {
    world.update(seconds)
    if (world.death) deadFor += seconds
    handleEvents(world.drainEvents())
    view.render(world, now / 1000, seconds)
    showStatus(seconds)
  }
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)

if (import.meta.env.DEV) Object.defineProperty(window, 'world', { get: () => world })
