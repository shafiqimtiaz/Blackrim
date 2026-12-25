import { isBoss } from './enemies.ts'
import { detailsOf, OPEN } from './goals.ts'
import { element, write, writeNumber } from './hud.ts'
import { bestOf, rewindRefusal, type Save } from './save.ts'
import { tuning } from './tuning.ts'
import type { World } from './world.ts'

/** What ended it, or how near the end was. */
function reasonOf({ boss, collapse, collapsing, death }: World) {
  if (collapsing) return `You lasted ${Math.floor(collapse)} seconds in the collapse`
  if (boss && isBoss(boss.kind)) return `${tuning.bosses[boss.kind].name} had ${Math.ceil(boss.hits)} hits left`
  return death === 'hole' ? 'The hole has you' : 'You were hit'
}

/** The result at the top and the ways on at the bottom. The middle stays clear for the scene. */
export class GameOver {
  private panel = element('gameover')
  private rewind = element('rewind') as HTMLButtonElement
  private share = element('share') as HTMLButtonElement
  private again = element('again') as HTMLButtonElement
  private goals = element('goals')

  constructor(press: { rewind(): void; share(): Promise<void>; again(): void }) {
    this.goals.replaceChildren(...Array.from({ length: OPEN }, () => {
      const row = document.createElement('li')
      row.append(...['span', 'b', 'i'].map((tag) => document.createElement(tag)))
      return row
    }))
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
  update(world: World, save: Save, deadFor: number, newBest: boolean, replaying: boolean) {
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
    writeNumber(element('finalScore'), world.score)
    element('newBest').hidden = !newBest
    element('finalHard').hidden = !world.hard
    write(element('statBest'), String(bestOf(save, world.hard)))
    write(element('statWave'), String(world.waves.wave))
    write(element('statCombo'), `×${world.bestMultiplier}`)
    write(element('statCharacter'), tuning.characters[world.character].name)
    save.goals.slice(0, OPEN).forEach((goal, i) => {
      const { text, amount, reward } = detailsOf(goal)
      const [name, count, pays] = this.goals.children[i].children
      write(name as HTMLElement, text)
      write(count as HTMLElement, `${goal.count}/${amount}`)
      write(pays as HTMLElement, String(reward))
    })
  }
}
