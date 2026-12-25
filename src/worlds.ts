/** The regions of space, in the order a run goes through them. */
export const worldKinds = ['drift', 'belt', 'nebula', 'graveyard', 'hive', 'rim'] as const
export type WorldKind = (typeof worldKinds)[number]
