import { Dices } from 'lucide-react'
import { newSeed } from '@shared/graphTypes'
import { InlineEdit } from './InlineEdit'
import { RowAction } from './ListRow'

/** A random seed: click to type one, or roll a new one with the dice. */
export function SeedField({ value, onChange }: { value: string; onChange: (seed: string) => void }) {
  return (
    <div className="flex items-center gap-0.5">
      <InlineEdit value={value} required title="Type a seed" className="w-24 text-right font-data text-[11.5px] text-ink" onSave={(seed) => onChange(seed.trim())} />
      <RowAction title="Roll a new seed" icon={<Dices />} onClick={() => onChange(newSeed())} />
    </div>
  )
}
