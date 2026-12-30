/** Small drawings of what the map tools do, for their families' picture grids. */

const GROUND = 'stroke-line/60'
const MARK = 'stroke-accent'
const FILL = 'fill-accent/20 stroke-accent'

function TileGrid() {
  return <path d="M4 8 H60 M4 20 H60 M4 32 H60 M12 4 V36 M26 4 V36 M40 4 V36 M54 4 V36" className={GROUND} strokeWidth={1} />
}

export function PaintPicture() {
  return (
    <svg viewBox="0 0 64 40" fill="none" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <TileGrid />
      <path d="M6 30 C16 14, 30 32, 42 16" className="stroke-accent/40" strokeWidth={9} />
      <path d="M42 16 L52 6 L56 10 L46 20 Z" className={FILL} />
    </svg>
  )
}

export function CollisionPicture() {
  return (
    <svg viewBox="0 0 64 40" fill="none" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <TileGrid />
      <path d="M12 8 H40 V32 H12 Z" className="fill-alert/25 stroke-alert" />
      <path d="M12 8 L40 32 M26 8 L40 20 M12 20 L26 32" className="stroke-alert/60" strokeWidth={1} />
      <path d="M44 16 L54 6 L58 10 L48 20 Z" className={FILL} />
    </svg>
  )
}

export function ErasePicture() {
  return (
    <svg viewBox="0 0 64 40" fill="none" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <rect x="4" y="6" width="56" height="28" className="fill-accent/20 stroke-line/60" />
      <path d="M8 30 C18 16, 30 30, 40 18" className="stroke-panel" strokeWidth={9} />
      <path d="M40 18 L48 10 L56 18 L48 26 Z" className={FILL} />
    </svg>
  )
}

export function PropPicture() {
  return (
    <svg viewBox="0 0 64 40" fill="none" strokeWidth={1.5} strokeLinejoin="round">
      <TileGrid />
      <rect x="26" y="20" width="14" height="12" className="fill-accent/10 stroke-accent/60" strokeDasharray="2 2" />
      <path d="M26 14 L33 10 L40 14 L40 24 L33 28 L26 24 Z M26 14 L33 18 L40 14 M33 18 V28" className={FILL} />
    </svg>
  )
}

export function SpawnerPicture() {
  return (
    <svg viewBox="0 0 64 40" fill="none" strokeWidth={1.5} strokeLinejoin="round">
      <TileGrid />
      <circle cx="32" cy="20" r="13" className={MARK} strokeDasharray="3 2" />
      <circle cx="32" cy="18" r="5" className={FILL} />
      <path d="M29 23 V26 M32 23 V26 M35 23 V26" className={MARK} />
    </svg>
  )
}

export function GeneratePicture() {
  return (
    <svg viewBox="0 0 64 40" fill="none" strokeWidth={1.5} strokeLinejoin="round">
      <rect x="4" y="4" width="56" height="32" className="stroke-line/60" />
      <path d="M14 26 C12 16, 24 10, 32 14 C40 10, 50 18, 46 26 C42 33, 18 33, 14 26 Z" className={FILL} />
      <path d="M50 6 L52 11 L57 12 L52 13 L50 18 L48 13 L43 12 L48 11 Z" className="fill-accent stroke-accent" strokeWidth={1} />
    </svg>
  )
}

export function CharacterPicture() {
  return (
    <svg viewBox="0 0 64 40" fill="none" strokeWidth={1.5} strokeLinejoin="round">
      <ellipse cx="32" cy="34" rx="12" ry="3" className={GROUND} />
      <circle cx="32" cy="11" r="5" className={FILL} />
      <path d="M23 32 C23 22, 41 22, 41 32" className={FILL} />
    </svg>
  )
}

export function StampPicture() {
  const figure = (x: number, y: number) => (
    <g key={`${x}.${y}`}>
      <circle cx={x} cy={y} r="3.5" className={FILL} />
      <path d={`M${x - 6} ${y + 12} C${x - 6} ${y + 5}, ${x + 6} ${y + 5}, ${x + 6} ${y + 12}`} className={FILL} />
    </g>
  )
  return (
    <svg viewBox="0 0 64 40" fill="none" strokeWidth={1.5} strokeLinejoin="round">
      <circle cx="32" cy="22" r="16" className={GROUND} strokeDasharray="3 2" />
      {[figure(22, 14), figure(40, 12), figure(32, 22)]}
    </svg>
  )
}

export function PlacePicture() {
  return (
    <svg viewBox="0 0 64 40" fill="none" strokeWidth={1.5} strokeLinejoin="round">
      <path d="M4 34 L18 24 L30 30 L44 20 L60 28" className={GROUND} />
      <path d="M32 34 C24 24, 22 20, 22 14 A10 10 0 0 1 42 14 C42 20, 40 24, 32 34 Z" className={FILL} />
      <circle cx="32" cy="14" r="3.5" className={MARK} />
    </svg>
  )
}

export function RegionPicture() {
  return (
    <svg viewBox="0 0 64 40" fill="none" strokeWidth={1.5} strokeLinejoin="round">
      <path d="M4 6 L22 4 L20 20 L4 22 Z M22 4 L44 6 L40 18 L20 20 M44 6 L60 8 L58 24 L40 18 M4 22 L20 20 L24 36 L4 36 Z M20 20 L40 18 L42 36 L24 36 M40 18 L58 24 L60 36 L42 36" className={GROUND} />
      <path d="M22 4 L44 6 L40 18 L58 24 L60 36 L42 36 L40 18 L20 20 Z" className={FILL} />
    </svg>
  )
}

export function LinkPicture() {
  return (
    <svg viewBox="0 0 64 40" fill="none" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <rect x="4" y="8" width="16" height="12" className="fill-accent/10 stroke-line" />
      <rect x="44" y="20" width="16" height="12" className="fill-accent/10 stroke-line" />
      <path d="M20 14 C34 14, 30 26, 44 26" className={MARK} />
      <circle cx="20" cy="14" r="2" className="fill-accent stroke-accent" />
      <circle cx="44" cy="26" r="2" className="fill-accent stroke-accent" />
    </svg>
  )
}

export function TriggerPicture() {
  return (
    <svg viewBox="0 0 64 40" fill="none" strokeWidth={1.5} strokeLinejoin="round">
      <TileGrid />
      <rect x="14" y="8" width="36" height="24" className="fill-accent/10 stroke-accent" strokeDasharray="3 2" />
      <path d="M34 11 L26 22 L32 22 L30 30 L38 18 L32 18 Z" className="fill-accent stroke-accent" strokeWidth={1} />
    </svg>
  )
}

export function BrushModePicture() {
  return (
    <svg viewBox="0 0 64 40" fill="none" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <TileGrid />
      <path d="M8 30 C18 12, 30 34, 46 14" className="stroke-accent/50" strokeWidth={8} />
      <circle cx="46" cy="14" r="5" className={FILL} />
    </svg>
  )
}

export function RectModePicture() {
  return (
    <svg viewBox="0 0 64 40" fill="none" strokeWidth={1.5} strokeLinejoin="round">
      <TileGrid />
      <rect x="12" y="8" width="34" height="22" className={FILL} />
      <path d="M46 30 L54 36" className={MARK} />
    </svg>
  )
}

export function HollowRectModePicture() {
  return (
    <svg viewBox="0 0 64 40" fill="none" strokeWidth={1.5} strokeLinejoin="round">
      <TileGrid />
      <path fillRule="evenodd" d="M10 6 H50 V32 H10 Z M18 13 H42 V25 H18 Z" className={FILL} />
    </svg>
  )
}

export function EllipseModePicture() {
  return (
    <svg viewBox="0 0 64 40" fill="none" strokeWidth={1.5}>
      <TileGrid />
      <ellipse cx="32" cy="20" rx="20" ry="12" className={FILL} />
    </svg>
  )
}

export function HollowEllipseModePicture() {
  return (
    <svg viewBox="0 0 64 40" fill="none" strokeWidth={1.5}>
      <TileGrid />
      <path
        fillRule="evenodd"
        d="M11 20 A21 13 0 1 0 53 20 A21 13 0 1 0 11 20 Z M19 20 A13 7 0 1 0 45 20 A13 7 0 1 0 19 20 Z"
        className={FILL}
      />
    </svg>
  )
}

export function LassoModePicture() {
  return (
    <svg viewBox="0 0 64 40" fill="none" strokeWidth={1.5} strokeLinejoin="round">
      <TileGrid />
      <path d="M12 24 C10 10, 26 6, 36 12 C48 18, 54 10, 52 24 C50 34, 20 36, 12 24 Z" className={FILL} strokeDasharray="3 2" />
      <circle cx="12" cy="24" r="2.5" className="fill-accent stroke-accent" />
    </svg>
  )
}

export function ReplaceModePicture() {
  return (
    <svg viewBox="0 0 64 40" fill="none" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <TileGrid />
      <rect x="10" y="8" width="16" height="24" className="fill-warn/20 stroke-warn/70" />
      <rect x="38" y="8" width="16" height="24" className={FILL} />
      <path d="M27 16 H37 M34 13 L37 16 L34 19 M37 24 H27 M30 21 L27 24 L30 27" className={MARK} />
    </svg>
  )
}

export function LineScatterPicture() {
  return (
    <svg viewBox="0 0 64 40" fill="none" strokeWidth={1.5} strokeLinejoin="round">
      <path d="M8 32 L56 8" className="stroke-line/70" strokeDasharray="3 2" />
      {[
        [10, 31],
        [24, 24],
        [38, 17],
        [52, 10]
      ].map(([x, y]) => (
        <rect key={`${x}`} x={x - 3.5} y={y - 3.5} width="7" height="7" className={FILL} />
      ))}
    </svg>
  )
}

export function BoxScatterPicture() {
  return (
    <svg viewBox="0 0 64 40" fill="none" strokeWidth={1.5} strokeLinejoin="round">
      <rect x="10" y="6" width="44" height="28" className="stroke-accent/70" strokeDasharray="3 2" />
      {[
        [18, 14],
        [32, 14],
        [46, 14],
        [18, 26],
        [32, 26],
        [46, 26]
      ].map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x - 3} y={y - 3} width="6" height="6" className={FILL} />
      ))}
    </svg>
  )
}

export function LineModePicture() {
  return (
    <svg viewBox="0 0 64 40" fill="none" strokeWidth={1.5} strokeLinecap="round">
      <TileGrid />
      <path d="M10 32 L54 8" className="stroke-accent/50" strokeWidth={6} />
      <circle cx="10" cy="32" r="2.5" className={FILL} />
      <circle cx="54" cy="8" r="2.5" className={FILL} />
    </svg>
  )
}

export function FillModePicture() {
  return (
    <svg viewBox="0 0 64 40" fill="none" strokeWidth={1.5} strokeLinejoin="round">
      <TileGrid />
      <path d="M8 6 H36 V18 H56 V34 H8 Z" className={FILL} />
      <path d="M40 4 L48 12 L42 18 L34 10 Z M48 12 C52 16, 52 20, 50 22" className={MARK} />
    </svg>
  )
}

export function PickModePicture() {
  return (
    <svg viewBox="0 0 64 40" fill="none" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <TileGrid />
      <rect x="12" y="20" width="14" height="12" className={FILL} />
      <path d="M22 26 L42 8 M38 6 L46 14 M40 4 L48 12" className={MARK} />
    </svg>
  )
}

export function StampModePicture() {
  return (
    <svg viewBox="0 0 64 40" fill="none" strokeWidth={1.5} strokeLinejoin="round">
      <TileGrid />
      <path d="M16 28 C14 20, 24 16, 30 19 C36 14, 48 20, 46 28 C42 34, 20 34, 16 28 Z" className={FILL} />
      <rect x="24" y="4" width="16" height="8" className={MARK} />
      <path d="M32 12 V18" className={MARK} />
    </svg>
  )
}

/** A tile picture split half land, half water, its edge blended (Blend on) or hard (Blend off). */
export function BlendPicture({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 64 40" fill="none" strokeWidth={1.5}>
      <rect x="4" y="4" width="56" height="32" className="fill-accent/10 stroke-line/60" />
      <path d={on ? 'M32 4 C24 14, 40 26, 32 36 L60 36 L60 4 Z' : 'M32 4 L32 36 L60 36 L60 4 Z'} className={FILL} />
    </svg>
  )
}

/** An island ringed with sand (Sand coast on) or not. */
export function SandCoastPicture({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 64 40" fill="none" strokeWidth={1.5}>
      <rect x="4" y="4" width="56" height="32" className="stroke-line/60" />
      {on && <ellipse cx="32" cy="20" rx="20" ry="12" className="fill-warn/25 stroke-warn" strokeDasharray="3 2" />}
      <ellipse cx="32" cy="20" rx="13" ry="7" className={FILL} />
    </svg>
  )
}

/** A prop at a random turn each time (lit) or one fixed turn. */
export function RandomTurnPicture({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 64 40" fill="none" strokeWidth={1.5} strokeLinejoin="round">
      <rect x="10" y="12" width="14" height="14" className={FILL} transform={on ? 'rotate(-20 17 19)' : undefined} />
      <rect x="40" y="12" width="14" height="14" className={FILL} transform={on ? 'rotate(35 47 19)' : undefined} />
      <path d="M26 30 Q32 36 38 30" className="stroke-accent" />
      <path d="M36 28 L38 30 L35 32" className="stroke-accent" />
    </svg>
  )
}

/** A prop mirrored across its middle (lit) or as drawn. */
export function FlipPicture({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 64 40" fill="none" strokeWidth={1.5} strokeLinejoin="round">
      <path d="M32 4 L32 36" className="stroke-line/60" strokeDasharray="3 2" />
      <path d={on ? 'M36 10 L52 20 L36 30 Z' : 'M28 10 L12 20 L28 30 Z'} className={FILL} />
    </svg>
  )
}

/** Props dropped along a drag (lit) or one per click. */
export function ScatterPicture({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 64 40" fill="none" strokeWidth={1.5} strokeLinejoin="round">
      <path d="M6 32 C20 6, 40 36, 58 8" className="stroke-line/60" strokeDasharray="3 2" />
      {(on ? [[12, 20], [28, 20], [44, 22], [56, 10]] : [[32, 20]]).map(([x, y]) => (
        <rect key={`${x}`} x={x - 4} y={y - 4} width="8" height="8" className={FILL} />
      ))}
    </svg>
  )
}

export function TrimMapPicture() {
  return (
    <svg viewBox="0 0 64 40" fill="none" strokeWidth={1.5} strokeLinejoin="round">
      <TileGrid />
      <rect x="18" y="10" width="28" height="20" className={FILL} />
      <path d="M18 4 L18 30 L54 30 M46 36 L46 10 L10 10" className="stroke-accent" />
    </svg>
  )
}

export function BoxShapePicture() {
  return (
    <svg viewBox="0 0 64 40" fill="none" strokeWidth={1.5} strokeLinejoin="round">
      <TileGrid />
      <rect x="12" y="8" width="38" height="24" className={FILL} strokeDasharray="3 2" />
      <circle cx="12" cy="8" r="2" className="fill-accent stroke-accent" />
      <circle cx="50" cy="32" r="2" className="fill-accent stroke-accent" />
    </svg>
  )
}

export function OutlineShapePicture() {
  return (
    <svg viewBox="0 0 64 40" fill="none" strokeWidth={1.5} strokeLinejoin="round">
      <TileGrid />
      <path d="M10 14 L28 6 L52 12 L46 32 L20 34 Z" className={FILL} strokeDasharray="3 2" />
      {[
        [10, 14],
        [28, 6],
        [52, 12],
        [46, 32],
        [20, 34]
      ].map(([cx, cy]) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="2" className="fill-accent stroke-accent" />
      ))}
    </svg>
  )
}
