import { ArrowUp, X } from 'lucide-react'
import { agentSheets, type AgentProfile } from '@shared/types'
import { showName } from '@shared/ids'
import { Field } from '../ui'
import { SheetSelect } from '../data/sheet/SheetSelect'
import { changeAgent } from './changeAgent'
import { useEntryPreview } from '../entries/entryPreview'
import { CharacterAvatar } from './CharacterAvatar'
import { openEntry } from '../../lib/library'
import { cn } from '../../lib/cn'

function CharacterCard({
  sheetId,
  label,
  onMakePrimary,
  onRemove
}: {
  sheetId: string
  label: string
  onMakePrimary?: () => void
  onRemove?: () => void
}) {
  const preview = useEntryPreview(`@sheet:${sheetId}`)
  const valid = preview && !('missing' in preview) ? preview : null

  return (
    <div className="flex items-center gap-2 border border-line tone-panel-40 p-1.5 font-ui text-[11px]">
      <CharacterAvatar sheetId={sheetId} size={28} />
      <div className="min-w-0 flex-1">
        <div className="truncate font-semibold text-ink">{valid ? showName(valid.title) : sheetId}</div>
        <div className="text-[9.5px] text-dim">{label}</div>
      </div>
      {onMakePrimary && (
        <button
          type="button"
          onClick={onMakePrimary}
          title="Make primary character"
          className="flex h-5 w-5 items-center justify-center text-dim hover:text-accent cursor-pointer"
        >
          <ArrowUp className="h-3 w-3" />
        </button>
      )}
      <button
        type="button"
        onClick={() => openEntry('sheet', sheetId)}
        className="notch-sm border border-line/60 bg-ink/5 px-2 py-0.5 text-[10px] font-semibold caps-5 text-dim hover:border-accent hover:text-ink cursor-pointer"
      >
        Open
      </button>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          title="Remove from roster"
          className="flex h-5 w-5 items-center justify-center text-dim hover:text-alert cursor-pointer"
        >
          <X className="h-3 w-3" />
        </button>
      )}
    </div>
  )
}

export type CharacterPickerProps =
  | { agent: AgentProfile; sheets?: undefined; onChange?: undefined; bordered?: boolean }
  | { agent?: undefined; sheets: string[]; onChange: (next: string[]) => void; bordered?: boolean }

export function CharacterPicker({ agent, sheets: controlledSheets, onChange, bordered = true }: CharacterPickerProps) {
  const sheets = agent ? agentSheets(agent) : controlledSheets

  const commit = (nextSheets: string[]) => {
    if (agent) {
      void changeAgent(agent, { sheets: nextSheets, sheet: nextSheets[0] ?? null }, 'agent characters')
      return
    }
    onChange(nextSheets)
  }

  const handleAddSheet = (sheet: string | null) => {
    if (!sheet || sheets.includes(sheet)) return
    commit([...sheets, sheet])
  }

  const handleRemoveSheet = (sheetToRemove: string) => {
    commit(sheets.filter((s) => s !== sheetToRemove))
  }

  const handleMakePrimary = (sheetId: string) => {
    commit([sheetId, ...sheets.filter((s) => s !== sheetId)])
  }

  return (
    <div className={cn('flex flex-col gap-2 font-ui', bordered && 'border-t border-line/60 pt-2')}>
      <Field label={sheets.length > 1 ? `Agent Roster (${sheets.length})` : 'Agent Roster'}>
        <div className="flex flex-col gap-1.5">
          {sheets.map((sheetId, idx) => (
            <CharacterCard
              key={sheetId}
              sheetId={sheetId}
              label={idx === 0 && sheets.length > 1 ? 'Primary character' : 'In-character'}
              onMakePrimary={idx > 0 ? () => handleMakePrimary(sheetId) : undefined}
              onRemove={() => handleRemoveSheet(sheetId)}
            />
          ))}
          <SheetSelect
            value=""
            noneLabel={sheets.length > 0 ? '+ Add another character…' : '+ Assign character…'}
            onChange={(sheet) => handleAddSheet(sheet)}
            className="h-8 text-[12px]"
          />
        </div>
      </Field>
    </div>
  )
}
