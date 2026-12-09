import type { DefType, GameDef } from '@shared/game/defs/defs'
import type { ParamSchema } from '@shared/game/core/params'
import { Input } from '../ui'
import { LinkTextarea } from '../data/LinkTextarea'
import { ImageArtField } from './params/ImageParam'
import { ParamTokens, shownInline } from './ParamTokens'
import { SectionTag } from './SectionTag'

const OTHER = 'Properties'

function sectionsOf(params: ParamSchema, excludeKeys?: Set<string>): [string, ParamSchema][] {
  const out = new Map<string, ParamSchema>()
  for (const [key, spec] of Object.entries(params)) {
    if (excludeKeys?.has(key)) continue
    const name = spec.section ?? OTHER
    out.set(name, { ...(out.get(name) ?? {}), [key]: spec })
  }
  return [...out]
}

export function GameDefEditor({ type, def, made, onChange }: { type: DefType; def: GameDef; made: boolean; onChange: (next: GameDef) => void }) {
  const setValues = (values: Record<string, unknown>) => onChange({ ...def, values: { ...def.values, ...values } })
  const hasImageParam = type.params.image?.kind === 'image'
  const sections = sectionsOf(type.params, hasImageParam ? new Set(['image']) : undefined)
  const rows = sections.filter(([, schema]) => !Object.values(schema).some(shownInline))
  const blocks = sections.filter(([, schema]) => Object.values(schema).some(shownInline))
  const kindLabel = type.label.toLowerCase()

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2.5 border border-line tone-panel-60 p-3">
        {/* COMPACT HEADER: ARTWORK ON TOP-LEFT + SIZED NAME/ID + DESCRIPTION RIGHT BESIDE IT */}
        <div className="flex items-start gap-3">
          {hasImageParam && (
            <ImageArtField
              compact
              value={def.values.image}
              onChange={(next) => setValues({ image: next })}
            />
          )}

          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <Input
                autoFocus={!def.name}
                value={def.name}
                onChange={(e) => onChange({ ...def, name: e.target.value })}
                placeholder={`Name of the ${kindLabel}`}
                className="h-8 w-full max-w-[340px] text-[14px] font-semibold"
              />
              <span
                className="border border-line/45 tone-well-70 px-2 py-1 font-data text-[11px] text-accent/85"
                title={made ? 'Its id. Rules, formulas and items use it.' : 'Its id, made from the name.'}
              >
                {def.id || 'id'}
              </span>
            </div>

            <LinkTextarea
              value={def.notes}
              placeholder={`Describe this ${kindLabel} — shown in tooltips, inspectors, action bars, and lists…`}
              onValue={(notes) => onChange({ ...def, notes })}
              roomyLabel="Description"
              className="min-h-[60px] text-[12px] leading-relaxed"
            />
          </div>
        </div>

        {/* COMPACT PROPERTY ROWS */}
        {rows.length > 0 && (
          <div className="flex flex-col gap-2 border-t border-line/40 pt-2">
            {rows.map(([name, schema]) => (
              <div key={name} className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <span className="w-32 shrink-0 font-label text-[10px] font-bold caps-10 text-accent">{name}</span>
                <ParamTokens schema={schema} values={def.values} onChange={setValues} title={name} />
              </div>
            ))}
          </div>
        )}
      </div>

      {blocks.map(([name, schema]) => (
        <section key={name} className="flex flex-col gap-2">
          <SectionTag>{name}</SectionTag>
          <ParamTokens schema={schema} values={def.values} onChange={setValues} title={name} />
        </section>
      ))}
    </div>
  )
}
