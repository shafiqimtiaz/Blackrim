import { element, write, writeNumber } from './hud.ts'
import { bestOf, rewindRefusal, type Save } from './save.ts'
import { tuning } from './tuning.ts'
import type { World } from './world.ts'

/** The result at the top and the ways on at the bottom. The middle stays clear for the scene. */
export class GameOver {
  private panel = element('gameover')
  private rewind = element('rewind') as HTMLButtonElement
  private share = element('share') as HTMLButtonElement
  private again = element('again') as HTMLButtonElement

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
  update(world: World, save: Save, deadFor: number, newBest: boolean) {
    const { death } = world
    this.panel.hidden = death === null
    if (!death) return
    const waiting = deadFor <= tuning.restartDelaySeconds
    const refusal = rewindRefusal(save, world)
    this.panel.classList.toggle('waiting', waiting)
    this.again.disabled = waiting
    this.rewind.disabled = waiting || refusal !== ''
    write(element('rewindWhy'), refusal)
    write(element('reason'), { enemy: 'You were hit', darkness: 'The dark caught you' }[death])
    writeNumber(element('finalScore'), world.score)
    element('newBest').hidden = !newBest
    element('finalHard').hidden = !world.hard
    write(element('statBest'), String(bestOf(save, world.hard)))
    write(element('statWave'), String(world.waves.wave))
    write(element('statCombo'), `×${world.bestMultiplier}`)
    write(element('statCharacter'), tuning.characters[world.character].name)
  }
}
