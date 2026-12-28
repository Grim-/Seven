import type { FactionRank } from '@shared/game/factions'
import { MarkdownEditor } from '../data/MarkdownEditor'
import { PictureField } from '../pictures/PictureField'
import { Field, RecordRows } from '../ui'

const blank = (ranks: FactionRank[]) => (): FactionRank => ({ id: '', name: '', description: '', image: '', level: (ranks.at(-1)?.level ?? 0) + 1 })

/** A faction's ladder of ranks: a higher level outranks a lower one. */
export function FactionRanks({ value, onChange }: { value: FactionRank[]; onChange: (ranks: FactionRank[]) => void }) {
  return (
    <Field label="Ranks" tip="Its ladder, lowest level first. Authority and command tables pick from it; a higher level outranks a lower one.">
      <RecordRows
        rows={value}
        columns={[
          { key: 'name', label: 'Rank', placeholder: 'e.g. Officer' },
          { key: 'level', label: 'Level', kind: 'number' }
        ]}
        blank={blank(value)}
        addLabel="Add rank"
        onChange={onChange}
        detail={(rank) => (
          <div className="flex items-start gap-3">
            <PictureField value={rank.image || null} onChange={(image) => onChange(value.map((r) => (r === rank ? { ...r, image: image ?? '' } : r)))} />
            <MarkdownEditor compact value={rank.description} placeholder="What this rank is" onValue={(description) => onChange(value.map((r) => (r === rank ? { ...r, description } : r)))} className="min-w-0 flex-1" />
          </div>
        )}
      />
    </Field>
  )
}
