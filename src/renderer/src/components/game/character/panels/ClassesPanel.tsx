import { useState } from 'react'
import { Check, Plus, SlidersHorizontal, Trash2, X } from 'lucide-react'
import { CLASS_GRANT_COSTS, Progression, type CharacterClass, type ClassGrantCost } from '@shared/game/components'
import { CLASS_TEMPLATES } from '@shared/game/defs'
import {
  AlertBox,
  Button,
  CountStepper,
  ListRow,
  Modal,
  RowAction,
  StatusBadge,
  Segmented,
  Toggle,
  TraitChips,
  confirmDelete,
  type ShellTrait
} from '../../../ui'
import { BrowsePick, type BrowseOption } from '../../../ui/BrowsePick'
import { GameArtTile, GamePanel } from '../../../../game/ui'
import { cn } from '../../../../lib/cn'
import { useGameDefs } from '../../useGameDefs'
import type { PanelProps } from './registry'

const COST_OPTIONS = CLASS_GRANT_COSTS.map((c) => ({ value: c.id, label: c.label, hint: `Granting or raising a class: ${c.hint}` }))

export function ClassesSection({ comp, changed }: PanelProps<Progression>) {
  const defs = useGameDefs(CLASS_TEMPLATES).list ?? []
  const [pickId, setPickId] = useState<string | null>(null)
  const [bypassLock, setBypassLock] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [cost, setCost] = useState<ClassGrantCost>('free')
  const [grantLevel, setGrantLevel] = useState(1)
  const [inspectId, setInspectId] = useState<string | null>(null)

  const unlockCheck = pickId ? comp.canUnlock(pickId, { bypassConditions: bypassLock }) : null
  const inspected = inspectId ? comp.byId(inspectId) : null
  const inspectedDef = inspected?.def() ?? null

  const classOptions: BrowseOption[] = defs
    .filter((d) => !comp.hasClass(d.id))
    .map((d) => {
      const check = comp.canUnlock(d.id)
      const parent = String(d.values.parentClass || '')
      const group = !check.ok && !bypassLock ? 'Locked' : parent ? 'Specializations' : 'Classes'
      const note = !check.ok && check.reasons.length ? `Requires: ${check.reasons.join('; ')}` : d.notes || undefined
      return { value: d.id, label: parent ? `${d.name} (${parent})` : d.name, group, note }
    })

  return (
    <GamePanel
      title="Classes & Specializations"
      aside={comp.held.length ? `${comp.held.length} held` : 'classless'}
      action={<Segmented value={cost} options={COST_OPTIONS} onChange={setCost} />}
      bodyClassName="gap-2 p-2.5"
    >
      {comp.pendingUnlocks.length > 0 && (
        <div className="flex flex-col border border-accent/50 bg-accent/[0.06]">
          {comp.pendingUnlocks.map((offer) => (
            <ListRow
              key={offer.classId}
              active
              title={`Clutch unlock: ${offer.label}`}
              subtitle={`${offer.signal} — ${offer.prompt}`}
              onClick={() => undefined}
              actions={
                <div className="flex items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="primary"
                    icon={<Check />}
                    onClick={() => {
                      const res = comp.acceptUnlock(offer.classId, { cost })
                      if (!res.ok) setError((res.reasons ?? ['Could not unlock class.']).join('; '))
                      else {
                        setError(null)
                        changed()
                      }
                    }}
                  >
                    Unlock
                  </Button>
                  <RowAction
                    icon={<X />}
                    title="Dismiss"
                    onClick={() => {
                      comp.dismissUnlock(offer.classId)
                      changed()
                    }}
                  />
                </div>
              }
            />
          ))}
        </div>
      )}

      {error && <AlertBox>{error}</AlertBox>}

      {comp.held.length === 0 ? (
        <span className="font-ui text-[11.5px] text-faint">No classes yet — works classless, or add one or more below.</span>
      ) : (
        <div className="flex flex-col gap-1.5">
          {comp.held.map((cls: CharacterClass) => {
            const def = cls.def()
            const restrictions = cls.restrictionReasons()
            const restricted = restrictions.length > 0
            const tags: ShellTrait[] = [
              ...(def?.parentClass ? [{ key: 'parent', label: def.parentClass, tone: 'busy' as const }] : []),
              ...cls.grantedTags().map((t) => ({ key: `tag:${t}`, label: t, tone: 'idle' as const }))
            ]

            return (
              <div
                key={cls.uid}
                className={cn(
                  'flex flex-col gap-1 border tone-panel-40 px-2.5 py-1.5',
                  restricted ? 'border-warn/50' : 'border-line/45'
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <GameArtTile image={def?.image || ''} label={cls.title} category="class" size="xs" />
                    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                      <span className="text-[13px] font-semibold text-ink">
                        {cls.title}
                      </span>
                      <StatusBadge tone={restricted ? 'warn' : 'ok'}>{restricted ? 'Restricted' : 'Active'}</StatusBadge>
                      {tags.length > 0 && <TraitChips traits={tags} />}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1 [--tone:var(--color-accent)]">
                    <span className="font-label text-[10px] caps text-faint">Lv</span>
                    <CountStepper
                      small
                      value={cls.level}
                      min={1}
                      max={999}
                      onChange={(next) => {
                        const done = comp.levelClass(cls.id, next, { cost, reason: 'sheet' })
                        if (done !== true) return setError(done)
                        setError(null)
                        changed()
                      }}
                    />
                    <RowAction icon={<SlidersHorizontal />} title="View milestones" onClick={() => setInspectId(cls.id)} />
                    <RowAction
                      danger
                      icon={<Trash2 />}
                      title="Permanently lose class"
                      onClick={() =>
                        confirmDelete(
                          `Lose ${cls.title}?`,
                          `Permanently remove ${cls.title}? Non-permanent stats, skills, traits, and abilities from this class will be removed.`,
                          async () => {
                            comp.loseClass(cls.id, 'user_removed')
                            changed()
                          },
                          undefined,
                          'Remove Class'
                        )
                      }
                    />
                  </div>
                </div>

                {def?.description && (
                  <p className="m-0 text-[11.5px] leading-snug text-dim">{def.description}</p>
                )}

                {restricted && (
                  <div className="border-t border-warn/30 pt-1 font-ui text-[11px] text-warn">
                    Restricted: {restrictions.join('; ')}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {classOptions.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-t border-line/35 pt-2">
          <BrowsePick
            value={pickId}
            options={classOptions}
            placeholder="Pick a class or specialization…"
            onChange={(id) => {
              setPickId(id)
              setError(null)
            }}
            className="min-w-[14rem] flex-1"
          />
          <div className="flex items-center gap-1 [--tone:var(--color-accent)]" title="Class level to grant it at">
            <span className="font-label text-[10px] caps text-faint">at Lv</span>
            <CountStepper small value={grantLevel} min={1} max={999} onChange={setGrantLevel} />
          </div>
          <Toggle checked={bypassLock} onChange={setBypassLock} label="Override requirements" />
          <Button
            size="sm"
            variant="primary"
            disabled={!pickId || !unlockCheck?.ok}
            icon={<Plus />}
            onClick={() => {
              if (!pickId) return
              const res = comp.grantClass(pickId, { level: grantLevel, cost, bypassConditions: bypassLock, reason: 'sheet_add' })
              if (!res.ok) {
                setError((res.reasons ?? ['Requirements not met.']).join('; '))
                return
              }
              setPickId(null)
              setError(null)
              changed()
            }}
          >
            Gain Class
          </Button>
        </div>
      )}

      <Modal open={Boolean(inspected && inspectedDef)} onClose={() => setInspectId(null)} title={inspected ? `${inspected.title} Milestones` : ''}>
        {inspected && inspectedDef && (
          <div className="flex flex-col gap-2">
            {inspectedDef.description && (
              <p className="m-0 border-l-2 border-accent/50 pl-2.5 text-[12px] leading-relaxed text-dim">
                {inspectedDef.description}
              </p>
            )}
            <div className="flex flex-col">
              {inspectedDef.rewards.length === 0 ? (
                <p className="text-[12.5px] text-dim">No milestone rewards configured on this class yet.</p>
              ) : (
                inspectedDef.rewards.map((r) => {
                  const earned = inspected.level >= r.level
                  return (
                    <ListRow
                      key={r.level}
                      active={earned}
                      title={`Level ${r.level}${r.permanent ? ' · Permanent' : ''}`}
                      subtitle={r.summary || 'Class milestone'}
                      meta={<StatusBadge tone={earned ? 'ok' : 'idle'}>{earned ? 'Earned' : 'Locked'}</StatusBadge>}
                      onClick={() => undefined}
                    />
                  )
                })
              )}
            </div>
          </div>
        )}
      </Modal>
    </GamePanel>
  )
}

