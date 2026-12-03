import { currentToolName } from '@shared/toolnames'
import type { ModuleToolInfo } from '@shared/types'
import { cn } from '../../lib/cn'
import { openMenu, type MenuItem } from '../ui'
import { groupToolsByCategory, hasToolCategories } from './toolCategories'

interface ToolCategoryTogglesProps {
  tools: readonly ModuleToolInfo[]
  offTools: readonly string[]
  onChangeOffTools: (next: string[]) => void
}

function setMany(offTools: readonly string[], names: readonly string[], turnOn: boolean): string[] {
  const target = new Set(names.map(currentToolName))
  const cleaned = offTools.filter((n) => !target.has(currentToolName(n)))
  return turnOn ? cleaned : [...cleaned, ...names]
}

export function ToolCategoryToggles({ tools, offTools, onChangeOffTools }: ToolCategoryTogglesProps) {
  const isOff = (name: string) => offTools.some((n) => currentToolName(n) === name)
  const toggleOne = (name: string) => onChangeOffTools(setMany(offTools, [name], isOff(name)))
  const toggleSection = (sectionTools: readonly ModuleToolInfo[]) => {
    const names = sectionTools.map((t) => t.name)
    const allOn = sectionTools.every((t) => !isOff(t.name))
    onChangeOffTools(setMany(offTools, names, !allOn))
  }

  const sectionMenu = (sectionTools: readonly ModuleToolInfo[]): MenuItem[] => {
    const names = sectionTools.map((t) => t.name)
    const onCount = sectionTools.filter((t) => !isOff(t.name)).length
    return [
      { label: `Turn all on (${names.length})`, disabled: onCount === names.length, onSelect: () => onChangeOffTools(setMany(offTools, names, true)) },
      { label: `Turn all off (${names.length})`, disabled: onCount === 0, onSelect: () => onChangeOffTools(setMany(offTools, names, false)) }
    ]
  }

  const renderChip = (t: ModuleToolInfo, sectionTools?: readonly ModuleToolInfo[]) => {
    const off = isOff(t.name)
    return (
      <button
        key={t.name}
        type="button"
        title={`${t.description}\n\n${off ? 'Off for this agent. Click to turn on.' : 'Click to turn off for this agent.'}`}
        onClick={() => toggleOne(t.name)}
        onContextMenu={(e) => {
          const items: MenuItem[] = [
            { label: off ? 'Turn on' : 'Turn off', onSelect: () => toggleOne(t.name) }
          ]
          if (sectionTools && sectionTools.length > 1) {
            items.push({ label: '', separator: true }, ...sectionMenu(sectionTools))
          }
          openMenu(e, t.name, items)
        }}
        className={cn(
          'border px-1.5 py-0.5 font-ui text-[10.5px] transition-colors',
          off ? 'border-line/40 text-faint line-through hover:border-line-hover' : 'border-secondary/40 text-secondary hover:border-secondary'
        )}
      >
        {t.name}
      </button>
    )
  }

  if (!hasToolCategories(tools)) {
    return <div className="mt-1.5 flex flex-wrap gap-1">{tools.map((t) => renderChip(t))}</div>
  }

  const groups = groupToolsByCategory(tools)
  return (
    <div className="mt-2 flex flex-col gap-1.5">
      {groups.map((g) => {
        const label = g.category ?? 'Other'
        const total = g.tools.length
        const onCount = g.tools.filter((t) => !isOff(t.name)).length
        const allOn = onCount === total
        const noneOn = onCount === 0
        const partial = !allOn && !noneOn
        return (
          <div key={g.category ?? '__other__'} className="flex flex-col gap-1 border-t border-line/25 pt-1.5 first:border-t-0 first:pt-0">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                title={allOn ? `All ${total} on. Click to turn section off.` : `${onCount} of ${total} on. Click to turn section on.`}
                onClick={() => toggleSection(g.tools)}
                onContextMenu={(e) => openMenu(e, label, sectionMenu(g.tools))}
                className={cn(
                  'inline-flex items-center gap-1.5 border px-1.5 py-0.5 font-label text-[10px] caps-10 transition-colors',
                  allOn && 'border-secondary/35 text-ink hover:border-secondary',
                  partial && 'border-accent/50 bg-accent/10 text-accent hover:border-accent',
                  noneOn && 'border-line/35 text-faint line-through hover:border-line-hover'
                )}
              >
                <span>{label}</span>
                <span
                  className={cn(
                    'font-ui text-[9.5px] no-underline',
                    allOn && 'text-secondary',
                    partial && 'text-accent',
                    noneOn && 'text-faint'
                  )}
                >
                  {onCount}/{total}
                </span>
              </button>
            </div>
            <div className="flex flex-wrap gap-1">{g.tools.map((t) => renderChip(t, g.tools))}</div>
          </div>
        )
      })}
    </div>
  )
}
