import { Fragment } from 'react'
import type { TerrainDomain } from '@shared/game/mapTerrain'
import { regionTint } from './cells/cellPaths'

export type TerrainShare = { group: TerrainDomain; percent: number }

const groupName = (group: TerrainDomain) => (group ? group.charAt(0).toUpperCase() + group.slice(1) : 'No terrain')

/** How much of a map each terrain group covers, as words ("62% Land · 38% Water"), each group in its own tint. */
export function TerrainShareText({ shares }: { shares: readonly TerrainShare[] }) {
  return (
    <>
      {shares.map((s, i) => (
        <Fragment key={s.group}>
          {i > 0 && <span className="text-line/70"> · </span>}
          <span style={{ color: regionTint(s.group) }}>
            {s.percent}% {groupName(s.group)}
          </span>
        </Fragment>
      ))}
    </>
  )
}

/** The same shares as one thin bar. */
export function TerrainShareBar({ shares }: { shares: readonly TerrainShare[] }) {
  return (
    <div className="flex h-1.5 w-full overflow-hidden tone-well-50">
      {shares.map((s) => (
        <div key={s.group} className="h-full opacity-80" style={{ width: `${s.percent}%`, background: regionTint(s.group) }} />
      ))}
    </div>
  )
}
