import { Modal } from '../ui'
import { PadExplorer } from './PadExplorer'
import type { Pad } from './pad'

export function PadPicker({ id, pad, open, onClose }: { id: string; pad: Pad; open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} glass title="Add to the paper" onClose={onClose} wide>
      <PadExplorer id={id} pad={pad} onAdded={onClose} />
    </Modal>
  )
}
