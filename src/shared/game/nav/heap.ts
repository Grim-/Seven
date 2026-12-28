/** Items (numbers) waiting to be searched, lowest score first; an item may be in it more than once, the later copies skipped. */
export class Heap {
  private items: number[] = []
  private scores: number[] = []

  get size(): number {
    return this.items.length
  }

  push(i: number, score: number): void {
    const a = this.items
    const s = this.scores
    a.push(i)
    s.push(score)
    let at = a.length - 1
    while (at > 0) {
      const up = (at - 1) >> 1
      if (s[up] <= s[at]) break
      ;[a[up], a[at]] = [a[at], a[up]]
      ;[s[up], s[at]] = [s[at], s[up]]
      at = up
    }
  }

  pop(): number {
    const a = this.items
    const s = this.scores
    const top = a[0]
    const last = a.pop()!
    const lastScore = s.pop()!
    if (a.length) {
      a[0] = last
      s[0] = lastScore
      let at = 0
      for (;;) {
        const l = at * 2 + 1
        const r = l + 1
        let low = at
        if (l < a.length && s[l] < s[low]) low = l
        if (r < a.length && s[r] < s[low]) low = r
        if (low === at) break
        ;[a[low], a[at]] = [a[at], a[low]]
        ;[s[low], s[at]] = [s[at], s[low]]
        at = low
      }
    }
    return top
  }
}
