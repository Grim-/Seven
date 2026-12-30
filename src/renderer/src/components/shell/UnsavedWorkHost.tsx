import { Save } from 'lucide-react'
import { failed } from '../../lib/notify'
import { discardAndLeave, saveAndLeave, stay, useLeaving } from '../../store/unsaved'
import { Button, Modal } from '../ui'

/** Asks whether to save what is about to be left (`leaveUnsaved`). */
export function UnsavedWorkHost() {
  const leaving = useLeaving((s) => s.leaving)
  if (!leaving) return null
  const names = [...leaving.works.values()].map((w) => w.name)
  const { saving } = leaving
  return (
    <Modal
      open
      title={names.length === 1 ? `Save changes to "${names[0]}"?` : 'Save your changes?'}
      onClose={stay}
      footer={
        <>
          <Button variant="ghost" disabled={saving} onClick={stay}>
            Cancel
          </Button>
          <Button variant="danger" disabled={saving} onClick={discardAndLeave}>
            Don’t save
          </Button>
          <Button autoFocus variant="primary" icon={<Save />} disabled={saving} onClick={() => void saveAndLeave().catch(failed('Could not save your changes'))}>
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </>
      }
    >
      <p className="whitespace-pre-line text-[13px] text-ink/90">{names.length === 1 ? 'Your changes are lost if you don’t save them.' : names.join('\n')}</p>
    </Modal>
  )
}
