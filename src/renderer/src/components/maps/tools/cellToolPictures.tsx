/** Small drawings of what each cell tool does, for the Cells family's picture grid. */

const CELL = 'fill-accent/15 stroke-line'
const MARK = 'stroke-accent'

export function SplitCellPicture() {
  return (
    <svg viewBox="0 0 64 40" fill="none" strokeWidth={1.5} strokeLinejoin="round">
      <path d="M14 8 L40 5 L52 18 L44 34 L18 35 L10 20 Z" className={CELL} />
      <path d="M6 30 L58 10" className={MARK} strokeDasharray="3 2" />
      <path d="M32 2 L32 6 M30 4 L34 4" className={MARK} />
    </svg>
  )
}

export function MergeCellsPicture() {
  return (
    <svg viewBox="0 0 64 40" fill="none" strokeWidth={1.5} strokeLinejoin="round">
      <path d="M6 8 L30 6 L32 34 L8 33 Z" className={CELL} />
      <path d="M30 6 L56 9 L58 32 L32 34" className={CELL} />
      <path d="M30 6 L32 34" className="stroke-accent/60" strokeDasharray="2 2" />
      <path d="M24 20 L38 20 M34 16 L38 20 L34 24" className={MARK} />
    </svg>
  )
}

export function MoveBorderPicture() {
  return (
    <svg viewBox="0 0 64 40" fill="none" strokeWidth={1.5} strokeLinejoin="round">
      <path d="M6 6 L28 6 L34 22 L26 34 L6 34 Z" className={CELL} />
      <path d="M28 6 L58 6 L58 34 L26 34 L34 22" className={CELL} />
      <path d="M34 22 L44 18" className={MARK} strokeDasharray="2 2" />
      <circle cx="34" cy="22" r="2.5" className="fill-accent stroke-accent" />
      <circle cx="44" cy="18" r="2" className={MARK} />
    </svg>
  )
}

export function RegenerateCellsPicture() {
  return (
    <svg viewBox="0 0 64 40" fill="none" strokeWidth={1.5} strokeLinejoin="round">
      <path d="M4 4 L22 4 L20 18 L4 20 Z M22 4 L42 4 L40 16 L20 18 M42 4 L60 4 L60 20 L40 16 M4 20 L20 18 L22 36 L4 36 Z M20 18 L40 16 L44 36 L22 36 M40 16 L60 20 L60 36 L44 36" className="stroke-line/70" />
      <rect x="14" y="10" width="34" height="20" className="fill-accent/15 stroke-accent" strokeDasharray="3 2" />
      <path d="M36 15 A6 6 0 1 0 37 24 M36 11 L36 15 L32 15" className={MARK} />
    </svg>
  )
}
