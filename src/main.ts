import { isBoss } from './enemies.ts'
import { save, store } from './save.ts'
import { tuning } from './tuning.ts'
import { View } from './view.ts'
import { World } from './world.ts'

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

let world = new World()
const view = new View(element('game') as HTMLCanvasElement, world)

const resize = () => view.resize(innerWidth, innerHeight)
resize()
addEventListener('resize', resize)

let finger: number | null = null
let fingerX = 0
let fingerY = 0
let deadFor = 0

addEventListener('pointerdown', (event) => {
  if (world.death && deadFor > tuning.restartDelaySeconds) {
    world = new World()
    deadFor = 0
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

// Writing text costs a layout even when it is unchanged, so only write changes.
function show(target: HTMLElement, text: string) {
  if (target.textContent !== text) target.textContent = text
}
function showStatus() {
  show(score, String(world.score))
  show(coins, String(save.coins))
  const { boss } = world
  bossBar.hidden = !boss
  if (boss && isBoss(boss.kind)) {
    show(bossName, tuning.bosses[boss.kind].name)
    bossHits.style.transform = `scaleX(${boss.hits / boss.fullHits})`
  }
  message.hidden = world.started && !world.death
  if (message.hidden) return
  show(reason, { none: 'Drag to run', enemy: 'You were hit', darkness: 'The dark caught you' }[world.death ?? 'none'])
  show(prompt, world.death ? 'Tap to run again' : 'Time moves when you do')
}

function announce(title: string, detail: string) {
  banner.replaceChildren(title, Object.assign(document.createElement('small'), { textContent: detail }))
  banner.getAnimations().forEach((animation) => animation.cancel())
  banner.animate({ opacity: [0, 1, 1, 0] }, { duration: 1600, easing: 'linear' })
}
function handleEvents() {
  for (const event of world.events) {
    if (event.type === 'wave') announce(`Wave ${event.wave}`, event.bonus ? `+${event.bonus}` : '')
    if (event.type === 'boss') announce(tuning.bosses[event.boss].name, 'is coming for you')
    if (event.type === 'weapon') announce(tuning.weapons[event.weapon].name, `Level ${world.arsenal.levels[event.weapon]}`)
    if (event.type === 'coin') {
      save.coins++
      store()
    }
  }
  world.events.length = 0
}

let previous = performance.now()
function frame(now: number) {
  const seconds = Math.min((now - previous) / 1000, tuning.maxFrameSeconds)
  previous = now
  if (seconds > 0) {
    world.update(seconds)
    if (world.death) deadFor += seconds
    view.render(world, now / 1000)
    showStatus()
    handleEvents()
  }
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)

if (import.meta.env.DEV) Object.defineProperty(window, 'world', { get: () => world })
