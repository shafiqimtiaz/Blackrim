import { isBoss } from './enemies.ts'
import type { Save } from './save.ts'
import type { GameEvent } from './world.ts'

type Rule = {
  say(amount: number): string
  /** How many it takes, the first time and each time after. The last one comes round again. */
  amounts: number[]
  /** What an event counts for. */
  worth(event: GameEvent): number
  /** The best of any one run counts, not the sum of all. */
  best?: true
}

const rules = {
  kills: { say: (n) => `Break ${n} enemies`, amounts: [40, 120, 300], worth: ({ type }) => +(type === 'kill') },
  close: { say: (n) => `Skim past ${n} dangers`, amounts: [10, 30, 80], worth: ({ type }) => +(type === 'close') },
  waves: { say: (n) => `Reach wave ${n}`, amounts: [5, 9, 14], worth: (event) => (event.type === 'wave' ? event.wave : 0), best: true },
  captains: { say: (n) => `Break ${n} captains`, amounts: [3, 8, 20], worth: ({ type }) => +(type === 'rout') },
  stops: { say: (n) => `Stop time ${n} times`, amounts: [2, 6, 15], worth: ({ type }) => +(type === 'stop') },
  bosses: {
    say: (n) => (n === 1 ? 'Beat a boss' : `Beat ${n} bosses`), amounts: [1, 3, 8],
    worth: (event) => +(event.type === 'kill' && isBoss(event.kind)),
  },
  coins: { say: (n) => `Collect ${n} coins`, amounts: [30, 100, 250], worth: ({ type }) => +(type === 'coin') },
} satisfies Record<string, Rule>
export type GoalKind = keyof typeof rules
const goalKinds = Object.keys(rules) as GoalKind[]
export type Goal = { kind: GoalKind; count: number; level: number }

/** This many are open at a time: the first in the list. */
export const OPEN = 3
const REWARDS = [20, 40, 80]
export const newGoals = (): Goal[] => goalKinds.map((kind) => ({ kind, count: 0, level: 0 }))

/** What a goal says, how many it takes, and what it pays. */
export function detailsOf({ kind, level }: Goal) {
  const { say, amounts } = rules[kind]
  const step = Math.min(level, amounts.length - 1)
  return { text: say(amounts[step]), amount: amounts[step], reward: REWARDS[step] }
}

/** Counts an event towards the open goals. One that is reached pays, and goes to the back of the list a step harder. */
export function countTowards(save: Save, event: GameEvent) {
  const reached = save.goals.slice(0, OPEN).filter((goal) => {
    const { worth, best }: Rule = rules[goal.kind]
    goal.count = best ? Math.max(goal.count, worth(event)) : goal.count + worth(event)
    return goal.count >= detailsOf(goal).amount
  })
  return reached.map((goal) => {
    const details = detailsOf(goal)
    save.coins += details.reward
    save.goals.splice(save.goals.indexOf(goal), 1)
    save.goals.push({ ...goal, count: 0, level: goal.level + 1 })
    return details
  })
}
