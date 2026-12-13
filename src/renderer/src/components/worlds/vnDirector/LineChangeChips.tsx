import { LogOut, Trash2, Undo2, Users } from 'lucide-react'
import type { StageSlotActor, StageSlotSide, StoryDialogueLine } from '@shared/game/storyboards'
import { cn } from '../../../lib/cn'
import { NamedIcon, openMenu, Popover } from '../../ui'
import { CharacterLookPicker, lookPickerHandlers, type CharacterLookPatch } from './CharacterLookPicker'
import { vnDirectorTool, type VnDirectorToolModal } from './directorTools'
import type { LineChange } from './lineChanges'
import { StageSlotGrid } from './StageSlotGridPicker'

const TONE: Readonly<Record<LineChange['tone'], string>> = {
  on: 'border-tint-cyan/55 bg-tint-cyan/10 text-tint-cyan',
  off: 'border-alert/45 bg-alert/10 text-alert',
  change: 'border-accent/50 bg-accent/10 text-accent'
}

export interface SceneChangeActions {
  onIndex: (idx: number) => void
  onOpenTool: (tool: VnDirectorToolModal) => void
  onSetActorLook: (idx: number, actor: StageSlotActor, patch: CharacterLookPatch) => void
  onPatchEntrance: (idx: number, castId: string, patch: { side?: StageSlotSide } | null) => void
  onToggleExit: (idx: number, side: StageSlotSide) => void
}

function ChipFace({ change }: { change: LineChange }) {
  return (
    <span
      className={cn(
        'inline-flex h-5 max-w-full items-center gap-1 border px-1.5 font-ui text-[9.5px] font-semibold cursor-pointer hover:brightness-125',
        TONE[change.tone]
      )}
    >
      <NamedIcon name={change.icon} className="h-2.5 w-2.5 shrink-0" />
      <span className="truncate">{change.label}</span>
    </span>
  )
}

/** A character change's editor: their look on this line, where their stage direction puts them, exit and remove. */
function CastChangeEditor({ idx, line, change, actor, act }: { idx: number; line: StoryDialogueLine; change: LineChange; actor: StageSlotActor; act: SceneChangeActions }) {
  const entrance = change.entrance
  const own = actor.speaking ? line.speakerExpression : entrance?.expression
  return (
    <div className="flex flex-col gap-2">
      <span className="font-display text-[11px] font-bold text-ink">
        {actor.speakerName || 'Character'} <span className="font-data text-[9.5px] text-faint">line {idx + 1}</span>
      </span>
      <CharacterLookPicker
        sheetId={actor.speakerSheet}
        expression={own}
        flipX={actor.speakerFlipX}
        flipY={actor.speakerFlipY}
        held={own ? null : actor.speakerExpression}
        motion={actor.speakerMotion}
        ownMotion={actor.speaking ? line.speakerMotion : entrance?.motion}
        once={actor.speaking ? line.speakerLookOnce : entrance?.lookOnce}
        {...lookPickerHandlers((patch) => act.onSetActorLook(idx, actor, patch))}
      />
      {entrance && (
        <div className="flex flex-col gap-1">
          <span className="font-label text-[8.5px] font-bold caps-8 text-dim">Stands at</span>
          <StageSlotGrid value={entrance.side} onPick={(side) => act.onPatchEntrance(idx, entrance.castId, { side })} />
        </div>
      )}
      <div className="flex flex-wrap items-center gap-1 border-t border-line/35 pt-1.5">
        {!actor.speaking && (
          <button
            type="button"
            onClick={() => act.onToggleExit(idx, actor.slot)}
            className="inline-flex h-5 items-center gap-1 border border-line/45 tone-well-60 px-1.5 font-ui text-[9.5px] font-semibold text-dim hover:border-alert hover:text-alert cursor-pointer"
          >
            <LogOut className="h-2.5 w-2.5" />
            Exit here
          </button>
        )}
        {entrance && (
          <button
            type="button"
            onClick={() => act.onPatchEntrance(idx, entrance.castId, null)}
            className="inline-flex h-5 items-center gap-1 border border-line/45 tone-well-60 px-1.5 font-ui text-[9.5px] font-semibold text-dim hover:border-alert hover:text-alert cursor-pointer"
          >
            <Trash2 className="h-2.5 w-2.5" />
            Remove direction
          </button>
        )}
        <button
          type="button"
          onClick={() => act.onOpenTool('cast')}
          className="inline-flex h-5 items-center gap-1 border border-line/45 tone-well-60 px-1.5 font-ui text-[9.5px] font-semibold text-dim hover:border-accent hover:text-ink cursor-pointer"
        >
          <Users className="h-2.5 w-2.5" />
          Cast slate
        </button>
      </div>
    </div>
  )
}

function ChangeChip({ idx, line, change, act }: { idx: number; line: StoryDialogueLine; change: LineChange; act: SceneChangeActions }) {
  const exitSide = change.exitSide
  if (change.actor && change.tone !== 'off') {
    const actor = change.actor
    return (
      <Popover side="top" align="start" className="w-72 p-2" trigger={<ChipFace change={change} />}>
        <CastChangeEditor idx={idx} line={line} change={change} actor={actor} act={act} />
      </Popover>
    )
  }
  if (exitSide) {
    return (
      <Popover side="top" align="start" className="w-48 p-2" trigger={<ChipFace change={change} />}>
        {(close) => (
          <button
            type="button"
            onClick={() => {
              act.onToggleExit(idx, exitSide)
              close()
            }}
            className="inline-flex h-6 w-full items-center gap-1 border border-line/45 tone-well-60 px-2 font-ui text-[10px] font-semibold text-dim hover:border-accent hover:text-ink cursor-pointer"
          >
            <Undo2 className="h-3 w-3" />
            Keep on stage
          </button>
        )}
      </Popover>
    )
  }
  const tool = change.tool
  return (
    <button
      type="button"
      title={tool ? `Open ${vnDirectorTool(tool).label}` : change.label}
      onClick={() => tool && act.onOpenTool(tool)}
      onContextMenu={(e) =>
        tool && openMenu(e, change.label, [{ label: `Open ${vnDirectorTool(tool).label}`, icon: <NamedIcon name={vnDirectorTool(tool).icon} className="h-3.5 w-3.5" />, onSelect: () => act.onOpenTool(tool) }])
      }
      className="flex max-w-full"
    >
      <ChipFace change={change} />
    </button>
  )
}

/**
 * Everything one line changes on stage (characters entering, moving, changing look or exiting, effects on/off,
 * impacts, props, backdrop, camera, audio, text box) as compact chips, shown under that line in the beat rail.
 * Clicking a chip selects its line; character chips edit that line's look and stage direction, the rest open the
 * slate that edits them.
 */
export function LineChangeChips({
  idx,
  line,
  changes,
  act
}: {
  idx: number
  line: StoryDialogueLine
  changes: readonly LineChange[]
  act: SceneChangeActions
}) {
  if (!changes.length) return null
  return (
    <div onClickCapture={() => act.onIndex(idx)} className="flex flex-wrap items-center gap-0.5 pb-1 pl-7 pr-1">
      {changes.map((c) => (
        <ChangeChip key={c.key} idx={idx} line={line} change={c} act={act} />
      ))}
    </div>
  )
}
