import { HelpCircle, Layers, MessageSquare, SlidersHorizontal } from 'lucide-react'
import { Button, Popover } from '../../../ui'

export interface StageUi {
  statesOpen: boolean
  setStatesOpen: (open: boolean) => void
  mediaOpen: boolean
  setMediaOpen: (open: boolean) => void
  showDialogue: boolean
  setShowDialogue: (show: boolean) => void
}

const KEYBIND_HINTS: readonly { keys: string; label: string }[] = [
  { keys: 'Wheel', label: 'Zoom stage toward cursor' },
  { keys: 'Drag / Mid-Drag / Space+Drag', label: 'Pan stage camera' },
  { keys: 'Double-Click / 0 / R', label: 'Reset zoom & pan (100%)' },
  { keys: 'Right-Click Stage', label: 'State art, copy/paste & actions menu' },
  { keys: 'Drop File on Stage', label: 'Import image/GIF/SVG/video to state' },
  { keys: '← / → or [ / ]', label: 'Cycle previous / next state' },
  { keys: 'H / V', label: 'Mirror X / Flip Y active state' },
  { keys: '+ / −', label: 'Zoom in / out' },
  { keys: 'G', label: 'AI Generate active state art' },
  { keys: 'D', label: 'Toggle sample dialogue line' },
  { keys: '1 / 2', label: 'Toggle States / Look & FX slates' },
  { keys: '4', label: 'Toggle the Agent panel' },
  { keys: 'Drag Slate Header → Header', label: 'Stack slates into a tabbed group' }
]

export function StageToggles({ ui }: { ui: StageUi }) {
  return (
    <div className="flex items-center gap-1">
      <Button size="sm" variant="ghost" active={ui.statesOpen} icon={<Layers />} title="States slate [1]" onClick={() => ui.setStatesOpen(!ui.statesOpen)}>
        States
      </Button>
      <Button size="sm" variant="ghost" active={ui.mediaOpen} icon={<SlidersHorizontal />} title="Look & FX slate [2]" onClick={() => ui.setMediaOpen(!ui.mediaOpen)}>
        Look
      </Button>
      <Button size="sm" variant="ghost" active={ui.showDialogue} icon={<MessageSquare />} title="Sample dialogue line [D]" onClick={() => ui.setShowDialogue(!ui.showDialogue)} />
      <Popover
        side="bottom"
        align="end"
        className="w-80 p-2.5"
        title="Mouse gestures & keyboard shortcuts"
        triggerClassName="h-7 w-7 justify-center text-dim hover:text-accent"
        trigger={<HelpCircle className="h-3.5 w-3.5" />}
      >
        <div className="flex flex-col gap-1.5 font-ui text-[10.5px]">
          <span className="border-b border-line/40 pb-1 font-label text-[9.5px] font-bold caps-10 text-accent">Character Studio controls</span>
          {KEYBIND_HINTS.map((h) => (
            <div key={h.keys} className="flex items-center justify-between gap-2">
              <span className="font-data text-[9.5px] text-tint-cyan">{h.keys}</span>
              <span className="text-right text-dim">{h.label}</span>
            </div>
          ))}
        </div>
      </Popover>
    </div>
  )
}
