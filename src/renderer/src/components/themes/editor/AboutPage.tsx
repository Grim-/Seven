import { Input } from '../../ui'
import { InspectorSection, PropRow } from './InspectorSection'
import type { SectionProps } from './edit'

export function AboutPage({ draft, set }: SectionProps) {
  return (
    <InspectorSection title="Theme metadata">
      <PropRow label="Name">
        <Input value={draft.name} onChange={(e) => set({ name: e.target.value })} className="h-7 w-56 text-[12px]" />
      </PropRow>
      <PropRow label="Description" hint="Read by agents when picking a theme." stack>
        <Input value={draft.description} onChange={(e) => set({ description: e.target.value })} className="h-7 text-[12px]" />
      </PropRow>
    </InspectorSection>
  )
}
