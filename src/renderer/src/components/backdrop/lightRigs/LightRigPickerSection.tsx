import { useEffect, useState } from 'react'
import { Copy, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { BUILTIN_LIGHT_RIGS, cleanLightRig, isBuiltinLightId, type LightRig } from '@shared/visualEffects'
import { cn } from '../../../lib/cn'
import { failed } from '../../../lib/notify'
import { ensureLightRigStoreLoaded, lightEffectId, useLightRigStore } from '../../../store/lightRigs'
import { toast } from '../../../store/toasts'
import { askConfirm, NamedIcon, openMenu } from '../../ui'
import type { EffectSourcePickerProps } from '../effectSources'
import { lightRigStyle } from './LightRigGlow'
import { LightRigEditor } from './LightRigEditor'

const NEW_LIGHT = (): LightRig => ({ ...cleanLightRig({ name: 'New Light' })!, id: '' })

/**
 * The Lighting group's tiles: the built-in ambient lights (Hearth, Frostlight…) and your own, all editable.
 * Click toggles a light on the scene, right-click edits, duplicates, resets a customised built-in or deletes your own.
 */
export function LightRigPickerSection({ activeIds, onAdd, onRemove, compact }: EffectSourcePickerProps) {
  useEffect(ensureLightRigStoreLoaded, [])
  const rigs = useLightRigStore((s) => s.rigs)
  const customized = useLightRigStore((s) => s.customized)
  const save = useLightRigStore((s) => s.save)
  const remove = useLightRigStore((s) => s.remove)
  const [editing, setEditing] = useState<{ rig: LightRig; previousId: string | null } | null>(null)

  const commit = async (rig: LightRig) => {
    try {
      const saved = await save(rig, editing?.previousId ?? null)
      toast.success('Light Saved', `Saved "${saved.name}"`)
      setEditing(null)
    } catch (err) {
      failed('Could not save light')(err)
    }
  }

  const toggle = (rig: LightRig) => {
    const id = lightEffectId(rig)
    if (activeIds.has(id)) onRemove(id)
    else onAdd({ id, intensity: rig.intensity })
  }

  const rigMenu = (e: React.MouseEvent, rig: LightRig) => {
    const builtin = isBuiltinLightId(rig.id)
    const on = activeIds.has(lightEffectId(rig))
    openMenu(e, rig.name, [
      { label: on ? 'Turn Off' : 'Turn On', onSelect: () => toggle(rig) },
      { label: 'Edit…', icon: <Pencil className="h-3.5 w-3.5" />, onSelect: () => setEditing({ rig, previousId: rig.id }) },
      {
        label: 'Duplicate as New Light…',
        icon: <Copy className="h-3.5 w-3.5" />,
        onSelect: () => setEditing({ rig: { ...rig, id: '', builtin: undefined, name: `${rig.name} Copy` }, previousId: null })
      },
      ...(builtin && customized.has(rig.id)
        ? [
            { separator: true, label: '' },
            {
              label: 'Reset to Default',
              icon: <RotateCcw className="h-3.5 w-3.5" />,
              onSelect: () =>
                askConfirm('Reset Light', `Reset "${rig.name}" to how it shipped?`, 'Reset', () =>
                  remove(rig.id).then(
                    () => undefined,
                    (err: unknown) => failed('Could not reset light')(err)
                  )
                )
            }
          ]
        : []),
      ...(builtin
        ? []
        : [
            { separator: true, label: '' },
            {
              label: 'Delete',
              danger: true,
              icon: <Trash2 className="h-3.5 w-3.5" />,
              onSelect: () =>
                askConfirm('Delete Light', `Delete "${rig.name}" from the vault? Scenes using it go unlit.`, 'Delete', () =>
                  remove(rig.id).then(
                    () => undefined,
                    (err: unknown) => failed('Could not delete light')(err)
                  )
                )
            }
          ])
    ])
  }

  return (
    <div className="flex flex-col gap-2">
      {editing ? (
        <LightRigEditor key={editing.previousId ?? 'new'} initial={editing.rig} onSave={commit} onCancel={() => setEditing(null)} />
      ) : (
        <span className="font-ui text-[10px] text-faint">Click a light to turn it on or off · right-click to edit it</span>
      )}
      <div className={cn('grid gap-1.5', compact ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4')}>
        {rigs.map((rig) => {
          const on = activeIds.has(lightEffectId(rig))
          const edited = customized.has(rig.id)
          return (
            <button
              key={rig.id}
              type="button"
              onClick={() => toggle(rig)}
              onContextMenu={(e) => rigMenu(e, rig)}
              title={`${rig.description || rig.name}${edited ? ' (customised)' : ''}`}
              className={cn(
                'group relative flex flex-col gap-1.5 overflow-hidden border p-2 text-left transition-colors cursor-pointer',
                on ? 'border-accent bg-accent/12 text-ink' : 'border-line/45 tone-well-60 text-dim hover:border-line hover:text-ink'
              )}
            >
              <span className="relative block h-1.5 w-full overflow-hidden bg-bg">
                <span className="absolute inset-0" style={{ ...lightRigStyle({ ...rig, x: 0, y: 50, spreadX: 200, spreadY: 200 }), opacity: on ? 1 : 0.7 }} />
              </span>
              <span className="flex items-center gap-1.5">
                <NamedIcon name={rig.icon} className={cn('h-3.5 w-3.5 shrink-0', on ? 'text-accent' : 'text-dim group-hover:text-ink')} />
                <span className="truncate font-ui text-[11.5px] font-semibold text-ink">{rig.name}</span>
                {edited && <Pencil className="ml-auto h-2.5 w-2.5 shrink-0 text-accent" />}
              </span>
              {!compact && rig.description && <span className="line-clamp-1 font-ui text-[10px] text-faint">{rig.description}</span>}
            </button>
          )
        })}
        {!editing && (
          <button
            type="button"
            onClick={() => setEditing({ rig: { ...NEW_LIGHT(), ...pickBase(BUILTIN_LIGHT_RIGS[0]) }, previousId: null })}
            className="flex min-h-[3.25rem] items-center justify-center gap-1 border border-dashed border-accent/60 font-ui text-[11px] font-semibold text-accent hover:bg-accent/12 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> New Light
          </button>
        )}
      </div>
    </div>
  )
}

/** A new light starts from a built-in's look, so it is visible straight away. */
function pickBase(base: LightRig | undefined): Partial<LightRig> {
  if (!base) return {}
  const { id: _id, name: _name, description: _description, builtin: _builtin, ...look } = base
  return look
}
