import { useMemo } from 'react'
import { Users } from 'lucide-react'
import { Vessel } from '@shared/game/components'
import { createComponents, type ComponentDef } from '@shared/game/core'
import { CHARACTER_TEMPLATES } from '@shared/game/templateKinds'
import { useGameDefs } from './useGameDefs'
import { BrowsePick } from '../ui'

interface Props {
  comps?: ComponentDef[]
  crew?: string[]
  onChange: (crew: string[] | undefined) => void
}

/** Per-placement crew character overrides for Map Objects carrying a Vessel component. */
export function VesselCrewEditor({ comps, crew, onChange }: Props) {
  const roles = useMemo(() => {
    if (!comps?.length) return []
    return createComponents(comps).find((c): c is Vessel => c instanceof Vessel)?.crew ?? []
  }, [comps])
  const characters = useGameDefs(CHARACTER_TEMPLATES)

  if (!roles.length) return null

  const current = roles.map((role, index) => crew?.[index] ?? role.member)
  const options = (characters.list ?? []).map((c) => ({ value: c.id, label: c.name, group: 'Characters' }))

  return (
    <div className="flex flex-col gap-1.5 border-t border-line/40 pt-2.5">
      <div className="flex items-center gap-1.5 text-faint">
        <Users className="h-3 w-3 text-secondary-ink" />
        <span className="text-[10px] caps-5">Vessel Crew</span>
      </div>
      {roles.map((role, index) => (
        <div className="flex items-center gap-2 text-ink" key={role.uid}>
          <span className="w-28 shrink-0 truncate text-[11px] text-dim">{role.duty || `Crew ${index + 1}`}</span>
          <div className="min-w-0 flex-1">
            <BrowsePick
              value={current[index] || null}
              placeholder="Choose character…"
              options={options}
              onChange={(member) => {
                const next = current.map((key, i) => (i === index ? (member ?? '') : key))
                onChange(next.some(Boolean) ? next : undefined)
              }}
            />
          </div>
        </div>
      ))}
    </div>
  )
}
