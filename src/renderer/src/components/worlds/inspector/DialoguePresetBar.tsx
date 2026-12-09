import { BookmarkPlus, Trash2, Upload } from 'lucide-react'
import {
  BUILTIN_DIALOGUE_PRESETS,
  type DialogueStylePreset,
  type StageTextLayout,
  type StageTextReveal
} from '@shared/game/storyboards'
import { engine } from '../../../lib/ipc'
import { useVaultLibrary } from '../../../lib/useVaultLibrary'
import { askConfirm, askText, openMenu } from '../../ui'
import { styleChipCls } from './styleControls'

const DIALOGUE_PRESET_LIBRARY = {
  noun: 'Dialogue Preset',
  changed: 'dialoguePresets.changed',
  builtins: BUILTIN_DIALOGUE_PRESETS,
  list: () => engine('dialoguePresets.list', {}),
  save: (preset: DialogueStylePreset, previousId?: string | null) => engine('dialoguePresets.save', { preset, previousId }),
  remove: (id: string) => engine('dialoguePresets.delete', { id })
} as const

export function useDialoguePresets() {
  return useVaultLibrary<DialogueStylePreset>(DIALOGUE_PRESET_LIBRARY)
}

/**
 * Saved dialogue looks (box style + text reveal) as one-click chips. Click applies; right-click a saved one to
 * overwrite it with the current look, rename or delete it. "Save" stores the current look in the vault.
 */
export function DialoguePresetBar({
  current,
  onApply
}: {
  current: { textLayout?: StageTextLayout; reveal?: StageTextReveal }
  onApply: (preset: DialogueStylePreset) => void
}) {
  const { items, save, remove } = useDialoguePresets()
  const hasCurrent = Boolean(current.textLayout || current.reveal)

  const snapshot = (id: string, name: string): DialogueStylePreset => ({
    id,
    name,
    ...(current.textLayout ? { textLayout: structuredClone(current.textLayout) } : {}),
    ...(current.reveal ? { reveal: { ...current.reveal } } : {}),
    updatedAt: Date.now()
  })

  const saveNew = () =>
    askText('Save Dialogue Preset', 'Preset name', '', async (name) => {
      if (name.trim()) await save(snapshot('', name.trim()))
    })

  const presetMenu = (e: React.MouseEvent, preset: DialogueStylePreset) =>
    openMenu(e, preset.name, [
      { label: 'Apply', onSelect: () => onApply(preset) },
      ...(preset.builtin
        ? []
        : [
            {
              label: 'Overwrite With Current Look',
              icon: <Upload className="h-3.5 w-3.5" />,
              disabled: !hasCurrent,
              onSelect: () => void save(snapshot(preset.id, preset.name), preset.id)
            },
            {
              label: 'Rename…',
              onSelect: () =>
                askText('Rename Dialogue Preset', 'Preset name', preset.name, async (name) => {
                  if (name.trim()) await save({ ...preset, name: name.trim(), updatedAt: Date.now() }, preset.id)
                })
            },
            { separator: true, label: '' },
            {
              label: 'Delete',
              danger: true,
              icon: <Trash2 className="h-3.5 w-3.5" />,
              onSelect: () =>
                askConfirm('Delete Dialogue Preset', `Delete "${preset.name}" from the vault?`, 'Delete', () => remove(preset))
            }
          ])
    ])

  return (
    <div className="flex flex-wrap items-center gap-1">
      {items.map((p) => (
        <button
          key={p.id}
          type="button"
          title={`${p.textLayout ? 'Box style' : ''}${p.textLayout && p.reveal ? ' + ' : ''}${p.reveal ? `${p.reveal.mode} reveal` : ''}${p.builtin ? ' (built-in)' : ''}`}
          onClick={() => onApply(p)}
          onContextMenu={(e) => presetMenu(e, p)}
          className={styleChipCls(false)}
        >
          {p.name}
        </button>
      ))}
      <button
        type="button"
        disabled={!hasCurrent}
        onClick={saveNew}
        title="Save the current box style and reveal as a preset"
        className="inline-flex h-6 items-center gap-1 border border-dashed border-line/60 px-2 text-[10px] font-semibold text-dim hover:border-accent hover:text-accent cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
      >
        <BookmarkPlus className="h-3 w-3" /> Save
      </button>
    </div>
  )
}
