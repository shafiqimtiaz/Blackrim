export class Pool<T> {
  readonly items: T[]
  count = 0

  constructor(capacity: number, create: () => T) {
    this.items = Array.from({ length: capacity }, create)
  }

  /** The caller must set every field. A full pool reuses its last item. */
  spawn(): T {
    if (this.count < this.items.length) this.count++
    return this.items[this.count - 1]
  }

  /** Calls `keep` on each live item and frees those it returns false for. */
  filter(keep: (item: T) => boolean) {
    for (let i = this.count - 1; i >= 0; i--) {
      const item = this.items[i]
      if (keep(item)) continue
      this.count--
      this.items[i] = this.items[this.count]
      this.items[this.count] = item
    }
  }

  some(test: (item: T) => boolean): boolean {
    for (let i = 0; i < this.count; i++) if (test(this.items[i])) return true
    return false
  }
}
