import { tuning } from './tuning.ts'
import { offerTwists, twistPool } from './twists.ts'
import type { Point, World } from './world.ts'
import { worldKinds } from './worlds.ts'

/** A risky gate: flown through, time runs on by itself for a while, and coming out alive brings a pair of twists. */
export type Gate = Point

/** How far the world runs by itself in this long. A Full Stop's stop wins. */
export const rushTravel = ({ rush, stopTravel }: World, seconds: number) =>
  rush > 0 && stopTravel <= 0 ? tuning.gate.pace * seconds : 0

/** Forward cells into the run at which one is due, so far on from here. */
const dueIn = (world: World, [least, most]: number[]) => -world.player.z + least + world.random() * (most - least)

/**
 * Whether there is room here for something to choose: nothing else to weigh up, no boss about, clear of the fork behind,
 * of the boss line ahead and of the last twists.
 */
function fair(world: World) {
  const { borders, player } = world
  const { ahead, pastBorder, beforeBoss } = tuning.gate
  if (world.gate || world.rush > 0 || world.offering || player.z > world.offeredAt - tuning.twist.apart) return false
  // After the last boss comes the collapse.
  if (world.boss || world.waves.coming || world.fork || borders.length >= worldKinds.length) return false
  const border = borders.at(-1)
  if (border !== undefined && player.z > border - pastBorder) return false
  return player.z - ahead >= (border ?? 0) - tuning.region.bossAfter + beforeBoss
}

/** Brings in the twists the score has earned, or the gate that is due, once there is room. */
export function updateOffers(world: World) {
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
  if (!(world.owed || -player.z >= world.gateDue) || !fair(world) || !twistPool(world).length) return
  if (world.owed) {
    world.owed = false
    return offerTwists(world)
  }
  const side = world.random() < 0.5 ? -1 : 1
  world.gate = { x: player.x + side * aside, z: player.z - ahead }
  world.gateDue = dueIn(world, apart)
  world.offeredAt = player.z
}
