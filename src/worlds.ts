/** The regions of space. A run flies each once, in a route of its own. */
export const worldKinds = ['drift', 'belt', 'nebula', 'graveyard', 'hive', 'rim'] as const
export type WorldKind = (typeof worldKinds)[number]
