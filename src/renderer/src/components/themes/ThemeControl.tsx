import { useRef, useState } from 'react'
import { Check, Palette, SlidersHorizontal } from 'lucide-react'
import { DEFAULT_THEME_ID } from '@shared/theme'
import { useThemes, useActiveTheme, applyTheme } from '../../store/themes'
import { useApp } from '../../store/app'
import { useAgents } from '../../store/agents'
import { cn } from '../../lib/cn'
import { FloatLayer } from '../ui'
import { Swatches, openThemeStudioSlate } from './Themes'
import { useAgentIdOf, useFocusedConversation } from '../../lib/conversation'

function useOverride(): string | null {
  const { theme, ambience } = useActiveTheme()
  const fallback = useApp((s) => s.settings?.defaultTheme ?? DEFAULT_THEME_ID)
  const agentId = useAgentIdOf(useFocusedConversation())
  const agentTheme = useAgents((s) => s.list.find((a) => a.id === agentId)?.theme ?? null)
  if (theme.id === fallback) return null
  if (ambience.theme === theme.id) return `This chat shows ${theme.name}: the agent changed it for a while.`
  if (agentTheme === theme.id) return `This chat shows ${theme.name}: its agent has its own theme.`
  return null
}

export function ThemeList({ className }: { className?: string }) {
  const list = useThemes((s) => s.list)
  const current = useApp((s) => s.settings?.defaultTheme ?? DEFAULT_THEME_ID)
  const switching = useThemes((s) => s.switching)
  const override = useOverride()
  return (
    <div className={cn('flex min-h-0 flex-col gap-1', className)}>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {list.map((t) => (
          <button
            key={t.id}
            onClick={() => applyTheme(t.id)}
            disabled={switching}
            title={t.description || t.name}
            className={cn('flex w-full items-center gap-2.5 px-2 py-1.5 text-left normal-case tracking-normal disabled:cursor-wait disabled:opacity-60', t.id === current ? 'bg-accent/10 text-ink' : 'text-ink/80 hover:bg-ink/[0.04]')}
          >
            <Swatches theme={t} />
            <span className="min-w-0 flex-1 truncate font-body text-[12.5px]">{t.name}</span>
            {t.id === current && <Check className="h-3.5 w-3.5 shrink-0 text-accent" />}
          </button>
        ))}
      </div>
      {override && <div className="px-2 font-body text-[11px] normal-case tracking-normal text-faint">{override}</div>}
    </div>
  )
}

export function ThemeGlance() {
  return <ThemeList className="h-full" />
}

export function ThemeButton() {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  return (
    <div ref={box} className="relative flex items-center">
      <button type="button" title="Theme" onClick={() => setOpen(!open)} className={cn('flex h-6 w-6 items-center justify-center cursor-pointer', open ? 'text-accent' : 'text-dim hover:text-accent')}>
        <Palette className="h-3.5 w-3.5" />
      </button>
      {open && (
        <FloatLayer anchor={box} onClose={() => setOpen(false)} side="top" align="end" className="max-h-80 w-64 p-1">
          <ThemeList className="max-h-64" />
          <div className="mt-1 border-t border-line/40 pt-1">
            <button
              type="button"
              onClick={() => {
                setOpen(false)
                openThemeStudioSlate()
              }}
              className="flex w-full items-center gap-2 px-2 py-1.5 text-left font-label text-[10.5px] font-semibold caps-10 text-accent hover:bg-accent/10 cursor-pointer"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Edit theme live…</span>
            </button>
          </div>
        </FloatLayer>
      )}
    </div>
  )
}
