import { spriteSelectionOf } from '@shared/graphTypes'
import type { VfxSpriteKey } from '@shared/vfx'
import { registerPortEditor, shownValue, type PortEditorProps } from '../../../nodeGraph/portEditors'
import { Popover } from '../../../ui'
import { VfxSpritePickerPanel, VfxSpriteThumb } from '../../VfxSpritePicker'

/** A Sprite port: click to import a disk image, pick a Vault/Atlas sprite, or choose a built-in primitive. */
function SpriteEditor({ spec, value, onChange }: PortEditorProps) {
  const shown = shownValue(spec)
  const sel = spriteSelectionOf(value) ?? (shown?.kind === 'sprite' ? shown.sprite : {})
  const sprite = sel.sprite as VfxSpriteKey | undefined
  return (
    <Popover
      align="start"
      side="bottom"
      className="w-[380px] p-2.5"
      title={spec.label}
      trigger={
        <span title={spec.hint || 'Click to import image or pick particle sprite'} className="block cursor-pointer border border-line/55 hover:border-accent">
          <VfxSpriteThumb sprite={sprite} customAssetId={sel.customAssetId} customTileCrop={sel.customTileCrop} size={22} />
        </span>
      }
    >
      {(close) => (
        <VfxSpritePickerPanel
          sprite={sprite}
          customAssetId={sel.customAssetId}
          customTileCrop={sel.customTileCrop}
          onChange={onChange}
          onClose={close}
        />
      )}
    </Popover>
  )
}

registerPortEditor({ id: 'sprite', component: SpriteEditor })
