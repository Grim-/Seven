import { useMemo, useState } from 'react'
import { Move, Sparkles } from 'lucide-react'
import type { VfxCategory, VfxLayerDef, VfxPrefab, VfxSpace, VfxSubEmitterEvent, VfxSubEmitterRef } from '@shared/vfx'
import { useExtensions } from '../../lib/useExtensions'
import { resolveLayerFactory } from '../../vfx/layers'
import { vfxMotionRegistry } from '../../vfx/motion'
import { ExtensionSchemaInspector } from '../canvasEditor/ExtensionSchemaInspector'
import { BrowsePick, Input, Segmented, ShellTabs, Toggle, type BrowseOption } from '../ui'
import { CompactField, LayerInspectorBody, NumInput, vfxLayerInspectorRegistry, type PatchVfxLayer } from './layerInspectors'

const CATEGORY_OPTIONS: BrowseOption[] = [
  { value: 'spell', label: 'Spell', group: 'Category', note: 'Castable abilities, projectiles & bursts' },
  { value: 'combat', label: 'Combat', group: 'Category', note: 'Slashes, hits, sparks & impacts' },
  { value: 'weather', label: 'Weather', group: 'Category', note: 'Rain, snow, storms & atmospheric drift' },
  { value: 'ambient', label: 'Ambient', group: 'Category', note: 'Dust motes, embers, fireflies & fog' },
  { value: 'prop', label: 'Prop', group: 'Category', note: 'Torches, braziers, portals & object VFX' },
  { value: 'screen', label: 'Screen', group: 'Category', note: 'Full-viewport overlays & cues' }
]

const SPACE_OPTIONS: { value: VfxSpace; label: string }[] = [
  { value: 'world', label: 'World' },
  { value: 'projectile', label: 'Projectile' },
  { value: 'screen', label: 'Screen' }
]

const SUB_EVENT_OPTIONS: BrowseOption[] = [
  { value: 'onSpawn', label: 'On Spawn', group: 'Lifecycle', note: 'Fires immediately when parent starts' },
  { value: 'onTravel', label: 'While Travelling', group: 'Lifecycle', note: 'Spawns along the motion path at interval' },
  { value: 'onImpact', label: 'On Impact', group: 'Lifecycle', note: 'Triggers upon reaching target' },
  { value: 'onParticleDeath', label: 'On Particle Death', group: 'Lifecycle', note: 'Spawns when an emitter particle expires' },
  { value: 'onEnd', label: 'On End', group: 'Lifecycle', note: 'Fires when parent finishes playing' }
]

type RootTab = 'general' | 'motion'

export function VfxInspectorPanels({
  draft,
  prefabs,
  selectedLayer,
  selectedSub,
  patchDraft,
  patchLayer,
  patchSub
}: {
  draft: VfxPrefab
  prefabs: readonly VfxPrefab[]
  selectedLayer: VfxLayerDef | null
  selectedSub: VfxSubEmitterRef | null
  patchDraft: (patch: Partial<VfxPrefab>, label?: string, mergeKey?: string) => void
  patchLayer: (layerId: string, patch: Partial<VfxLayerDef>, label?: string, mergeKey?: string) => void
  patchSub: (subId: string, patch: Partial<VfxSubEmitterRef>, label?: string, mergeKey?: string) => void
}) {
  const [rootTab, setRootTab] = useState<RootTab>('general')
  const registeredMotions = useExtensions(vfxMotionRegistry)
  const layerInspectors = useExtensions(vfxLayerInspectorRegistry)

  const motionOptions = useMemo<BrowseOption[]>(
    () => [
      { value: '', label: 'Stationary (None)', group: 'Trajectory', note: 'Stays anchored at spawn origin' },
      ...registeredMotions.map((m) => ({
        value: m.kind,
        label: m.label,
        group: m.group ?? 'Trajectory',
        note: m.description
      }))
    ],
    [registeredMotions]
  )

  const prefabSelectOptions = useMemo<BrowseOption[]>(
    () =>
      prefabs.map((p) => ({
        value: p.id,
        label: p.name,
        group: p.builtin ? `Built-in · ${p.category}` : `Custom · ${p.category}`,
        note: `${p.space} · ${p.layers.length} layer${p.layers.length === 1 ? '' : 's'}`,
        leading: <Sparkles className="h-3.5 w-3.5 text-accent" />
      })),
    [prefabs]
  )

  if (selectedLayer) {
    const patch: PatchVfxLayer = (p, label, mergeKey) => patchLayer(selectedLayer.id, p, label, mergeKey)
    const KindInspector = layerInspectors.find((i) => i.id === selectedLayer.kind)?.component
    const factory = resolveLayerFactory(selectedLayer.kind)

    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden font-ui text-[11px]">
        {/* Compact Layer Header Row */}
        <div className="flex shrink-0 items-center gap-2 border-b border-line/40 px-3 py-2">
          <div className="min-w-0 flex-1">
            <Input
              value={selectedLayer.name}
              onChange={(e) => patchLayer(selectedLayer.id, { name: e.target.value }, 'Rename layer', `l:${selectedLayer.id}:name`)}
              className="h-7 px-2 font-display text-[12px] font-bold"
            />
          </div>
          <Toggle
            checked={selectedLayer.enabled !== false && !selectedLayer.detached}
            onChange={(enabled) => patchLayer(selectedLayer.id, { enabled, ...(enabled ? { detached: undefined } : {}) }, 'Toggle layer')}
            label="Active"
          />
        </div>

        {KindInspector ? (
          <KindInspector layer={selectedLayer} patch={patch} />
        ) : (
          <LayerInspectorBody layer={selectedLayer} patch={patch}>
            {factory?.params?.length ? (
              <ExtensionSchemaInspector
                fields={factory.params}
                values={selectedLayer.params ?? {}}
                onChange={(values) =>
                  patch(
                    { params: { ...(selectedLayer.params ?? {}), ...values } },
                    `Edit ${factory.label}`,
                    `l:${selectedLayer.id}:p:${Object.keys(values).join(',')}`
                  )
                }
              />
            ) : null}
          </LayerInspectorBody>
        )}
      </div>
    )
  }
  if (selectedSub) {
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto p-3 font-ui text-[11px]">
        <div className="grid grid-cols-2 gap-2">
          <CompactField label="Lifecycle Event">
            <BrowsePick
              value={selectedSub.event}
              options={SUB_EVENT_OPTIONS}
              placeholder="Select event…"
              onChange={(v) => v && patchSub(selectedSub.id, { event: v as VfxSubEmitterEvent, detached: undefined })}
              popoverClassName="w-[min(22rem,90vw)] p-2"
            />
          </CompactField>
          <CompactField label="Child Prefab">
            <BrowsePick
              value={selectedSub.prefabId || null}
              options={prefabSelectOptions}
              placeholder="Pick child VFX prefab…"
              onChange={(v) => v && patchSub(selectedSub.id, { prefabId: v })}
              popoverClassName="w-[min(24rem,92vw)] p-2"
            />
          </CompactField>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          <CompactField label="Scale (%)">
            <NumInput
              value={Math.round((selectedSub.scale ?? 1) * 100)}
              min={10}
              max={400}
              step={10}
              onChange={(v) => patchSub(selectedSub.id, { scale: Math.round(v) / 100 }, 'Sub scale', `s:${selectedSub.id}:sc`)}
            />
          </CompactField>
          <CompactField label="Chance (%)">
            <NumInput
              value={Math.round((selectedSub.chance ?? 1) * 100)}
              min={1}
              max={100}
              step={5}
              onChange={(v) => patchSub(selectedSub.id, { chance: Math.round(v) / 100 }, 'Sub chance', `s:${selectedSub.id}:ch`)}
            />
          </CompactField>
          {selectedSub.event === 'onTravel' && (
            <CompactField label="Interval (ms)">
              <NumInput
                value={selectedSub.intervalMs ?? 120}
                min={30}
                max={3000}
                step={10}
                onChange={(v) => patchSub(selectedSub.id, { intervalMs: Math.round(v) }, 'Travel interval', `s:${selectedSub.id}:iv`)}
              />
            </CompactField>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden font-ui text-[11px]">
      <ShellTabs<RootTab>
        value={rootTab}
        onChange={setRootTab}
        className="shrink-0 px-2 pt-1.5"
        options={[
          { value: 'general', label: 'Prefab', icon: <Sparkles /> },
          { value: 'motion', label: 'Trajectory', icon: <Move /> }
        ]}
      />
      <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto p-3">
        {rootTab === 'general' ? (
          <>
            <CompactField label="Prefab Name">
              <Input
                value={draft.name}
                onChange={(e) => patchDraft({ name: e.target.value }, 'Rename prefab', 'vfx:name')}
              />
            </CompactField>
            <div className="flex flex-col gap-2">
              <CompactField label="Category">
                <BrowsePick
                  value={draft.category}
                  options={CATEGORY_OPTIONS}
                  placeholder="Pick category…"
                  onChange={(v) => v && patchDraft({ category: v as VfxCategory })}
                  popoverClassName="w-[min(22rem,90vw)] p-2"
                />
              </CompactField>
              <CompactField label="Space">
                <Segmented
                  value={draft.space}
                  options={SPACE_OPTIONS}
                  onChange={(v) => patchDraft({ space: v as VfxSpace })}
                />
              </CompactField>
            </div>
            <div className="grid grid-cols-3 items-end gap-1.5">
              <div className="pb-1">
                <Toggle
                  checked={draft.looping}
                  onChange={(looping) => patchDraft({ looping, durationMs: looping ? 0 : 1200 }, 'Toggle looping')}
                  label="Looping"
                />
              </div>
              <CompactField label="Duration (ms)">
                <NumInput
                  value={draft.durationMs}
                  min={0}
                  max={60000}
                  step={50}
                  disabled={draft.looping}
                  onChange={(v) => patchDraft({ durationMs: Math.round(v) }, 'Duration', 'vfx:dur')}
                />
              </CompactField>
              <CompactField label="Warmup (ms)">
                <NumInput
                  value={draft.warmupMs ?? 0}
                  min={0}
                  max={8000}
                  step={100}
                  onChange={(v) => patchDraft({ warmupMs: v > 0 ? Math.round(v) : undefined }, 'Warmup', 'vfx:warm')}
                />
              </CompactField>
            </div>
          </>
        ) : (
          <>
            <CompactField label="Motion Driver">
              <BrowsePick
                value={draft.motion?.kind ?? ''}
                options={motionOptions}
                placeholder="Stationary (None)"
                onChange={(v) => {
                  if (!v) {
                    patchDraft({ motion: undefined })
                    return
                  }
                  const driver = registeredMotions.find((m) => m.kind === v)
                  patchDraft({ motion: { ...(driver?.defaultParams ?? {}), ...(draft.motion ?? {}), kind: v } })
                }}
                popoverClassName="w-[min(22rem,90vw)] p-2"
              />
            </CompactField>
            {draft.motion && (() => {
              const driver = registeredMotions.find((m) => m.kind === draft.motion?.kind)
              if (!driver?.params?.length) return null
              return (
                <ExtensionSchemaInspector
                  flat
                  fields={driver.params}
                  values={draft.motion as Record<string, unknown>}
                  onChange={(patch) =>
                    patchDraft(
                      { motion: { ...draft.motion!, ...patch } },
                      `Motion ${driver.label}`,
                      `vfx:m:${Object.keys(patch).join(',')}`
                    )
                  }
                />
              )
            })()}
          </>
        )}
      </div>
    </div>
  )
}
