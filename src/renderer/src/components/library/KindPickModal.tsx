import { Modal, PickerFrame } from '../ui'
import { useLibrary } from '../../lib/library'
import { KindPicker } from './KindPicker'
import { kindUi } from '../../registries/kinds'

export function KindPickModal({ kind, title, onPick, onClose }: { kind: string; title: string; onPick: (kind: string, id: string) => void; onClose: () => void }) {
  const { sections } = useLibrary('', 1)
  const section = sections?.find((s) => s.kind === kind) ?? null
  const Picker = kindUi(kind).picker ?? KindPicker
  return (
    <Modal open glass wide title={title} onClose={onClose}>
      <PickerFrame label={section?.plural ?? title} placeholder={`${title}, or #tag`} onClose={onClose}>
        {section ? <Picker section={section} onPick={onPick} /> : <div className="p-3 font-ui text-[11px] text-dim">Loading…</div>}
      </PickerFrame>
    </Modal>
  )
}
