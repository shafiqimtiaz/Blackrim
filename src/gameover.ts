import { Color } from 'three'
import { dares, joins, type Tally } from './dares.ts'
import { isBoss } from './enemies.ts'
import { element, write, writeNumber } from './hud.ts'
import type { CharacterKind } from './lobby.ts'
import { shipModels } from './models/ships.ts'
import { bestOf, byWins, type Rival, rewindRefusal, type Save } from './save.ts'
import { tuning } from './tuning.ts'
import type { World } from './world.ts'

/** What ended it, or how near the end was. */
function reasonOf({ boss, collapse, collapsing, death }: World) {
  if (collapsing) return `You lasted ${Math.floor(collapse)} seconds in the collapse`
  if (boss && isBoss(boss.kind)) return `${tuning.bosses[boss.kind].name} had ${Math.ceil(boss.hits)} hits left`
  return death === 'hole' ? 'The hole has you' : 'You were hit'
}

/** Who is waiting, for the next run. */
function waitingFor({ kind, wins }: Rival) {
  const name = isBoss(kind) ? tuning.bosses[kind].name : `The ${tuning.rival.names[kind]}`
  return `${name} that got you waits, ${byWins(tuning.rival.bounty, wins)} coins on its head`
}

/**
 * A ship seen from above as it is flown, nose up, drawn from its own model. Its outline is one dark shape: stroked
 * first and then filled over, so no seam between its parts shows. A won one is painted, lowest faces first.
 */
function drawShip(kind: CharacterKind, won: boolean) {
  const { geometry } = shipModels[kind]()
  const at = geometry.getAttribute('position')
  const paint = geometry.getAttribute('color')
  const color = new Color()
  const faces = Array.from({ length: at.count / 3 }, (_, face) => {
    const corners = [0, 1, 2].map((i) => face * 3 + i)
    // Models face +z and are flown the other way round, up the screen.
    const path = `M${corners.map((i) => `${(-at.getX(i)).toFixed(3)} ${(-at.getZ(i)).toFixed(3)}`).join('L')}Z`
    return { path, height: Math.max(...corners.map((i) => at.getY(i))), style: color.fromBufferAttribute(paint, face * 3).getStyle() }
  })
  geometry.dispose()
  if (won) return faces.sort((a, b) => a.height - b.height).map(({ path, style }) => `<path fill="${style}" d="${path}"/>`).join('')
  const all = faces.map(({ path }) => path).join('')
  // Each face by itself, or faces wound the other way would cut holes.
  return `<path d="${all}"/>${faces.map(({ path }) => `<path stroke="none" d="${path}"/>`).join('')}`
}

/** The result at the top and the ways on at the bottom. The middle stays clear for the scene. */
export class GameOver {
  private panel = element('gameover')
  private rewind = element('rewind') as HTMLButtonElement
  private share = element('share') as HTMLButtonElement
  private again = element('again') as HTMLButtonElement
  private quarry = element('quarry')
  private drawn = ''

  constructor(press: { rewind(): void; share(): Promise<void>; again(): void }) {
    element('rewindPrice').textContent = String(tuning.revive.price)
    this.rewind.addEventListener('click', press.rewind)
    this.again.addEventListener('click', press.again)
    this.share.addEventListener('click', async () => {
      this.share.disabled = true
      write(element('shareFailed'), '')
      await press.share().catch(() => write(element('shareFailed'), "Couldn't share the picture"))
      this.share.disabled = false
    })
  }

  /** Called every frame. Buttons stay dead for a moment, so a finger still dragging can't press one. */
  update(world: World, save: Save, tally: Tally, deadFor: number, newBest: boolean, replaying: boolean) {
    const { death } = world
    this.panel.hidden = death === null
    if (!death) return
    const waiting = deadFor <= tuning.restartDelaySeconds
    const refusal = rewindRefusal(save, world)
    this.panel.classList.toggle('waiting', waiting)
    // The replay has the screen to itself but for the score and the ways on.
    this.panel.classList.toggle('replaying', replaying)
    this.again.disabled = waiting
    this.rewind.disabled = waiting || refusal !== ''
    write(element('rewindWhy'), refusal)
    write(element('reason'), reasonOf(world))
    element('rival').hidden = !save.rival
    if (save.rival) write(element('rival'), waitingFor(save.rival))
    writeNumber(element('finalScore'), world.score)
    element('newBest').hidden = !newBest
    element('finalHard').hidden = !world.hard
    write(element('statBest'), String(bestOf(save, world.hard)))
    write(element('statWave'), String(world.waves.wave))
    write(element('statStreak'), String(world.bestHeat))
    write(element('statCharacter'), tuning.characters[world.character].name)
    this.showQuarry(save, tally)
  }

  private showQuarry(save: Save, tally: Tally) {
    const kind = tally.nearest(save)
    this.quarry.hidden = !kind
    if (!kind) return
    const won = save.won.includes(kind)
    const { name, attack } = tuning.characters[kind]
    const { say, goal } = dares[kind]
    write(element('quarryName'), won ? `Yours: ${name}` : name)
    // Something done once has no half way.
    const far = goal > 1 ? ` · ${Math.min(goal, Math.floor(tally.best[kind] ?? 0))} of ${goal}` : ''
    write(element('quarryDare'), won ? [attack, joins(kind)].filter(Boolean).join(', and ') : say + far)
    this.quarry.classList.toggle('won', won)
    const key = `${kind}${won}`
    if (this.drawn === key) return
    this.drawn = key
    element('quarryShip').innerHTML = drawShip(kind, won)
  }
}
