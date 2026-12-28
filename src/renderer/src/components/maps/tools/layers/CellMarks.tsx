import type { ReactNode } from 'react'
import type { MapCell } from '@shared/game/geography'
import type { Bounds } from '@shared/shapes'
import { boxSvg } from '../../../space/boxFrame'
import { cellPath } from '../../cells/cellPaths'

/** A cell tool's marks over the map (over its box, `area`): cells outlined and filled in `className`, plus any lines or handles. */
export function CellMarks({ area, cells, className, dashed = false, children }: { area: Bounds; cells: readonly MapCell[]; className: string; dashed?: boolean; children?: ReactNode }) {
  return (
    <svg {...boxSvg(area)} className="pointer-events-none absolute max-w-none" fill="none">
      {cells.length > 0 && (
        <path d={cells.map(cellPath).join('')} fillRule="evenodd" className={className} strokeWidth={2} strokeDasharray={dashed ? '5 4' : undefined} vectorEffect="non-scaling-stroke" />
      )}
      {children}
    </svg>
  )
}
