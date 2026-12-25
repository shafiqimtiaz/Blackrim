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
    for (let i = this.count - 1; i >= 0; i--) if (!keep(this.items[i])) this.free(i)
  }

  each(visit: (item: T) => void) {
    for (let i = 0; i < this.count; i++) visit(this.items[i])
  }

  remove(item: T) {
    const i = this.items.indexOf(item)
    if (i >= 0 && i < this.count) this.free(i)
  }

  find(test: (item: T) => boolean): T | undefined {
    for (let i = 0; i < this.count; i++) if (test(this.items[i])) return this.items[i]
  }

  some(test: (item: T) => boolean): boolean {
    return this.find(test) !== undefined
  }

  private free(i: number) {
    const item = this.items[i]
    this.count--
    this.items[i] = this.items[this.count]
    this.items[this.count] = item
  }
}
