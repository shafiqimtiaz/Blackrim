const KEY = 'time-sprint'

/** What outlives a run. */
export const save = { coins: 0, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }

export const store = () => localStorage.setItem(KEY, JSON.stringify(save))
