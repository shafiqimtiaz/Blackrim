import { type WeaponKind, weaponKinds } from './arsenal.ts'
import { startRegion } from './journey.ts'
import { Pool } from './pool.ts'
import { hardOpen, type Save } from './save.ts'
import { tuning } from './tuning.ts'
import { overlaps, type Point, type World } from './world.ts'
import type { WorldKind } from './worlds.ts'

export type CharacterKind = keyof typeof tuning.characters
export const characterKinds = Object.keys(tuning.characters) as CharacterKind[]
const starter: CharacterKind = 'needle'
const podKinds = characterKinds.filter((kind) => kind !== starter)

const padKinds = ['weapon', 'pod', 'gift', 'hard', ...characterKinds] as const
export type Pad = Point & {
  kind: (typeof padKinds)[number]
  weapon: WeaponKind
  /** The player is on it, so it has done its work until they leave and come back. */
  pressed: boolean
}

/** The space before the first line. Flying onto a pad uses it, crossing the line starts the run. */
export class Lobby {
  pads = new Pool<Pad>(24, () => ({ kind: 'pod', weapon: 'twin', pressed: false, x: 0, z: 0 }))
  readonly save: Save
  /** Where the run will start, so that the start area already lies in it. */
  readonly region: WorldKind
  /** How far back the player can go, past the last row of ships. */
  private reachBack = tuning.lobby.reachBack

  constructor(save: Save, random: () => number = Math.random) {
    this.save = save
    this.region = startRegion(save, random)
    const { weaponPads, sideX, firstRowZ, rowSpacing, hardZ } = tuning.lobby
    const offers = [...weaponKinds]
    for (let i = 0; i < weaponPads; i++) {
      const [weapon] = offers.splice(Math.floor(random() * offers.length), 1)
      this.addPad('weapon', -sideX, firstRowZ + i * rowSpacing, weapon)
    }
    this.addPad('pod', sideX, firstRowZ)
    this.addPad('hard', sideX, hardZ)
    if (Date.now() >= save.giftAt) this.addPad('gift', sideX, firstRowZ + rowSpacing)
    this.lineUpCharacters()
  }

  update(world: World) {
    const { player } = world
    const { reachX, pad: size } = tuning.lobby
    player.x = Math.max(-reachX, Math.min(reachX, player.x))
    player.z = Math.min(this.reachBack, player.z)
    world.horizonZ = player.z + tuning.hole.startBehind
    this.pads.filter((pad) => {
      // One size for all, or a pod that changes the player's size would press itself again.
      const pressed = overlaps(player, tuning.player, pad, size)
      const entered = pressed && !pad.pressed
      pad.pressed = pressed
      return !entered || this.use(world, pad)
    })
    if (player.z <= world.waves.lineZ) this.startRun(world)
  }

  /** Returns whether the pad stays. */
  private use(world: World, pad: Pad): boolean {
    const { save } = this
    switch (pad.kind) {
      case 'weapon':
        if (!this.pay(world, tuning.weapons[pad.weapon].price)) return true
        world.arm(pad.weapon)
        return false
      case 'gift':
        save.coins += tuning.gift.coins
        save.giftAt = Date.now() + tuning.gift.everyHours * 3_600_000
        world.events.push({ type: 'gift' })
        return false
      case 'pod': {
        if (!this.pay(world, tuning.pod.price)) return true
        const kind = podKinds[Math.floor(world.random() * podKinds.length)]
        save.runs[kind] = (save.runs[kind] ?? 0) + tuning.pod.runs
        this.lineUpCharacters()
        this.become(world, kind)
        return true
      }
      case 'hard': {
        const locked = !hardOpen(save)
        if (!locked) save.hard = !save.hard
        world.events.push({ type: 'hard', locked })
        return true
      }
      default: {
        // Heading for the line passes through the rows without swapping, so the one walked back to stays.
        const { x, z } = world.velocity
        if (world.character !== pad.kind && !(-z > Math.abs(x))) this.become(world, pad.kind)
        return true
      }
    }
  }

  private pay(world: World, price: number) {
    const enough = this.save.coins >= price
    if (enough) this.save.coins -= price
    else world.events.push({ type: 'poor', price })
    return enough
  }

  private become(world: World, character: CharacterKind) {
    world.character = this.save.character = character
    world.events.push({ type: 'character', character })
  }

  private startRun(world: World) {
    const { save } = this
    const runs = save.runs[world.character]
    if (runs) save.runs[world.character] = runs - 1
    if (runs === 1) save.character = starter
    world.hard = save.hard
    if (world.hard) world.waves.wave = tuning.hard.startWave
    world.wreck = save.wreck && { ...save.wreck }
    save.lastStart = this.region
    world.lobby = null
    world.events.push({ type: 'start' }, { type: 'region', kind: this.region })
  }

  private lineUpCharacters() {
    const { characterSpacing, characterRowSpacing, characterZ, perRow, reachBack } = tuning.lobby
    const ready = characterKinds.filter((kind) => kind === starter || this.save.runs[kind])
    ready.forEach((kind, i) => {
      const row = Math.floor(i / perRow)
      const column = i % perRow
      const x = (column - (Math.min(perRow, ready.length - row * perRow) - 1) / 2) * characterSpacing
      const z = characterZ + row * characterRowSpacing
      const pad = this.pads.find((pad) => pad.kind === kind)
      if (pad) Object.assign(pad, { x, z })
      else this.addPad(kind, x, z)
      this.reachBack = Math.max(reachBack, z + 0.4)
    })
  }

  private addPad(kind: Pad['kind'], x: number, z: number, weapon: WeaponKind = 'twin') {
    Object.assign(this.pads.spawn(), { kind, weapon, x, z, pressed: false })
  }
}
