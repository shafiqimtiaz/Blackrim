import { appName } from '../capacitor.config.json'
import { moodOf, SoundEngine } from './audio.ts'
import { GameOver } from './gameover.ts'
import { buzz } from './haptics.ts'
import { element, Hud } from './hud.ts'
import { Lobby } from './lobby.ts'
import { enemyColor, palette } from './palette.ts'
import { collectCoin, load, record, rewind, store } from './save.ts'
import { share } from './share.ts'
import { tuning } from './tuning.ts'
import { View } from './view.ts'
import { type GameEvent, World } from './world.ts'

document.title = appName
const save = load()
const sound = new SoundEngine(save)
const mute = element('mute')
const showMute = () => mute.setAttribute('aria-pressed', String(save.muted))
showMute()
mute.addEventListener('click', () => {
  save.muted = !save.muted
  store(save)
  showMute()
})

const newWorld = () => new World(Math.random, new Lobby(save))
let world = newWorld()
const view = new View(element('game') as HTMLCanvasElement, world)
const hud = new Hud(save, view)

const resize = () => view.resize(innerWidth, innerHeight)
resize()
addEventListener('resize', resize)

let finger: number | null = null
let fingerX = 0
let fingerY = 0
let deadFor = 0
let newBest = false
/** Where and when each finger came down, to tell a tap from a drag. */
const downs = new Map<number, { x: number; y: number; at: number }>()

addEventListener('pointerdown', (event) => {
  sound.unlock()
  // A press on a button is neither a drag nor a tap.
  if ((event.target as Element).closest('button')) return
  downs.set(event.pointerId, { x: event.clientX, y: event.clientY, at: event.timeStamp })
  if (finger !== null) return
  finger = event.pointerId
  fingerX = event.clientX
  fingerY = event.clientY
})
addEventListener('pointermove', (event) => {
  const down = downs.get(event.pointerId)
  // A dodge that comes back to where it began is no tap.
  if (down && Math.hypot(event.clientX - down.x, event.clientY - down.y) >= tuning.tap.pixels) downs.delete(event.pointerId)
  if (event.pointerId !== finger) return
  world.drag((event.clientX - fingerX) / view.cellPixels, (event.clientY - fingerY) / view.cellPixels)
  fingerX = event.clientX
  fingerY = event.clientY
})
const lift = (event: PointerEvent) => {
  const down = downs.get(event.pointerId)
  downs.delete(event.pointerId)
  if (event.pointerId === finger) finger = null
  if (!down || event.type === 'pointercancel') return
  if (event.timeStamp - down.at <= tuning.tap.seconds * 1000) world.stopTime()
}
addEventListener('pointerup', lift)
addEventListener('pointercancel', lift)
document.addEventListener('visibilitychange', () => document.hidden && sound.pause())

const gameOver = new GameOver({
  rewind() {
    rewind(save, world)
    store(save)
    finger = null
    deadFor = 0
  },
  share: async () => share(await view.snapshot(), world.score, tuning.characters[world.character].name),
  again() {
    world = newWorld()
    finger = null
    deadFor = 0
    newBest = false
    hud.reset()
  },
})

/** What the page itself says and saves. The view and the sound answer the same events on their own. */
function handle(event: GameEvent) {
  switch (event.type) {
    case 'kill':
      if (event.points > 1) {
        hud.popUp(event, `+${event.points}`, `#${enemyColor(event.kind).toString(16).padStart(6, '0')}`)
      }
      break
    case 'close':
      hud.popUp(event, 'Close', `#${palette.accent.toString(16)}`)
      break
    case 'wave':
      hud.announce(`Wave ${event.wave}`, event.bonus ? `+${event.bonus}` : '')
      break
    case 'boss':
      hud.announce(tuning.bosses[event.boss].name, 'is coming for you')
      break
    case 'coin':
      collectCoin(save, world.hard)
      store(save)
      break
    case 'weapon':
      store(save)
      hud.announce(tuning.weapons[event.weapon].name, `Level ${world.arsenal.levels[event.weapon]}`)
      break
    case 'poor':
      hud.announce(`${event.price} coins`, `You have ${save.coins}`)
      break
    case 'gift':
      hud.announce(`+${tuning.gift.coins} coins`, 'A free gift')
      store(save)
      break
    case 'character': {
      const { name, attack } = tuning.characters[event.character]
      hud.announce(name, attack)
      store(save)
      break
    }
    case 'hard':
      if (event.locked) hud.announce('Locked', `Reach a best of ${tuning.hard.atBest.toLocaleString('en')}`)
      else hud.announce(save.hard ? 'Hard mode on' : 'Hard mode off', save.hard ? 'Coins count double' : '')
      store(save)
      break
    case 'start':
      store(save)
      break
    case 'shield':
      hud.announce('Shield', 'Takes one hit')
      break
    case 'shieldBreak':
      hud.announce('Shield broken')
      break
    case 'hourglass':
      hud.announce('Echo', 'Your past self fights along')
      break
    case 'charged':
      if (save.stopHints >= tuning.tap.hints) break
      save.stopHints++
      store(save)
      hud.showHint()
      break
    case 'death':
      newBest = record(save, world.score, world.hard) || newBest
      store(save)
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
    view.show(world.events, world)
    sound.play(world.events, world.multiplier)
    buzz(world.events)
    sound.setMood(moodOf(world))
    world.events.length = 0
    view.render(world, now / 1000, seconds)
    hud.update(world)
    gameOver.update(world, save, deadFor, newBest)
  }
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)

if (import.meta.env.DEV) {
  Object.defineProperties(window, { world: { get: () => world }, view: { value: view }, save: { value: save } })
}
