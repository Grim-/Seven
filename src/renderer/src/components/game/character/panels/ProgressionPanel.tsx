import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Progression } from '@shared/game/components'
import { Button, CountStepper, StatusBadge } from '../../../ui'
import { GameBar, GamePanel } from '../../../../game/ui'
import { EffectTokenButton } from '../../effects/EffectTokenButton'
import { ClassesSection } from './ClassesPanel'
import { SkillsSection } from './SkillsPanel'
import { registerComponentPanel, type PanelProps } from './registry'

function LevelSection({ comp, changed }: PanelProps<Progression>) {
  const [award, setAward] = useState<number>(100)
  const needed = comp.xpNeeded()
  const unspent = comp.unspent
  return (
    <GamePanel
      title="Level & XP"
      aside={`Proficiency +${comp.proficiency()}`}
      action={unspent > 0 ? <StatusBadge tone="busy">{`${unspent} unspent`}</StatusBadge> : undefined}
      bodyClassName="gap-2 p-2.5 [--tone:var(--color-accent)]"
    >
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1.5">
          <span className="font-label text-[10px] font-bold caps-12 text-accent">Lv</span>
          <CountStepper
            small
            value={comp.level}
            min={1}
            max={999}
            onChange={(next) => {
              comp.setLevel(next)
              changed()
            }}
          />
        </div>

        <div className="flex min-w-[7rem] flex-1 items-center gap-2">
          <GameBar value={comp.xp} max={Math.max(1, needed)} colour={null} size="sm" className="flex-1" />
          <span className="shrink-0 font-data text-[11px] tabular-nums text-dim">{comp.atCap() ? `${comp.xp} · max` : `${comp.xp}/${needed}`}</span>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <EffectTokenButton
            name="xp"
            spec={{ kind: 'number', default: 100, min: 1, description: 'XP to award.' }}
            value={award}
            onChange={(v) => setAward(Math.max(1, Number(v || 100)))}
          />
          <Button
            size="sm"
            variant="primary"
            icon={<Plus />}
            title="Award XP. With one class the new level goes to it; with several it waits as an unspent level."
            onClick={() => {
              comp.grantXp(award, 'sheet')
              changed()
            }}
          >
            XP
          </Button>
        </div>
      </div>
    </GamePanel>
  )
}

function ProgressionPanel(props: PanelProps<Progression>) {
  return (
    <>
      <LevelSection {...props} />
      <ClassesSection {...props} />
      <SkillsSection {...props} />
    </>
  )
}

registerComponentPanel(Progression.type, { Panel: ProgressionPanel })
