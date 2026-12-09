import { useState, type ReactNode } from 'react'
import { AlignCenter, AlignLeft, AlignRight, RotateCcw } from 'lucide-react'
import {
  cleanStageTextLayout,
  type StageNameCase,
  type StageNamePlateMode,
  type StageTextAlign,
  type StageTextBorderSides,
  type StageTextBoxStyle,
  type StageTextLayout,
  type StageTextPreset,
  type StageTextStyle
} from '@shared/game/storyboards'
import { cn } from '../../../lib/cn'
import { Segmented } from '../../ui/Segmented'
import { NumCell, STYLE_FONTS, STYLE_WEIGHTS, StyleGroup, StyleRow, styleChipCls, ToneSwatches } from './styleControls'

const PRESETS: readonly { value: StageTextPreset; label: string }[] = [
  { value: 'bottom', label: 'Bottom' },
  { value: 'top', label: 'Top' },
  { value: 'center', label: 'Center' },
  { value: 'left', label: 'Left' },
  { value: 'right', label: 'Right' },
  { value: 'free', label: 'Free' },
  { value: 'hidden', label: 'Hidden' }
]

const FEELS: readonly { value: StageTextStyle; label: string }[] = [
  { value: 'plaque', label: 'Plaque' },
  { value: 'subtle', label: 'Subtle' },
  { value: 'dramatic', label: 'Dramatic' },
  { value: 'bubble', label: 'Bubble' },
  { value: 'banner', label: 'Banner' },
  { value: 'minimal', label: 'Minimal' }
]

const SIDES: readonly { value: StageTextBorderSides; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'top', label: 'Top' },
  { value: 'bottom', label: 'Bottom' },
  { value: 'y', label: 'Top+Bot' },
  { value: 'x', label: 'Sides' },
  { value: 'left', label: 'Left' },
  { value: 'none', label: 'None' }
]

const NAME_CASES: readonly { value: StageNameCase; label: string }[] = [
  { value: 'default', label: 'As Typed' },
  { value: 'title', label: 'Title' },
  { value: 'upper', label: 'UPPER' },
  { value: 'lower', label: 'lower' }
]

const PLATES: readonly { value: StageNamePlateMode; label: string }[] = [
  { value: 'tab', label: 'Tab' },
  { value: 'plain', label: 'Plain Text' },
  { value: 'hidden', label: 'Hidden' }
]

const ALIGNS: readonly { value: StageTextAlign; icon: typeof AlignLeft }[] = [
  { value: 'left', icon: AlignLeft },
  { value: 'center', icon: AlignCenter },
  { value: 'right', icon: AlignRight }
]

function TriState({ value, onChange }: { value?: boolean; onChange: (v: boolean | undefined) => void }) {
  return (
    <div className="inline-flex gap-0.5">
      {([
        ['Preset', undefined],
        ['On', true],
        ['Off', false]
      ] as const).map(([lbl, val]) => (
        <button key={lbl} type="button" onClick={() => onChange(val)} className={styleChipCls(value === val)}>
          {lbl}
        </button>
      ))}
    </div>
  )
}

type DialogueBoxTab = 'layout' | 'box' | 'type' | 'pacing'

let rememberedTab: DialogueBoxTab = 'layout'

/**
 * Full dialogue box styling, split into tabs: Layout (placement, size, padding), Box & Colors (feel, fill, border,
 * corners, shadow), Typography (body text and name plate) and, when `pacing` is given, Pacing & Reveal.
 * `toolbar` sits under the heading (presets, apply-to-scope). Shared by the on-stage "Style" pop-out and the slates.
 */
export function DialogueBoxStyleEditor({
  value,
  onChange,
  heading,
  toolbar,
  pacing,
  pacingMarked = false
}: {
  value?: StageTextLayout | null
  onChange: (next: StageTextLayout | undefined) => void
  heading?: string
  toolbar?: ReactNode
  pacing?: ReactNode
  /** Mark the Pacing tab as holding a setting of its own. */
  pacingMarked?: boolean
}) {
  const layout: StageTextLayout = value ?? { preset: 'bottom' }
  const box: StageTextBoxStyle = layout.box ?? {}
  const [tabState, setTabState] = useState<DialogueBoxTab>(rememberedTab)
  const tab = tabState === 'pacing' && !pacing ? 'layout' : tabState
  const setTab = (next: DialogueBoxTab) => {
    rememberedTab = next
    setTabState(next)
  }

  const commit = (next: StageTextLayout) => onChange(cleanStageTextLayout(next))
  const patch = (p: Partial<StageTextLayout>) => commit({ ...layout, ...p })
  const patchBox = (p: Partial<StageTextBoxStyle>) => commit({ ...layout, box: { ...box, ...p } })
  const hidden = layout.preset === 'hidden'

  const tabs: { value: DialogueBoxTab; label: string; hint: string }[] = [
    { value: 'layout', label: 'Layout', hint: 'Placement, size and padding' },
    { value: 'box', label: 'Box & Colors', hint: 'Feel, fill, border, corners, shadow' },
    { value: 'type', label: 'Typography', hint: 'Body text and name plate' },
    ...(pacing ? [{ value: 'pacing' as const, label: 'Pacing', hint: 'Text reveal, pauses and auto-advance' }] : [])
  ]

  return (
    <div className="flex flex-col gap-2.5 font-ui text-[10.5px]">
      <div className="flex items-center justify-between gap-2">
        <span className="font-label text-[9.5px] font-bold caps-8 text-accent">{heading ?? 'Dialogue Box Style'}</span>
        {value && tab !== 'pacing' && (
          <button
            type="button"
            onClick={() => onChange(undefined)}
            className="inline-flex items-center gap-1 text-[10px] font-semibold text-dim hover:text-accent cursor-pointer"
          >
            <RotateCcw className="h-2.5 w-2.5" /> Reset Style
          </button>
        )}
      </div>

      {toolbar}

      <Segmented value={tab} options={tabs} onChange={setTab} marked={pacingMarked ? ['pacing'] : []} />

      {tab === 'pacing' && pacing}

      {tab === 'layout' && (
      <StyleGroup title="Placement">
        <div className="flex flex-wrap gap-1">
          {PRESETS.map((pr) => (
            <button
              key={pr.value}
              type="button"
              onClick={() =>
                patch({ preset: pr.value, ...(pr.value === 'free' && layout.x === undefined ? { x: 50, y: 78 } : {}) })
              }
              className={styleChipCls(layout.preset === pr.value)}
            >
              {pr.label}
            </button>
          ))}
        </div>
        {!hidden && (
          <div className="grid grid-cols-2 gap-2">
            <NumCell label="Width %" value={layout.widthPct ?? 78} min={22} max={96} onChange={(widthPct) => patch({ widthPct })} />
            <NumCell
              label="Max Width px"
              value={box.maxWidthPx ?? 768}
              min={240}
              max={1600}
              step={10}
              onChange={(maxWidthPx) => patchBox({ maxWidthPx })}
            />
            {layout.preset === 'free' && (
              <>
                <NumCell label="X %" value={Math.round(layout.x ?? 50)} min={4} max={96} onChange={(x) => patch({ x })} />
                <NumCell label="Y %" value={Math.round(layout.y ?? 78)} min={6} max={94} onChange={(y) => patch({ y })} />
              </>
            )}
            <NumCell label="Padding X px" value={box.padXPx ?? 28} min={0} max={80} onChange={(padXPx) => patchBox({ padXPx })} />
            <NumCell label="Padding Y px" value={box.padYPx ?? 20} min={0} max={64} onChange={(padYPx) => patchBox({ padYPx })} />
            <NumCell
              label="Min Height px"
              value={box.minHeightPx ?? 0}
              min={0}
              max={320}
              onChange={(minHeightPx) => patchBox({ minHeightPx })}
            />
          </div>
        )}
      </StyleGroup>
      )}

      {hidden && (tab === 'box' || tab === 'type') && (
        <p className="text-[10.5px] text-faint">The dialogue box is hidden. Pick a placement under Layout to style it.</p>
      )}

      {!hidden && tab === 'box' && (
          <StyleGroup title="Box">
            <div className="grid grid-cols-[3.5rem_1fr] gap-x-1.5 gap-y-1.5">
              <StyleRow label="Feel">
                {FEELS.map((f) => (
                  <button
                    key={f.value}
                    type="button"
                    onClick={() => patch({ style: f.value === 'plaque' ? undefined : f.value })}
                    className={styleChipCls((layout.style ?? 'plaque') === f.value, 'cyan')}
                  >
                    {f.label}
                  </button>
                ))}
              </StyleRow>
              <StyleRow label="Fill">
                <ToneSwatches allowBg value={box.fillTone} onChange={(fillTone) => patchBox({ fillTone })} />
              </StyleRow>
              <StyleRow label="Border">
                <ToneSwatches
                  value={box.borderTone}
                  onChange={(t) => patchBox({ borderTone: t })}
                />
              </StyleRow>
              <StyleRow label="Sides">
                {SIDES.map((s) => (
                  <button
                    key={s.value}
                    type="button"
                    onClick={() => patchBox({ borderSides: box.borderSides === s.value ? undefined : s.value })}
                    className={styleChipCls(box.borderSides === s.value)}
                  >
                    {s.label}
                  </button>
                ))}
              </StyleRow>
              <StyleRow label="Shadow">
                <TriState value={box.shadow} onChange={(shadow) => patchBox({ shadow })} />
              </StyleRow>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <NumCell
                label="Fill Opacity %"
                value={Math.round((box.fillOpacity ?? 0.85) * 100)}
                min={0}
                max={100}
                onChange={(v) => patchBox({ fillOpacity: v / 100 })}
              />
              <NumCell label="Blur px" value={box.blurPx ?? 0} min={0} max={24} onChange={(blurPx) => patchBox({ blurPx })} />
              <NumCell label="Border px" value={box.borderPx ?? 2} min={0} max={8} onChange={(borderPx) => patchBox({ borderPx })} />
              <NumCell label="Corners px" value={box.radiusPx ?? 0} min={0} max={40} onChange={(radiusPx) => patchBox({ radiusPx })} />
            </div>
          </StyleGroup>
      )}

      {!hidden && tab === 'type' && (
        <>
          <StyleGroup title="Body Text">
            <div className="grid grid-cols-[3.5rem_1fr] gap-x-1.5 gap-y-1.5">
              <StyleRow label="Font">
                {STYLE_FONTS.map((f) => (
                  <button
                    key={f.value}
                    type="button"
                    onClick={() => patch({ font: f.value === 'serif' ? undefined : f.value })}
                    className={cn(styleChipCls((layout.font ?? 'serif') === f.value), f.cls)}
                  >
                    {f.label}
                  </button>
                ))}
              </StyleRow>
              <StyleRow label="Weight">
                {STYLE_WEIGHTS.map((w) => (
                  <button
                    key={w.value}
                    type="button"
                    onClick={() => patchBox({ textWeight: box.textWeight === w.value ? undefined : w.value })}
                    className={styleChipCls(box.textWeight === w.value)}
                  >
                    {w.label}
                  </button>
                ))}
              </StyleRow>
              <StyleRow label="Italic">
                <TriState value={box.italic} onChange={(italic) => patchBox({ italic })} />
              </StyleRow>
              <StyleRow label="Color">
                <ToneSwatches
                  value={layout.textTone}
                  onChange={(t) => patch({ textTone: t })}
                />
              </StyleRow>
              <StyleRow label="Align">
                <div className="inline-flex border border-line/45">
                  {ALIGNS.map(({ value: a, icon: Icon }) => (
                    <button
                      key={a}
                      type="button"
                      onClick={() => patch({ align: a === 'left' ? undefined : a })}
                      className={cn(
                        'flex h-6 w-6 items-center justify-center cursor-pointer',
                        (layout.align ?? 'left') === a ? 'bg-accent/20 text-accent' : 'tone-panel-80 text-dim hover:text-ink'
                      )}
                    >
                      <Icon className="h-3 w-3" />
                    </button>
                  ))}
                </div>
              </StyleRow>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <NumCell label="Size px" value={box.textSizePx ?? 16} min={10} max={48} onChange={(textSizePx) => patchBox({ textSizePx })} />
              <NumCell
                label="Line Height"
                value={box.lineHeight ?? 1.6}
                min={1}
                max={2.4}
                step={0.05}
                onChange={(lineHeight) => patchBox({ lineHeight })}
              />
              <NumCell
                label="Spacing px"
                value={box.letterSpacingPx ?? 0}
                min={-2}
                max={8}
                step={0.5}
                onChange={(letterSpacingPx) => patchBox({ letterSpacingPx })}
              />
            </div>
          </StyleGroup>

          <StyleGroup title="Name Plate">
            <div className="grid grid-cols-[3.5rem_1fr] gap-x-1.5 gap-y-1.5">
              <StyleRow label="Plate">
                {PLATES.map((p) => (
                  <button
                    key={p.value}
                    type="button"
                    onClick={() => patchBox({ namePlate: p.value === 'tab' ? undefined : p.value })}
                    className={styleChipCls((box.namePlate ?? 'tab') === p.value)}
                  >
                    {p.label}
                  </button>
                ))}
              </StyleRow>
              {box.namePlate !== 'hidden' && (
                <>
                  <StyleRow label="Font">
                    {STYLE_FONTS.map((f) => (
                      <button
                        key={f.value}
                        type="button"
                        onClick={() => patchBox({ nameFont: box.nameFont === f.value ? undefined : f.value })}
                        className={cn(styleChipCls(box.nameFont === f.value), f.cls)}
                      >
                        {f.label}
                      </button>
                    ))}
                  </StyleRow>
                  <StyleRow label="Weight">
                    {STYLE_WEIGHTS.map((w) => (
                      <button
                        key={w.value}
                        type="button"
                        onClick={() => patchBox({ nameWeight: box.nameWeight === w.value ? undefined : w.value })}
                        className={styleChipCls(box.nameWeight === w.value)}
                      >
                        {w.label}
                      </button>
                    ))}
                  </StyleRow>
                  <StyleRow label="Case">
                    {NAME_CASES.map((nc) => (
                      <button
                        key={nc.value}
                        type="button"
                        onClick={() => patch({ nameCase: nc.value === 'default' ? undefined : nc.value })}
                        className={styleChipCls((layout.nameCase ?? 'default') === nc.value)}
                      >
                        {nc.label}
                      </button>
                    ))}
                  </StyleRow>
                  <StyleRow label="Color">
                    <ToneSwatches
                      value={layout.nameTone}
                      onChange={(t) => patch({ nameTone: t })}
                    />
                  </StyleRow>
                  {(box.namePlate ?? 'tab') === 'tab' && (
                    <>
                      <StyleRow label="Plate Fill">
                        <ToneSwatches allowBg value={box.namePlateTone} onChange={(namePlateTone) => patchBox({ namePlateTone })} />
                      </StyleRow>
                      <StyleRow label="Plate Line">
                        <ToneSwatches
                          value={box.namePlateBorderTone}
                          onChange={(t) =>
                            patchBox({ namePlateBorderTone: t })
                          }
                        />
                      </StyleRow>
                    </>
                  )}
                </>
              )}
            </div>
            {box.namePlate !== 'hidden' && (
              <div className="grid grid-cols-3 gap-2">
                <NumCell label="Size px" value={box.nameSizePx ?? 15} min={10} max={48} onChange={(nameSizePx) => patchBox({ nameSizePx })} />
                <NumCell
                  label="Spacing px"
                  value={box.nameLetterSpacingPx ?? 0.5}
                  min={-2}
                  max={8}
                  step={0.5}
                  onChange={(nameLetterSpacingPx) => patchBox({ nameLetterSpacingPx })}
                />
                {(box.namePlate ?? 'tab') === 'tab' && (
                  <NumCell
                    label="Plate Opacity %"
                    value={Math.round((box.namePlateOpacity ?? 0.85) * 100)}
                    min={0}
                    max={100}
                    onChange={(v) => patchBox({ namePlateOpacity: v / 100 })}
                  />
                )}
              </div>
            )}
          </StyleGroup>
        </>
      )}
    </div>
  )
}
