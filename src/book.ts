import { type ComboKind, comboKinds, completes } from './combos.ts'
import type { Save } from './save.ts'
import { tuning } from './tuning.ts'
import type { World } from './world.ts'

// What the page shows of combos: their marks, the line on what would make one, and the book of them.

/** Each combo's mark: simple polygons in a box 24 across. */
const marks: Record<ComboKind, string> = {
  minelayer: 'M9 3 15 9 9 15 3 9ZM17 12 21 16 17 20 13 16ZM8 17 10 19 8 21 6 19Z',
  pins: 'M7 3 10 12 9 20H5L4 12ZM17 4 22 11 19 19 15 18 14 10ZM11 8 14 7 13 11Z',
  darkMoon: 'M8 2H16L22 8V16L16 22H8L2 16V8ZM9 7 7 9V15L9 17H15L17 15V9L15 7Z',
  pressGang: 'M7 4 11 14H3ZM17 4 21 14H13ZM12 12 16 22H8Z',
  comet: 'M16 3 21 8 19 14 14 16 8 10 10 5ZM7 12 9 14 3 21ZM11 16 13 17 9 22ZM5 8 7 10 2 13Z',
  spatBack: 'M2 17 7 21H17L22 17 17 18H7ZM12 2 16 9H8ZM5 8 8 14H3ZM19 8 21 14H16Z',
  fishery: 'M3 12 10 6 17 12 10 18ZM16 12 22 7V17ZM7 10 9 12 7 14 5 12Z',
  bigBreath: 'M3 10 7 12 3 14ZM9 7 15 12 9 17ZM16 3 23 12 16 21 18 12Z',
}

const element = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}) =>
  Object.assign(document.createElement(tag), props)

function mark(kind: ComboKind, className: string) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('class', className)
  svg.setAttribute('aria-hidden', 'true')
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  path.setAttribute('d', marks[kind])
  path.setAttribute('fill-rule', 'evenodd')
  svg.append(path)
  return svg
}

/** The line under a twist or a weapon that would make a combo, or nothing. Its name is told once it has been found. */
export function makes(world: World, half: string, save: Save): HTMLElement | null {
  const kind = completes(world, half)
  if (!kind) return null
  const line = element('em', { className: 'makes' })
  const found = save.found.includes(kind)
  if (!found) line.append(mark(kind, 'unknown'))
  line.append(`Makes ${found ? tuning.combos[kind].name : '???'}`)
  return line
}

const halfName = (half: string) => ({ ...tuning.twists, ...tuning.weapons })[half as 'pup' | 'mine'].name

function entry(kind: ComboKind, found: boolean) {
  const { name, text, halves: [first, second] } = tuning.combos[kind]
  const item = element('li', { className: found ? 'found' : '' })
  const words = element('div')
  words.append(
    element('b', { textContent: found ? name : '???' }),
    ...(found ? [element('span', { textContent: text })] : []),
    element('small', { textContent: `${halfName(first)} + ${found ? halfName(second) : '???'}` }),
  )
  item.append(mark(kind, found ? '' : 'unknown'), words)
  return item
}

/** A plain panel over the start screen, shut with a tap. */
export function openBook(panel: HTMLElement, { found }: Save) {
  panel.querySelector('ul')!.replaceChildren(...comboKinds.map((kind) => entry(kind, found.includes(kind))))
  panel.hidden = false
  panel.scrollTop = 0
}

export const bookLabel = ({ found }: Save) => `Combos ${found.length}/${comboKinds.length}`
