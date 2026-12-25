import { SoundEngine } from './audio.ts'
import { isBoss } from './enemies.ts'
import { enemyColor, palette } from './models.ts'
import { Lobby, type Pad } from './lobby.ts'
import { load, store } from './save.ts'
import { tuning } from './tuning.ts'
import { View } from './view.ts'
import { type GameEvent, type Point, World } from './world.ts'

const element = (id: string) => document.getElementById(id)!
const score = element('score')
const message = element('message')
const reason = element('reason')
const prompt = element('prompt')
const banner = element('banner')
const coins = element('coins')
const bossBar = element('boss')
const bossName = element('boss-name')
const bossHits = element('boss-hits')
const combo = element('combo')
const mute = element('mute')
const vignette = element('vignette')
const popups = element('popups')
const title = element('title')
const bestChip = element('bestChip')
const newBest = element('newBest')
const stats = element('stats')
const statBest = element('statBest')
const statWave = element('statWave')
const statCombo = element('statCombo')

const save = load()
const sound = new SoundEngine(save)
const showMute = () => mute.setAttribute('aria-pressed', String(save.muted))
showMute()
mute.addEventListener('pointerdown', (event) => event.stopPropagation())
mute.addEventListener('click', () => {
  sound.unlock()
  save.muted = !save.muted
  store(save)
  showMute()
})

const labels = element('labels')

const newWorld = () => new World(Math.random, new Lobby(save))
let world = newWorld()
const view = new View(element('game') as HTMLCanvasElement, world)

const resize = () => view.resize(innerWidth, innerHeight)
resize()
addEventListener('resize', resize)

let finger: number | null = null
let fingerX = 0
let fingerY = 0
let deadFor = 0

addEventListener('pointerdown', (event) => {
  sound.unlock()
  if (world.death && deadFor > tuning.restartDelaySeconds) {
    world = newWorld()
    deadFor = 0
    newBest.hidden = true
    finger = null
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
document.addEventListener('visibilitychange', () => document.hidden && sound.pause())

// Writing text costs a layout even when it is unchanged, so only write changes.
function show(target: HTMLElement, text: string) {
  if (target.textContent !== text) target.textContent = text
}
function showStatus() {
  const { boss, death, multiplier } = world
  show(score, String(world.score))
  show(coins, String(save.coins))
  combo.hidden = multiplier === 1
  show(combo, `×${multiplier}`)
  bossBar.hidden = !boss
  if (boss && isBoss(boss.kind)) {
    show(bossName, tuning.bosses[boss.kind].name)
    bossHits.style.transform = `scaleX(${boss.hits / boss.fullHits})`
  }
  vignette.style.opacity = world.danger.toFixed(2)
  sound.setDanger(world.danger)

  showLabels()
  message.hidden = world.started && !death
  if (message.hidden) return
  message.classList.toggle('is-dead', death !== null)
  title.hidden = death !== null
  show(reason, { none: 'Cross the line', enemy: 'You were hit', darkness: 'The dark caught you' }[death ?? 'none'])
  show(prompt, death ? 'Tap to run again' : 'Drag to run. Time moves when you do')
  prompt.classList.toggle('waiting', death !== null && deadFor <= tuning.restartDelaySeconds)
  bestChip.hidden = death !== null || save.best === 0
  show(bestChip, `BEST ${save.best}`)
  stats.hidden = death === null
  show(statBest, String(save.best))
  show(statWave, String(world.waves.wave))
  show(statCombo, `×${world.bestMultiplier}`)
}

function labelOf({ kind, weapon }: Pad): [string, string] {
  if (kind === 'weapon') return [tuning.weapons[weapon].name, String(tuning.weapons[weapon].price)]
  if (kind === 'pod') return ['Mystery pod', String(tuning.pod.price)]
  if (kind === 'gift') return ['Gift', 'Free']
  const runs = save.runs[kind]
  return [tuning.characters[kind].name, runs ? `${runs} left` : '']
}

/** Names and prices that stay on their pads as the floor moves. */
function showLabels() {
  const pads = world.lobby?.pads
  while (labels.childElementCount > (pads?.count ?? 0)) labels.lastElementChild!.remove()
  for (let i = 0; pads && i < pads.count; i++) {
    const label = labels.children[i] ?? labels.appendChild(document.createElement('div'))
    show(label as HTMLElement, labelOf(pads.items[i]).join('\n').trim())
    const { x, y } = view.project(pads.items[i], 0)
    ;(label as HTMLElement).style.transform = `translate(${x * innerWidth}px, ${y * innerHeight}px) translate(-50%, 0)`
  }
}

function announce(title: string, detail: string) {
  banner.replaceChildren(title, Object.assign(document.createElement('small'), { textContent: detail }))
  banner.getAnimations().forEach((animation) => animation.cancel())
  banner.animate({ opacity: [0, 1, 1, 0] }, { duration: 1600, easing: 'linear' })
}

function popUp(at: Point, text: string, color: number) {
  if (popups.childElementCount > 12) return
  const { x, y } = view.project(at, 0.5)
  const popup = Object.assign(document.createElement('div'), { className: 'popup', textContent: text })
  popup.style.left = `${x * 100}%`
  popup.style.top = `${y * 100}%`
  popup.style.color = `#${color.toString(16).padStart(6, '0')}`
  popup.addEventListener('animationend', () => popup.remove())
  popups.append(popup)
}

function handle(event: GameEvent) {
  const { player } = world
  switch (event.type) {
    case 'shoot':
      if (event.bullet === 'gun') view.kick()
      break
    case 'kill':
      if (event.points > 1) popUp(event, `+${event.points}`, enemyColor[event.kind])
      view.addShake(isBoss(event.kind) ? 0.9 : 0.12)
      if (isBoss(event.kind)) view.ring(event, enemyColor[event.kind], 4)
      break
    case 'wave':
      announce(`Wave ${event.wave}`, event.bonus ? `+${event.bonus}` : '')
      break
    case 'boss':
      announce(tuning.bosses[event.boss].name, 'is coming for you')
      break
    case 'coin':
      save.coins++
      store(save)
      break
    case 'weapon':
      store(save)
      announce(tuning.weapons[event.weapon].name, `Level ${world.arsenal.levels[event.weapon]}`)
      view.ring(player, palette.weapon, 1.6)
      break
    case 'poor':
      announce(`${event.price} coins`, `You have ${save.coins}`)
      break
    case 'gift':
      announce(`+${tuning.gift.coins} coins`, 'A free gift')
      store(save)
      break
    case 'character': {
      const { name, weapon } = tuning.characters[event.character]
      announce(name, weapon ? tuning.weapons[weapon].name : '')
      view.ring(player, palette.player, 1.6)
      store(save)
      break
    }
    case 'start':
      store(save)
      break
    case 'shield':
      announce('Shield', 'Takes one hit')
      view.ring(player, palette.player, 1.6)
      break
    case 'shieldBreak':
      announce('Shield broken', '')
      view.addShake(0.7)
      view.ring(player, palette.player, tuning.crates.shieldBlast)
      break
    case 'bomb':
      view.addShake(1)
      view.ring(player, palette.ink, tuning.crates.bombBlast)
      break
    case 'death':
      view.addShake(0.8)
      view.ring(player, event.cause === 'darkness' ? palette.darkness : palette.player, 2.8)
      if (world.score > save.best) {
        save.best = world.score
        store(save)
        newBest.hidden = false
      }
  }
}

let previous = performance.now()
function frame(now: number) {
  const seconds = Math.min((now - previous) / 1000, tuning.maxFrameSeconds)
  previous = now
  if (seconds > 0) {
    world.update(seconds)
    if (world.death) deadFor += seconds
    world.events.forEach(handle)
    sound.play(world.events, world.multiplier)
    world.events.length = 0
    view.render(world, now / 1000, seconds)
    showStatus()
  }
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)

if (import.meta.env.DEV) Object.defineProperty(window, 'world', { get: () => world })
