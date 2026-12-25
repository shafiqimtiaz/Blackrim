import { appName } from '../capacitor.config.json'
import type { WeaponKind } from './arsenal.ts'
import { bookLabel, makes, openBook } from './book.ts'
import { dares } from './dares.ts'
import { enemyStats, isBoss } from './enemies.ts'
import { wayOf } from './journey.ts'
import type { CharacterKind, Lobby, Pad } from './lobby.ts'
import { regions } from './palette.ts'
import { bestOf, hardOpen, type Save } from './save.ts'
import { tuning } from './tuning.ts'
import type { TwistKind } from './twists.ts'
import type { View } from './view.ts'
import type { Point, World } from './world.ts'

const prizeNames = { shield: 'Shield', hourglass: 'Time crystal', coins: `${tuning.fork.coins} coins` }
/** Pixels: how wide a way's label is, and the highest it goes, under the score. */
const WAY_WIDTH = 120
const WAY_TOP = 124

export const element = (id: string) => document.getElementById(id)!
const still = matchMedia('(prefers-reduced-motion: reduce)')

/** A short swell, for a number that has just changed. */
function kick(target: HTMLElement, size = 1.18) {
  if (still.matches || target.getAnimations().length) return
  target.animate({ scale: [String(size), '1'] }, { duration: 180, easing: 'ease-out' })
}

// Writing to the page costs a layout even when nothing changed, so only write changes.
export function write(target: HTMLElement, text: string) {
  if (target.textContent !== text) target.textContent = text
}

/** The display face has no tabular figures, so every digit gets a cell of its own and the number never jumps. */
export function writeNumber(target: HTMLElement, value: number) {
  const text = String(value)
  if (target.dataset.value === text) return
  target.dataset.value = text
  target.ariaLabel = text
  target.replaceChildren(...[...text].map((digit) => Object.assign(document.createElement('i'), { textContent: digit })))
}

/** Words that drift in, stay a moment and leave. A new one takes its place at once. */
function flash(target: HTMLElement, title: string, detail = '', over = '') {
  target.replaceChildren(
    ...(over ? [Object.assign(document.createElement('em'), { textContent: over })] : []),
    Object.assign(document.createElement('b'), { textContent: title }),
    ...(detail ? [Object.assign(document.createElement('small'), { textContent: detail })] : []),
  )
  target.getAnimations().forEach((animation) => animation.cancel())
  const slide = still.matches ? ['0 0', '0 0', '0 0', '0 0'] : ['-12px 0', '0 0', '0 0', '12px 0']
  target.animate({ opacity: [0, 1, 1, 0], translate: slide, offset: [0, 0.12, 0.85, 1] }, { duration: 1700 })
}

/** A name, and what it does, which only shows while time stands still and there is time to read. */
const explained = ({ name, text }: { name: string; text: string }) => [
  Object.assign(document.createElement('b'), { textContent: name }),
  Object.assign(document.createElement('small'), { className: 'does', textContent: text }),
]

/** Everything on top of the picture while the player is on their feet. */
export class Hud {
  private score = element('score')
  private combo = element('combo')
  private coins = element('coins')
  private coinCount = element('coinCount')
  private best = element('best')
  private hardTag = element('hardTag')
  private wave = element('wave')
  private boss = element('boss')
  private bossName = element('bossName')
  private bossHits = element('bossHits')
  private safe = element('safe')
  private vignette = element('vignette')
  private stopped = element('stopped')
  private stopLeft = element('stopLeft')
  private rush = element('rush')
  private rushLeft = element('rushLeft')
  private gate = element('gate')
  private hint = element('hint')
  private start = element('start')
  private title = element('title')
  private prompt = element('prompt')
  private startBest = element('startBest')
  private labels = element('labels')
  private ways = element('forks')
  private popups = element('popups')
  private breath = element('breath')
  private rung: { count: number; points: number; since: number } | null = null
  private copyLog = element('copyLog')
  private bookButton = element('bookButton')
  private offers = element('offers')
  private banner = element('banner')
  private worldBanner = element('worldBanner')
  private held = element('held')
  private fill = element('fill')
  private save: Save
  private view: View
  private shownScore = 0
  private stretch = -1
  private hinting = false

  constructor(save: Save, view: View) {
    const book = element('book')
    this.bookButton.addEventListener('click', () => openBook(book, save))
    // A drag that scrolls it is no click.
    book.addEventListener('click', () => (book.hidden = true))
    this.save = save
    this.view = view
    write(this.title, appName)
    // The title is sized by its length, so a new name still fits on one line.
    this.title.style.setProperty('--letters', String(appName.length))
  }

  reset() {
    this.shownScore = 0
    this.stretch = -1
    this.hinting = false
    this.popups.replaceChildren()
    this.hush()
    write(this.copyLog, 'Copy run log')
    for (const banner of [this.banner, this.worldBanner]) banner.replaceChildren()
  }

  announce(title: string, detail = '', over = '') {
    flash(this.banner, title, detail, over)
  }

  showHint() {
    this.hinting = true
  }

  /** Rings out a breath over the ship, where it was let out. */
  ring({ x, z, count, points }: Point & { count: number; points: number }) {
    this.hush()
    this.rung = { count, points, since: performance.now() }
    // Clear of the ship and of the clock round it, and above any words already up there.
    const at = this.view.project({ x, z: z - 0.65 }, 0)
    const banner = this.banner.getAnimations().length ? this.banner.getBoundingClientRect().top : Infinity
    this.breath.style.translate =
      `clamp(8px, ${at.x * innerWidth}px - 50%, 100vw - 100% - 8px) calc(${Math.min(at.y * innerHeight, banner)}px - 100%)`
    this.breath.style.setProperty('--count', String(Math.min(count, tuning.breath.most)))
    this.countUp()
    this.breath.animate({ opacity: [0, 1, 1, 0], offset: [0, 0.06, 0.8, 1] }, { duration: tuning.breath.shown * 1000 })
  }

  /** A new drag cuts the tally short. */
  hush() {
    this.breath.getAnimations().forEach((animation) => animation.cancel())
    this.rung = null
  }

  private countUp() {
    if (!this.rung) return
    const { count, points, since } = this.rung
    const { most, tick } = tuning.breath
    const steps = Math.min(count, most)
    const step = still.matches ? steps : Math.min(steps, 1 + Math.floor((performance.now() - since) / 1000 / tick))
    const [total, pays] = this.breath.children as unknown as HTMLElement[]
    write(total, `${Math.round((count * step) / steps)} in one breath`)
    write(pays, `+${Math.round((points * step) / steps)}`)
  }

  popUp(at: Point, text: string, color: string) {
    if (this.popups.childElementCount > 12) return
    const { x, y } = this.view.project(at, 0.5)
    const popup = Object.assign(document.createElement('div'), { className: 'popup', textContent: text })
    popup.style.left = `${x * 100}%`
    popup.style.top = `${y * 100}%`
    popup.style.color = color
    popup.addEventListener('animationend', () => popup.remove())
    this.popups.append(popup)
  }

  update(world: World) {
    const { save } = this
    const { boss, death, lobby, multiplier, stopTravel } = world
    const running = !lobby && !death
    document.body.toggleAttribute('data-still', !world.velocity.x && !world.velocity.z)
    document.body.dataset.place = lobby ? 'lobby' : death ? 'dead' : 'run'

    writeNumber(this.coinCount, save.coins)
    this.coins.ariaLabel = `${save.coins} coins`
    if (world.score > this.shownScore) {
      this.shownScore += Math.ceil((world.score - this.shownScore) / 4)
      kick(this.score, 1.1)
    }
    writeNumber(this.score, this.shownScore)
    this.showHeld(world)
    const tier = `×${multiplier}`
    this.combo.hidden = multiplier === 1 || !running
    if (this.combo.textContent !== tier) {
      this.combo.textContent = tier
      this.combo.dataset.tier = String(multiplier)
      kick(this.combo, 1.6)
    }
    this.fill.hidden = !running || !world.eaten
    const fed = '●'.repeat(world.eaten) + '○'.repeat(tuning.hole.burst.every - world.eaten)
    if (this.fill.textContent !== fed) {
      write(this.fill, fed)
      kick(this.fill, 1.4)
    }
    if (running) {
      const { x, y } = this.view.project({ x: world.player.x, z: world.rimZ + 0.28 }, 0)
      // Never off the bottom of a short screen.
      const down = `min(${y * innerHeight}px, 100vh - env(safe-area-inset-bottom) - 44px)`
      this.combo.style.translate = `calc(${x * innerWidth}px - 50%) calc(${down} - 50%)`
      this.fill.style.translate = `calc(${x * innerWidth}px - 50%) calc(${down} + 15px)`
    }
    const best = bestOf(save, world.hard)
    this.best.hidden = best === 0
    write(this.best, `Best ${best}`)
    this.best.classList.toggle('passed', world.score > best)
    this.hardTag.hidden = !world.hard
    write(this.wave, world.collapsing ? `Collapse ${Math.floor(world.collapse)} s` : `Wave ${world.waves.wave}`)

    this.boss.hidden = !boss
    if (boss && isBoss(boss.kind)) {
      write(this.bossName, tuning.bosses[boss.kind].name)
      this.bossHits.style.scale = `${boss.hits / boss.fullHits} 1`
    }
    const safe = running && world.started && world.safeSeconds > 0
    this.safe.hidden = !safe
    if (safe) write(this.safe, `Safe ${Math.ceil(world.safeSeconds)}`)

    this.vignette.style.opacity = world.danger.toFixed(2)
    this.stopped.hidden = !running || stopTravel <= 0
    if (!this.stopped.hidden) this.stopLeft.style.scale = `${stopTravel / tuning.stop.travel} 1`
    this.rush.hidden = !running || world.rush <= 0 || stopTravel > 0
    if (!this.rush.hidden) this.rushLeft.style.scale = `${world.rush / tuning.gate.seconds} 1`
    if (world.charge < 1) this.hinting = false
    this.hint.hidden = !running || !this.hinting

    this.countUp()
    this.start.hidden = death !== null || world.started
    this.copyLog.hidden = !lobby || save.log.length < tuning.runLog.offeredFrom
    this.bookButton.hidden = !lobby
    write(this.bookButton, bookLabel(save))
    if (!this.start.hidden) {
      this.title.hidden = !lobby
      this.startBest.hidden = !lobby || best === 0
      write(this.startBest, `Best ${best}`)
      write(this.prompt, lobby
        ? 'Drag to fly. Lift and time stops.'
        : `Drag to carry on. Safe for ${tuning.revive.safeSeconds} seconds.`)
      // The first line crosses the screen near the title. The words below it stay clear of it.
      const { x, z } = world.player
      const line = this.view.project({ x, z: z - tuning.waves.firstLineAhead }, 0).y * innerHeight
      this.prompt.style.marginTop = `${Math.max(0, line + 28 - this.title.getBoundingClientRect().bottom)}px`
    }

    const stretch = world.stretchAt(world.player.z)
    if (running && stretch > this.stretch) {
      this.stretch = stretch
      if (world.collapsing) flash(this.worldBanner, 'The collapse', 'How long can you last?')
      else flash(this.worldBanner, regions[world.regionAt(world.player.z)].name)
    }
    this.showLabels(world)
    this.showFork(world)
    this.showGate(world)
    this.showOffers(world)
  }

  /** The power the ship holds, or the two that have fused, and the combos they make. */
  private showHeld({ twists, combos }: World) {
    const key = [...combos, ...twists].join()
    if (this.held.dataset.key === key) return
    this.held.dataset.key = key
    this.held.replaceChildren(
      ...[...combos].flatMap((kind) => explained(tuning.combos[kind])), ...[...twists].flatMap((kind) => explained(tuning.twists[kind])))
    kick(this.held)
  }

  /** What an enemy carries, or the last ship, under it. */
  private showOffers(world: World) {
    const { arsenal, enemies, pickups } = world
    const { offers, view } = this
    let count = 0
    const label = ({ x, z }: Point, below: number, half: WeaponKind | TwistKind, wrecked = false) => {
      const at = view.project({ x, z: z + below }, 0)
      const label = (offers.children[count] ?? offers.appendChild(document.createElement('div'))) as HTMLElement
      count++
      const line = makes(world, half, this.save)
      const level = half in tuning.weapons ? arsenal.levels[half as WeaponKind] : 0
      const how = half in tuning.twists && this.save.steals < tuning.captain.hints
      const key = [half, level, wrecked, how, line?.textContent].join()
      if (label.dataset.key !== key) {
        label.dataset.key = key
        label.replaceChildren(
          ...(half in tuning.twists ? explained(tuning.twists[half as TwistKind])
            : [Object.assign(document.createElement('b'), {
              textContent: tuning.weapons[half as WeaponKind].name + (level ? ` ${level + 1}` : ''),
            })]),
          ...(wrecked ? [Object.assign(document.createElement('small'), { textContent: 'Your last ship' })] : []),
          ...(how ? [Object.assign(document.createElement('span'), { className: 'how', textContent: 'Break it, steal it' })] : []),
          ...(line ? [line] : []))
      }
      label.style.translate = `calc(${at.x * innerWidth}px - 50%) ${at.y * innerHeight}px`
    }
    enemies.each((enemy) => {
      if (enemy.loot) label(enemy, enemyStats[enemy.kind].length / 2 + 0.2, enemy.loot)
    })
    pickups.each((pickup) => {
      // A whole ship is longer than a weapon.
      if (pickup.weapon) label(pickup, pickup.kind === 'wreck' ? 0.45 : 0.26, pickup.weapon, pickup.kind === 'wreck')
    })
    while (offers.childElementCount > count) offers.lastElementChild!.remove()
  }

  /** Where each way leads and what it brings. Above the screen until its marker comes into view. */
  private showFork({ fork, borders, player, death }: World) {
    const { ways, view } = this
    const offered = death ? [] : fork?.ways ?? []
    while (ways.childElementCount > offered.length) ways.lastElementChild!.remove()
    offered.forEach(({ x, region, prize, weapon }, i) => {
      const label = (ways.children[i] ?? ways.appendChild(document.createElement('div'))) as HTMLElement
      const { name } = regions[region]
      const brings = weapon ? tuning.weapons[weapon].name : prizeNames[prize as keyof typeof prizeNames]
      if (label.dataset.key !== name + brings) {
        label.dataset.key = name + brings
        label.replaceChildren(
          Object.assign(document.createElement('b'), { textContent: name }),
          Object.assign(document.createElement('span'), { textContent: brings }))
      }
      // The one the player is headed for.
      label.classList.toggle('near', i === wayOf(fork!, player.x))
      const at = view.project({ x, z: borders[borders.length - 1] + 0.75 }, 0)
      // Each keeps to its own side of the screen, however far off its marker is.
      const half = WAY_WIDTH / 2
      const [least, most] = offered.length < 2 ? [half, innerWidth - half]
        : i ? [innerWidth / 2 + half, innerWidth - half] : [half, innerWidth / 2 - half]
      const left = Math.max(least, Math.min(most, at.x * innerWidth))
      const top = Math.max(WAY_TOP, Math.min(innerHeight - 60, at.y * innerHeight))
      label.style.width = `${WAY_WIDTH}px`
      label.style.translate = `calc(${left}px - 50%) ${top}px`
    })
  }

  /** What the gate is for, under it. */
  private showGate({ gate, death }: World) {
    this.gate.hidden = !gate || death !== null
    if (this.gate.hidden) return
    const at = this.view.project({ x: gate!.x, z: gate!.z + 0.6 }, 0)
    // Held on screen while its gate is still to come.
    const half = WAY_WIDTH / 2
    const left = Math.max(half, Math.min(innerWidth - half, at.x * innerWidth))
    this.gate.style.width = `${WAY_WIDTH}px`
    this.gate.style.translate = `calc(${left}px - 50%) ${Math.max(WAY_TOP, at.y * innerHeight)}px`
  }

  /** Names and prices that stay on their pads as space moves past. */
  private showLabels(world: World) {
    const { labels, view } = this
    const pads = world.lobby?.pads
    while (labels.childElementCount > (pads?.count ?? 0)) labels.lastElementChild!.remove()
    if (!pads) return
    // Only one character says what it does, or the rows fill with words: the one close by, else the player's own.
    // Dares are said by the nearest row that has any left, so that some are on screen from the start.
    let near: CharacterKind = world.character
    let nearest = 1
    for (let i = 0; i < pads.count; i++) {
      const pad = pads.items[i]
      const away = Math.hypot(pad.x - world.player.x, pad.z - world.player.z)
      if (away < nearest && pad.kind in tuning.characters) [near, nearest] = [pad.kind as CharacterKind, away]
    }
    const locked = (kind: Pad['kind']): kind is keyof typeof dares => kind in dares && !this.save.won.includes(kind as CharacterKind)
    let row = Infinity
    pads.each(({ kind, z }) => {
      if (locked(kind) && Math.abs(z - world.player.z) < Math.abs(row - world.player.z)) row = z
    })
    const column = Math.floor(tuning.lobby.characterSpacing * view.cellPixels) - 3
    for (let i = 0; i < pads.count; i++) {
      const pad = pads.items[i]
      const label = (labels.children[i] ?? labels.appendChild(document.createElement('div'))) as HTMLElement
      const character = pad.kind in tuning.characters ? tuning.characters[pad.kind as CharacterKind] : null
      const lines = locked(pad.kind)
        ? [tuning.characters[pad.kind].name, ...(pad.z === row ? [dares[pad.kind].say] : [])]
        : this.linesOf(pad, pad.kind === near, world.lobby!)
      const key = lines.join('|')
      if (label.dataset.key !== key) {
        label.dataset.key = key
        label.replaceChildren(...lines.map((line, row) =>
          Object.assign(document.createElement(row ? 'span' : 'b'), { textContent: line })))
      }
      label.classList.toggle('near', pad.kind === near)
      label.classList.toggle('price', pad.kind === 'weapon')
      label.classList.toggle('locked', locked(pad.kind) || (pad.kind === 'hard' && !hardOpen(this.save)))
      const width = character ? column : 92
      label.style.width = `${width}px`
      const at = view.project({ x: pad.x, z: pad.z + (character ? 0.4 : pad.kind === 'hard' ? 0.16 : 0.24) }, 0)
      // A label at the edge slides in rather than being cut off.
      const centre = at.x * innerWidth
      const inside = Math.max(width / 2, Math.min(innerWidth - width / 2, centre))
      const x = centre > 0 && centre < innerWidth ? inside : centre
      // Nor is one cut off by the bottom while its ship still shows.
      const y = at.y * innerHeight
      // Clear of the buttons at the foot.
      const lowest = innerHeight - label.offsetHeight - 48
      label.style.translate = `calc(${x}px - 50%) ${y < innerHeight + 30 ? Math.min(y, lowest) : y}px`
    }
  }

  /** The name, then what it costs or does. */
  private linesOf({ kind, weapon }: Pad, near: boolean, lobby: Lobby): string[] {
    const { save } = this
    if (kind === 'weapon') return [tuning.weapons[weapon].name, String(tuning.weapons[weapon].price)]
    if (kind === 'gift') return ['Gift', 'Free']
    if (kind === 'twist') return [tuning.twists[lobby.twist].name, 'Free power']
    if (kind === 'hard') {
      const locked = `${tuning.hard.atBest.toLocaleString('en')} best`
      return ['Hard mode', hardOpen(save) ? (save.hard ? 'On' : 'Off') : locked]
    }
    const { name, attack } = tuning.characters[kind]
    return [name, ...(near ? [attack] : [])]
  }
}
