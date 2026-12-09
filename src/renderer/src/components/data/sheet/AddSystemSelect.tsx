import { Select } from '../../ui'
import type { SheetTabs } from './useSheetTabs'
import type { SheetDraft } from './facets'

export function AddSystemSelect({ tabs, draft }: { tabs: SheetTabs; draft: SheetDraft }) {
  if (!tabs.addable.length) return null
  return (
    <Select
      value=""
      options={[{ value: '', label: '+ Add system' }, ...tabs.addable.map((f) => ({ value: f.id, label: f.label(draft) }))]}
      onChange={tabs.addSystem}
      className="h-7 w-36 text-[11px]"
    />
  )
}
