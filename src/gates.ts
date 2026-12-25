import { tuning } from './tuning.ts'
import { twistPool } from './twists.ts'
import type { Point, World } from './world.ts'
import { worldKinds } from './worlds.ts'

/** A risky gate: flown through, time runs on by itself for a while, and coming out alive pays a pick. */
export type Gate = Point

/** How far the world runs by itself in this long. A Full Stop's stop wins. */
export const rushTravel = ({ rush, stopTravel }: World, seconds: number) =>
  rush > 0 && stopTravel <= 0 ? tuning.gate.pace * seconds : 0

/** Forward cells into the run at which one is due, so far on from here. */
const dueIn = (world: World, [least, most]: number[]) => -world.player.z + least + world.random() * (most - least)

/** Whether one may drift in here: no boss about, clear of the fork behind and of the boss line ahead. */
function fair(world: World) {
  const { borders, player } = world
  const { ahead, pastBorder, beforeBoss } = tuning.gate
  // After the last boss comes the collapse.
  if (world.boss || world.waves.coming || world.fork || borders.length >= worldKinds.length) return false
  const border = borders.at(-1)
  if (border !== undefined && player.z > border - pastBorder) return false
  return player.z - ahead >= (border ?? 0) - tuning.region.bossAfter + beforeBoss
}

export function updateGate(world: World) {
  const { gate, player } = world
  const { width, depth, seconds, first, apart, aside, ahead } = tuning.gate
  if (gate) {
    if (Math.abs(player.x - gate.x) < width / 2 && Math.abs(player.z - gate.z) < depth / 2) {
      world.gate = null
      world.rush = seconds
      world.events.push({ type: 'gate' })
    } else if (gate.z > world.rimZ || world.boss || world.waves.coming) world.gate = null
    return
  }
  world.gateDue ??= dueIn(world, first)
  // With every twist held there is nothing to win.
  if (world.rush > 0 || -player.z < world.gateDue || !fair(world) || !twistPool(world).length) return
  const side = world.random() < 0.5 ? -1 : 1
  world.gate = { x: player.x + side * aside, z: player.z - ahead }
  world.gateDue = dueIn(world, apart)
}
