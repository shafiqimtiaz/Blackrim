import { appName } from '../capacitor.config.json'
import { moodOf, SoundEngine } from './audio.ts'
import { joins, Tally } from './dares.ts'
import { enemyStats } from './enemies.ts'
import { Fingers } from './fingers.ts'
import { Flight } from './flight.ts'
import { GameOver } from './gameover.ts'
import { buzz } from './haptics.ts'
import { element, Hud, write } from './hud.ts'
import { enemyColor, palette } from './palette.ts'
import { collectCoin, leaveWreck, load, logRun, payRewind, record, runLines, store } from './save.ts'
import { share } from './share.ts'
import { tuning } from './tuning.ts'
import { View } from './view.ts'
import type { GameEvent } from './world.ts'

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

const copyLog = element('copyLog')
copyLog.addEventListener('click', async () => {
  const text = runLines(save.log)
  const copied = await Promise.resolve()
    .then(() => navigator.clipboard.writeText(text))
    .then(() => true, () => copyByHand(text))
  write(copyLog, copied ? 'Copied' : "Couldn't copy")
})

/** The old way, for where the clipboard is refused. */
function copyByHand(text: string) {
  const field = document.body.appendChild(Object.assign(document.createElement('textarea'), { value: text }))
  field.style.userSelect = 'text'
  field.select()
  const copied = document.execCommand('copy')
  field.remove()
  return copied
}

let flight = new Flight(save)
let tally = new Tally()
const view = new View(element('game') as HTMLCanvasElement, flight.world)
/** Other twists for the open pick. Paid for here, so that the replay doesn't pay again. */
function swap() {
  if (!flight.world.canSwap || save.coins < tuning.twist.swap) return
  save.coins -= tuning.twist.swap
  store(save)
  flight.do((world) => world.swap())
}
const hud = new Hud(save, view, (index) => flight.do((world) => world.choose(index)), swap)

const resize = () => view.resize(innerWidth, innerHeight)
resize()
addEventListener('resize', resize)

const fingers = new Fingers()
let deadFor = 0
/** Seconds this run has been flown. */
let lived = 0
let newBest = false

const steer = () => {
  const { x, y } = fingers.slide()
  const { cellPixels } = view
  if (x || y) flight.do((world) => world.drag(x / cellPixels, y / cellPixels))
}
addEventListener('pointerdown', (event) => {
  sound.unlock()
  // A press on a button or in the book is neither a drag nor a tap.
  if ((event.target as Element).closest('button, #book')) return
  // Not at once: a finger that was still flying would cut it off.
  if (flight.replaying && deadFor > tuning.replay.skipAfter) flight.skip()
  fingers.press(event.pointerId, event.clientX, event.clientY, event.timeStamp)
})
addEventListener('pointermove', (event) => fingers.move(event.pointerId, event.clientX, event.clientY))
const lift = (event: PointerEvent) => {
  // What it slid since the last frame still counts.
  steer()
  if (fingers.lift(event.pointerId, event.timeStamp) && event.type === 'pointerup') flight.do((world) => world.stopTime())
}
addEventListener('pointerup', lift)
addEventListener('pointercancel', lift)
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return
  fingers.clear()
  sound.pause()
})

const gameOver = new GameOver({
  rewind() {
    if (!payRewind(save, flight.world)) return
    flight.revive()
    // The same run goes on, so it is logged when it ends again.
    save.log.pop()
    store(save)
    deadFor = 0
  },
  share: async () => share(await view.snapshot(), flight.world.score, tuning.characters[flight.world.character].name),
  again() {
    const last = save.log.at(-1)
    if (last) last.again = deadFor
    store(save)
    flight = new Flight(save)
    tally = new Tally()
    lived = 0
    deadFor = 0
    newBest = false
    hud.reset()
  },
})

/** What a thing was worth, where it happened. */
function popUp(event: GameEvent) {
  // The small fry only count up in the corner.
  if (event.type === 'kill' && enemyStats[event.kind].points >= 4) {
    hud.popUp(event, `+${event.points}`, `#${enemyColor(event.kind).toString(16).padStart(6, '0')}`)
  }
  if (event.type === 'bait') {
    // What the hole ate may be off the screen, so it is written just above the rim.
    const at = { x: event.x, z: Math.min(event.z, flight.world.rimZ - 0.3) }
    hud.popUp(at, `+${event.points}`, `#${palette.accent.toString(16)}`)
  }
  if (event.type === 'breath') hud.ring(event)
  if (event.type === 'close') hud.popUp(event, `+${event.points}`, `#${palette.accent.toString(16)}`)
}

/** What the page itself says and saves. The view and the sound answer the same events on their own. */
function handle(event: GameEvent) {
  const { world } = flight
  popUp(event)
  switch (event.type) {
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
    case 'combo': {
      const { name, text } = tuning.combos[event.combo]
      const fresh = !save.found.includes(event.combo)
      if (fresh) {
        save.found.push(event.combo)
        store(save)
      }
      hud.announce(name, text, fresh ? 'New combo' : '')
      break
    }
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
    case 'region':
      if (save.regions.includes(event.kind)) break
      save.regions.push(event.kind)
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
    case 'passed':
      save.coins += tuning.wreck.coins
      store(save)
      hud.announce('Past your last ship', `+${tuning.wreck.coins} coins`)
      break
    case 'captain':
      if (save.captainHints >= tuning.captain.hints) break
      save.captainHints++
      store(save)
      hud.announce('Captain ahead', 'Break it and its pack goes too')
      break
    case 'charged':
      if (save.stopHints >= tuning.tap.hints) break
      save.stopHints++
      store(save)
      hud.showHint()
      break
    case 'death':
      newBest = record(save, world.score, world.hard) || newBest
      leaveWreck(save, world, Math.random)
      logRun(save, {
        at: lived, region: world.regionAt(world.player.z), cause: event.cause, picks: world.twists.size,
        score: world.score, again: null,
      })
      store(save)
  }
}

let previous = performance.now()
function frame(now: number) {
  const seconds = Math.min((now - previous) / 1000, tuning.maxFrameSeconds)
  previous = now
  if (seconds > 0) {
    steer()
    const { world } = flight
    if (world.death) deadFor += seconds
    flight.do((world) => world.update(seconds))
    if (world.started && !world.lobby && !world.death) lived += seconds
    world.events.forEach(handle)
    if (!world.death && (world.velocity.x || world.velocity.z)) hud.hush()
    // Dares count on the real world only, and are saved at once.
    for (const ship of tally.update(save, world, world.events, seconds)) {
      store(save)
      const { name, attack } = tuning.characters[ship]
      const twist = joins(ship)
      // What won it often has words of its own, such as a combo's name. They come first.
      setTimeout(() => hud.announce(`${name} is yours`, twist ? `${attack}, and ${twist}` : attack), 1500)
    }
    buzz(world.events)
    // The crash as it happened, then the end of the run once more. That is where the picture stays.
    const again = deadFor > tuning.restartDelaySeconds
    if (again && flight.replaying) {
      flight.play(seconds)
      flight.past.events.forEach(popUp)
    }
    const shown = again ? flight.past : world
    view.show(shown.events, shown)
    sound.play(shown.events)
    sound.setMood(moodOf(shown))
    shown.events = []
    view.render(shown, now / 1000, seconds)
    hud.update(world)
    gameOver.update(world, save, tally, deadFor, newBest, flight.replaying)
  }
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)

if (import.meta.env.DEV) {
  Object.defineProperties(window, { flight: { get: () => flight }, world: { get: () => flight.world }, view: { value: view }, save: { value: save } })
}
