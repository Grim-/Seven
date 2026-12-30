export interface GridBox {
  key: string
  left: number
  top: number
  width: number
}

const nearest = (boxes: GridBox[], x: number): GridBox | undefined =>
  boxes.reduce<GridBox | undefined>((best, b) => (!best || Math.abs(b.left + b.width / 2 - x) < Math.abs(best.left + best.width / 2 - x) ? b : best), undefined)

/** The item in the row above or below, closest to straight up or down. Works from where things are, so any layout does. */
export function stepRow(boxes: GridBox[], from: string, down: boolean): string | null {
  const at = boxes.find((b) => b.key === from)
  if (!at) return null
  const beyond = boxes.filter((b) => (down ? b.top > at.top + 1 : b.top < at.top - 1))
  if (!beyond.length) return null
  const row = down ? Math.min(...beyond.map((b) => b.top)) : Math.max(...beyond.map((b) => b.top))
  return nearest(beyond.filter((b) => Math.abs(b.top - row) <= 1), at.left + at.width / 2)?.key ?? null
}
