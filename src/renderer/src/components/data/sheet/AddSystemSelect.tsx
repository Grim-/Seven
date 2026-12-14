import { BrowsePick } from '../../ui'
import type { SheetTabs } from './useSheetTabs'
import type { SheetDraft } from './facets'

export function AddSystemSelect({ tabs, draft }: { tabs: SheetTabs; draft: SheetDraft }) {
  if (!tabs.addable.length) return null
  return (
    <div className="w-40">
      <BrowsePick
        value={null}
        placeholder="+ Add system"
        clearable={false}
        options={tabs.addable.map((f) => ({ value: f.id, label: f.label(draft), group: 'Systems' }))}
        onChange={(id) => id && tabs.addSystem(id)}
      />
    </div>
  )
}
