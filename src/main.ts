import { appName } from '../capacitor.config.json'
import { moodOf, SoundEngine } from './audio.ts'
import { Tally } from './dares.ts'
import { enemyStats } from './enemies.ts'
import { Fingers } from './fingers.ts'
import { Flight } from './flight.ts'
import { GameOver } from './gameover.ts'
import { buzz } from './haptics.ts'
import { element, Hud, write } from './hud.ts'
import { enemyColor, palette } from './palette.ts'
import { collectCoin, leaveWreck, load, logRun, noteKiller, payRewind, record, runLines, store } from './save.ts'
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
const hud = new Hud(save, view)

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

const orange = `#${palette.accent.toString(16)}`

/** Where to say what the ship has become, clear of it and of the clock round it. */
function overNose() {
  const { player, size } = flight.world
  return { x: player.x, z: player.z - size.length / 2 - 0.5 }
}

/** What a thing was worth, where it happened. */
function popUp(event: GameEvent) {
  // The small fry only count up in the corner.
  if (event.type === 'kill' && enemyStats[event.kind].points >= 4) {
    hud.popUp(event, `+${event.points}`, `#${enemyColor(event.kind).toString(16).padStart(6, '0')}`)
  }
  if (event.type === 'bait') {
    // What the hole ate may be off the screen, so it is written just above the rim.
    const at = { x: event.x, z: Math.min(event.z, flight.world.rimZ - 0.3) }
    hud.popUp(at, `+${event.points}`, orange)
  }
  if (event.type === 'heat') hud.popUp(overNose(), tuning.heat.names[event.level - 1], orange)
  if (event.type === 'close') hud.popUp(event, `+${event.points}`, orange)
  // Clear of what the kill was worth.
  if (event.type === 'revenge') hud.popUp({ x: event.x, z: event.z - 0.35 }, 'Revenge', orange)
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
      hud.popUp(event, tuning.weapons[event.weapon].name, orange)
      // The coins it may have cost.
      store(save)
      break
    case 'evolve':
      hud.popUp(overNose(), tuning.evolve[event.part].names[event.level - 1], orange)
      break
    case 'twist':
      hud.popUp(event, tuning.twists[event.twist].name, orange)
      if (world.lobby || save.steals >= tuning.captain.hints) break
      save.steals++
      store(save)
      break
    case 'combo': {
      const { name, text } = tuning.combos[event.combo]
      const fresh = !save.found.includes(event.combo)
      if (fresh) {
        save.found.push(event.combo)
        store(save)
      }
      if (fresh) hud.announce(name, text, 'New combo')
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
    case 'passed':
      save.coins += tuning.wreck.coins
      store(save)
      hud.popUp(world.player, `Past your last ship +${tuning.wreck.coins}`, orange)
      break
    case 'charged':
      if (save.stopHints >= tuning.tap.hints) break
      save.stopHints++
      store(save)
      hud.showHint()
      break
    case 'revenge':
      // Not one named since this run began, by a death that was rewound.
      if (save.rival?.kind !== world.rival?.kind) break
      save.rival = null
      store(save)
      break
    case 'death':
      newBest = record(save, world.score, world.hard) || newBest
      leaveWreck(save, world, Math.random)
      if (event.by) noteKiller(save, event.by, world)
      logRun(save, {
        at: lived, region: world.regionAt(world.player.z), cause: event.cause, score: world.score, again: null,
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
    // Dares count on the real world only, and are saved at once. The results tell of a ship won.
    if (tally.update(save, world, world.events, seconds).length) store(save)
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
