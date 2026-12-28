import { useState } from 'react'
import {
  Footprints,
  Keyboard,
  Monitor,
  RotateCcw,
  Sparkles
} from 'lucide-react'
import { useGameplaySettings } from './gameplaySettingsStore'
import { Modal, ShellTabs, Button, KeybindRows, CountStepper } from '../../ui'
import { useKeybinds } from '../../../store/keybinds'
import '../playKeybinds'

interface Props {
  open: boolean
  onClose: () => void
}

type TabType = 'controls' | 'keybinds' | 'display' | 'agent'

export function GameplaySettingsModal({ open, onClose }: Props) {
  const [tab, setTab] = useState<TabType>('controls')

  const settings = useGameplaySettings((s) => s.settings)
  const update = useGameplaySettings((s) => s.update)
  const resetKeys = useKeybinds((s) => s.resetGroup)

  return (
    <Modal
      open={open}
      title="GAMEPLAY SETTINGS"
      onClose={onClose}
      wide
      footer={
        <Button variant="primary" size="sm" onClick={onClose}>
          Done
        </Button>
      }
    >
      <div className="flex flex-col gap-4 font-ui select-none">
        <ShellTabs
          value={tab}
          onChange={setTab}
          options={[
            { value: 'controls', label: 'Controls & Mouse', icon: <Footprints className="h-3.5 w-3.5" /> },
            { value: 'keybinds', label: 'Keybinds', icon: <Keyboard className="h-3.5 w-3.5" /> },
            { value: 'display', label: 'Display & HUD', icon: <Monitor className="h-3.5 w-3.5" /> },
            { value: 'agent', label: 'Rules & Agent', icon: <Sparkles className="h-3.5 w-3.5" /> }
          ]}
        />

        {/* TAB 1: CONTROLS & MOUSE */}
        {tab === 'controls' && (
          <div className="flex flex-col gap-3">
            <div className="border border-line/60 tone-panel-60 p-3">
              <span className="font-bold text-ink caps">Primary mouse movement</span>
              <p className="mt-1 text-[11px] leading-relaxed text-dim">
                In CRPG and tabletop tactical games, Left Click is reserved for selecting,
                inspecting, and targeting. Right Click executes character movement.
              </p>
              <div className="mt-2.5 flex gap-2">
                <Button
                  size="sm"
                  variant={settings.mouseMoveButton === 'right' ? 'badge' : 'secondary'}
                  onClick={() => update({ mouseMoveButton: 'right' })}
                >
                  RIGHT-CLICK MOVES (STANDARD)
                </Button>
                <Button
                  size="sm"
                  variant={settings.mouseMoveButton === 'left' ? 'badge' : 'secondary'}
                  onClick={() => update({ mouseMoveButton: 'left' })}
                >
                  LEFT-CLICK MOVES
                </Button>
              </div>
            </div>

            {/* FORCE MOVE MODIFIER */}
            <div className="border border-line/60 tone-panel-60 p-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-bold text-ink">FORCE MOVE MODIFIER (SHIFT)</span>
                  <p className="text-[11px] text-dim">
                    Holding Shift + Right Click moves directly to that spot, ignoring targets,
                    objects, and interaction context menus.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.shiftForceMove}
                  onChange={(e) => update({ shiftForceMove: e.target.checked })}
                  className="h-4 w-4 accent-accent cursor-pointer"
                />
              </div>
            </div>

            {/* INTERACTION RANGE */}
            <div className="border border-line/60 tone-panel-60 p-3">
              <span className="font-bold text-ink caps">Smart interaction approach</span>
              <p className="mt-0.5 text-[11px] text-dim">
                When choosing an action from an interaction menu (Talk, Open, Loot), your
                character automatically pathfinds within 5 ft reach before executing the action.
              </p>
              <div className="mt-2 flex items-center gap-2">
                <span className="border border-accent/60 bg-accent/15 px-2 py-0.5 text-[11px] font-bold text-accent">
                  5 FEET (ADJACENT TILE)
                </span>
              </div>
            </div>

            {/* CAMERA FOLLOW */}
            <div className="border border-line/60 tone-panel-60 p-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-bold text-ink caps">Camera follow player</span>
                  <p className="text-[11px] text-dim">
                    Keep the camera centered on your active character during movement.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.cameraFollow}
                  onChange={(e) => update({ cameraFollow: e.target.checked })}
                  className="h-4 w-4 accent-accent cursor-pointer"
                />
              </div>
            </div>

            {/* MAP KEPT LOADED AROUND THE VIEW AND PARTY */}
            <div className="border border-line/60 tone-panel-60 p-3">
              <div className="flex items-center justify-between">
                <span className="font-bold text-ink caps" title="How far around the screen and the party the map is kept loaded, in steps of 32 tiles. More is smoother when walking far; fewer uses less memory.">
                  Map kept loaded around
                </span>
                <CountStepper value={settings.chunkRing} min={0} max={8} small onChange={(n) => update({ chunkRing: n })} />
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: KEYBINDS */}
        {tab === 'keybinds' && (
          <div className="flex flex-col gap-2">
            <div className="max-h-[340px] overflow-y-auto pr-1">
              <KeybindRows group="play" />
            </div>

            <div className="mt-2 flex justify-start border-t border-line/60 pt-2">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => resetKeys('play')}
                icon={<RotateCcw className="h-3 w-3" />}
                className="text-faint hover:text-alert"
              >
                Reset to Defaults
              </Button>
            </div>
          </div>
        )}

        {/* TAB 3: DISPLAY & HUD */}
        {tab === 'display' && (
          <div className="flex flex-col gap-3">
            <div className="border border-line/60 tone-panel-60 p-3">
              <span className="font-bold text-ink caps">Ambient hud idle transparency</span>
              <p className="mt-0.5 text-[11px] text-dim">
                How translucent dialogue overlays and narration appear when idle.
              </p>
              <div className="mt-2.5 flex items-center gap-3">
                <input
                  type="range"
                  min={20}
                  max={80}
                  step={5}
                  value={settings.ambientOpacity}
                  onChange={(e) => update({ ambientOpacity: Number(e.target.value) })}
                  className="flex-1 accent-accent"
                />
                <span className="w-12 border border-line tone-panel-60 px-2 py-0.5 text-center font-bold text-secondary-ink">
                  {settings.ambientOpacity}%
                </span>
              </div>
            </div>

            <div className="border border-line/60 tone-panel-60 p-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-bold text-ink caps">Speech bubbles always wide</span>
                  <p className="text-[11px] text-dim">
                    Render in-world speech bubbles in wide horizontal format by default.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.bubbleWideDefault}
                  onChange={(e) => update({ bubbleWideDefault: e.target.checked })}
                  className="h-4 w-4 accent-accent cursor-pointer"
                />
              </div>
            </div>

            <div className="border border-line/60 tone-panel-60 p-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-bold text-ink caps">Show combat turn strip</span>
                  <p className="text-[11px] text-dim">
                    Display initiative turn order and action economy bar during combat.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.showCombatQueue}
                  onChange={(e) => update({ showCombatQueue: e.target.checked })}
                  className="h-4 w-4 accent-accent cursor-pointer"
                />
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: RULES & AGENT */}
        {tab === 'agent' && (
          <div className="flex flex-col gap-3">
            <div className="border border-line/60 tone-panel-60 p-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-bold text-ink caps">Auto-pause on dialogue</span>
                  <p className="text-[11px] text-dim">
                    Pause real-time world simulation when an NPC speaks or a decision is required.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.autoPauseOnDialogue}
                  onChange={(e) => update({ autoPauseOnDialogue: e.target.checked })}
                  className="h-4 w-4 accent-accent cursor-pointer"
                />
              </div>
            </div>

            <div className="border border-line/60 tone-panel-60 p-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-bold text-ink caps">Character sheet grounding</span>
                  <p className="text-[11px] text-dim">
                    Inject full character sheets (Identity, Motivations, Speech, D&amp;D Stats)
                    into the LLM agent system prompt.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.characterSheetGrounding}
                  onChange={(e) => update({ characterSheetGrounding: e.target.checked })}
                  className="h-4 w-4 accent-accent cursor-pointer"
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </Modal>
  )
}
