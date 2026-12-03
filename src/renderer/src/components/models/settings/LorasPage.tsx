import { Check, Layers, Plus, Trash2 } from 'lucide-react'
import { fileList, fileListText } from '@shared/modelParams'
import type { ModelEntry } from '@shared/types'
import { Button, Fold, SettingCard, SliderNumber, StatusBadge } from '../../ui'
import { compatibleLorasFor } from '../ModelExtras'
import { formatBytes } from '../../../lib/format'
import { modelBytes } from '../../../store/models'
import { ParamRow } from './ParamRow'
import { TemplateField } from './TemplateField'
import type { ParamContext } from './paramTree'
import type { ModelConfigState } from './useModelConfig'

function fileName(p: string): string {
  const parts = p.replace(/\\/g, '/').split('/')
  return parts[parts.length - 1] || p
}

export function LorasPage({
  model,
  allModels,
  ctx,
  state,
  onOpenModel
}: {
  model: ModelEntry
  allModels: readonly ModelEntry[]
  ctx: ParamContext
  state: ModelConfigState
  onOpenModel: (id: string) => void
}) {
  const byKey = ctx.byKey
  const byPath = new Map(allModels.map((m) => [m.path.toLowerCase(), m]))
  const attachedLoras = fileList(ctx.config.loras)
  const attachedVectors = fileList(ctx.config.controlVectors)
  const attachedLoraSet = new Set(attachedLoras.map((x) => x.path.toLowerCase()))
  const attachedVecSet = new Set(attachedVectors.map((x) => x.path.toLowerCase()))

  const compatible = compatibleLorasFor(model, allModels)
  const compatLoras = compatible.filter((c) => c.entry.info?.kind === 'lora')
  const compatVectors = compatible.filter((c) => c.entry.info?.kind === 'control_vector')

  const saveLoras = (next: { path: string; scale: number }[]) => state.set('loras', fileListText(next))
  const saveVectors = (next: { path: string; scale: number }[]) => state.set('controlVectors', fileListText(next))

  const toggleLora = (entry: ModelEntry) => {
    const key = entry.path.toLowerCase()
    if (attachedLoraSet.has(key)) {
      saveLoras(attachedLoras.filter((x) => x.path.toLowerCase() !== key))
    } else {
      saveLoras([...attachedLoras, { path: entry.path, scale: 1 }])
    }
  }

  const toggleVector = (entry: ModelEntry) => {
    const key = entry.path.toLowerCase()
    if (attachedVecSet.has(key)) {
      saveVectors(attachedVectors.filter((x) => x.path.toLowerCase() !== key))
    } else {
      saveVectors([...attachedVectors, { path: entry.path, scale: 1 }])
    }
  }

  const lorasDef = byKey.get('loras')
  const vectorsDef = byKey.get('controlVectors')
  const controlFromDef = byKey.get('controlFrom')
  const controlToDef = byKey.get('controlTo')
  const draftModelDef = byKey.get('draftModel')
  const draftTypeDef = byKey.get('draftType')

  return (
    <>
      <SettingCard title="Active LoRA adapters" count={attachedLoras.length || undefined}>
        {attachedLoras.length === 0 ? (
          <div className="px-1 py-1.5 text-[12px] text-dim">
            No LoRA adapters attached to this model. Pick one from compatible LoRAs below or browse for a GGUF file.
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {attachedLoras.map((item, idx) => {
              const lib = byPath.get(item.path.toLowerCase())
              return (
                <div
                  key={`${item.path}:${idx}`}
                  className="flex flex-wrap items-center gap-3 border border-line/55 tone-well-40 px-3 py-2"
                >
                  <Layers className="h-3.5 w-3.5 shrink-0 text-tint-purple-ink" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-mono text-[12px] font-medium text-ink">
                        {lib?.name ?? fileName(item.path)}
                      </span>
                      {lib?.info?.quant && (
                        <span className="border border-line/50 px-1.5 py-0.5 font-data text-[9.5px] text-dim">
                          {lib.info.quant}
                        </span>
                      )}
                      {lib && (
                        <span className="font-data text-[10px] text-faint">{formatBytes(modelBytes(lib))}</span>
                      )}
                    </div>
                    <div className="truncate font-mono text-[10px] text-faint">{item.path}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-label text-[9.5px] caps-8 text-dim">Strength</span>
                    <SliderNumber
                      value={item.scale}
                      min={-2}
                      max={2}
                      step={0.05}
                      onChange={(scale) => {
                        const next = attachedLoras.slice()
                        next[idx] = { ...item, scale }
                        saveLoras(next)
                      }}
                      className="w-40"
                    />
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={<Trash2 />}
                      title="Detach LoRA"
                      onClick={() => saveLoras(attachedLoras.filter((_, i) => i !== idx))}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {compatLoras.length > 0 && (
          <div className="mt-2 border-t border-line/40 pt-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-label text-[10px] font-bold caps-14 text-accent-soft">
                Compatible LoRAs in your library ({compatLoras.length})
              </span>
              <span className="text-[11px] text-faint">GGUF text adapters matched to this architecture</span>
            </div>
            <div className="flex flex-col gap-1.5">
              {compatLoras.map(({ entry, match }) => {
                const on = attachedLoraSet.has(entry.path.toLowerCase())
                return (
                  <div
                    key={entry.id}
                    className="flex items-center gap-2.5 border border-line/45 tone-panel-45 px-2.5 py-1.5"
                  >
                    <Layers className="h-3.5 w-3.5 shrink-0 text-tint-purple-ink" />
                    <button
                      type="button"
                      onClick={() => onOpenModel(entry.id)}
                      className="min-w-0 flex-1 truncate text-left font-mono text-[12px] text-ink hover:text-accent cursor-pointer"
                    >
                      {entry.name}
                    </button>
                    {entry.info?.quant && (
                      <span className="shrink-0 font-data text-[10px] text-dim">{entry.info.quant}</span>
                    )}
                    <span className="shrink-0 font-data text-[10px] text-faint">{formatBytes(modelBytes(entry))}</span>
                    <StatusBadge tone={match === 'exact' ? 'ok' : 'idle'}>
                      {match === 'exact' ? 'Arch match' : 'General'}
                    </StatusBadge>
                    <Button
                      size="sm"
                      variant={on ? 'badge' : 'secondary'}
                      icon={on ? <Check /> : <Plus />}
                      onClick={() => toggleLora(entry)}
                    >
                      {on ? 'Attached' : 'Attach'}
                    </Button>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {lorasDef && (
          <Fold label="Browse or edit LoRA file paths manually">
            <div className="p-2">
              <ParamRow def={lorasDef} ctx={ctx} onChange={state.set} onReset={state.reset} />
            </div>
          </Fold>
        )}
      </SettingCard>

      <SettingCard title="Draft / MTP file">
        {draftModelDef && <ParamRow def={draftModelDef} ctx={ctx} onChange={state.set} onReset={state.reset} />}
        {draftTypeDef && <ParamRow def={draftTypeDef} ctx={ctx} onChange={state.set} onReset={state.reset} />}
      </SettingCard>

      <SettingCard title="Control vectors" count={attachedVectors.length || undefined}>
        {compatVectors.length > 0 && (
          <div className="mb-2 flex flex-col gap-1.5">
            {compatVectors.map(({ entry, match }) => {
              const on = attachedVecSet.has(entry.path.toLowerCase())
              return (
                <div
                  key={entry.id}
                  className="flex items-center gap-2.5 border border-line/45 tone-panel-45 px-2.5 py-1.5"
                >
                  <Layers className="h-3.5 w-3.5 shrink-0 text-tint-amber-ink" />
                  <button
                    type="button"
                    onClick={() => onOpenModel(entry.id)}
                    className="min-w-0 flex-1 truncate text-left font-mono text-[12px] text-ink hover:text-accent cursor-pointer"
                  >
                    {entry.name}
                  </button>
                  <span className="shrink-0 font-data text-[10px] text-faint">{formatBytes(modelBytes(entry))}</span>
                  <StatusBadge tone={match === 'exact' ? 'ok' : 'idle'}>
                    {match === 'exact' ? 'Arch match' : 'General'}
                  </StatusBadge>
                  <Button
                    size="sm"
                    variant={on ? 'badge' : 'secondary'}
                    icon={on ? <Check /> : <Plus />}
                    onClick={() => toggleVector(entry)}
                  >
                    {on ? 'Attached' : 'Attach'}
                  </Button>
                </div>
              )
            })}
          </div>
        )}
        {vectorsDef && <ParamRow def={vectorsDef} ctx={ctx} onChange={state.set} onReset={state.reset} />}
        {attachedVectors.length > 0 && controlFromDef && (
          <ParamRow def={controlFromDef} ctx={ctx} onChange={state.set} onReset={state.reset} />
        )}
        {attachedVectors.length > 0 && controlToDef && (
          <ParamRow def={controlToDef} ctx={ctx} onChange={state.set} onReset={state.reset} />
        )}
      </SettingCard>

      <SettingCard title="Chat format">
        <TemplateField model={model} />
      </SettingCard>
    </>
  )
}
