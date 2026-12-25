const KEY = 'time-sprint'

/** What outlives a run. */
export const save = { coins: 0, best: 0, muted: false, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }

export const store = () => localStorage.setItem(KEY, JSON.stringify(save))
