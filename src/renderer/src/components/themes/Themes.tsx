import { useEffect, useMemo, useState } from 'react'
import { Copy, FileText, PictureInPicture2, Plus, Star, Trash2 } from 'lucide-react'
import { SEVEN_THEME, cleanTheme, type Theme, type ThemeDraft } from '@shared/theme'
import type { SkinColour } from '@shared/themeLook'
import { engine } from '../../lib/ipc'
import { errorText, formatRelative } from '../../lib/format'
import { toast } from '../../store/toasts'
import { useApp } from '../../store/app'
import { useAgents } from '../../store/agents'
import { applyTheme, useThemes } from '../../store/themes'
import { useReportActiveEntry } from '../../store/activeKindEntry'
import { useThemeStudioHud } from '../../store/themeStudioHud'
import { closeThemeScreenSlates, ensureThemeScreenSlate } from '../../store/themeStudioSession'
import { useHasForm } from '../../lib/form'
import { BrowsePick, Button, EmptyState, InlineEdit, Input, Panel, Popover, Select, askText, MakeOrSaved, useAutosavedState, confirmDelete, type BrowseOption } from '../ui'
import { mainColour } from '../../lib/skins/mainColour'
import { rowMenu } from '../../views/data/entryMenu'
import { failed } from '../../lib/notify'
import { noteFailure } from '../../store/problems'
import { ThemeEditor } from './editor/ThemeEditor'

const NEW = '_new'

const SWATCHES: SkinColour[] = ['bg', 'accent', 'accent-soft', 'secondary']

function toDraft(t: Theme): ThemeDraft {
  const { id: _id, createdAt: _c, updatedAt: _u, builtin: _b, ...rest } = t
  return rest
}

export function Swatches({ theme }: { theme: Theme }) {
  return (
    <span className="flex shrink-0 border border-line/50">
      {SWATCHES.map((role) => (
        <span key={role} className="h-4 w-3" style={{ background: mainColour(theme, role) }} />
      ))}
    </span>
  )
}

export function openThemeStudioSlate(themeId?: string | null): void {
  useThemeStudioHud.getState().openHud(themeId ?? null)
  ensureThemeScreenSlate('theme-element')
}

export function ThemeStudioContent({ initial = null, floating = false }: { initial?: string | null; floating?: boolean }) {
  const list = useThemes((s) => s.list)
  useEffect(() => {
    void useThemes.getState().refresh().catch(noteFailure('themes', 'Could not list the themes'))
  }, [])
  const settings = useApp((s) => s.settings)
  const agents = useAgents((s) => s.list)
  const hasForm = useHasForm()
  const [selected, setSelected] = useState<string | null>(initial === NEW ? NEW : (initial ?? settings?.defaultTheme ?? SEVEN_THEME.id))
  const theme = list.find((t) => t.id === selected) ?? null
  const editor = useAutosavedState<ThemeDraft | null>(
    initial === NEW ? { ...toDraft(SEVEN_THEME), name: '', description: '', createdBy: null } : null,
    (d) => engine('themes.save', { ...d!, id: selected }),
    { when: (d) => Boolean(d?.name.trim()) && Boolean(selected) && selected !== NEW }
  )
  const draft = editor.value
  const setDraft = editor.reset
  useEffect(() => {
    if (selected === NEW || editor.status === 'saving') return
    setDraft(theme ? toDraft(theme) : null)
  }, [selected, theme?.updatedAt])

  const readOnly = Boolean(theme?.builtin)
  const switching = useThemes((s) => s.switching)

  useEffect(() => {
    useThemes.setState({ preview: draft ? { ...SEVEN_THEME, ...cleanTheme(draft, SEVEN_THEME), id: theme?.id ?? NEW, builtin: readOnly, createdAt: 0, updatedAt: theme?.updatedAt ?? 0 } : null })
  }, [draft, theme?.id])
  useEffect(() => () => useThemes.setState({ preview: null, lockPreview: false }), [])
  useReportActiveEntry('theme', theme && !theme.builtin ? theme.id : null, theme?.name ?? null)

  const set = (patch: Partial<ThemeDraft>) => {
    if (!readOnly) editor.set((d) => (d ? { ...d, ...patch } : d))
  }
  const make = () =>
    draft &&
    void engine('themes.save', { ...draft, id: null })
      .then((saved) => {
        setSelected(saved.id)
        toast.success('Theme made', saved.name)
      })
      .catch(failed('Could not make the theme'))
  const copy = (from: Theme) =>
    askText('Copy theme', 'Name', `${from.name} copy`, async (name) => {
      try {
        const saved = await engine('themes.save', { ...toDraft(from), name, createdBy: null, id: null })
        setSelected(saved.id)
      } catch (err) {
        toast.error('Could not copy the theme', errorText(err))
      }
    })
  const remove = (t: Theme) =>
    confirmDelete(`Delete ${t.name}?`, 'Agents and chats using it go back to the default theme.', () => engine('themes.delete', { id: t.id }), () => setSelected(SEVEN_THEME.id))
  const create = () => {
    setSelected(NEW)
    setDraft({ ...toDraft(SEVEN_THEME), name: '', description: '', createdBy: null })
  }

  const defaultId = settings?.defaultTheme ?? SEVEN_THEME.id
  const themeOptions = useMemo<BrowseOption[]>(() => {
    const opts: BrowseOption[] = list.map((t) => ({
      value: t.id,
      label: t.name,
      group: t.builtin ? 'Built-in' : 'Custom',
      note: `${t.builtin ? 'built in' : formatRelative(t.updatedAt)}${defaultId === t.id ? ' · default' : ''}`,
      leading: <Swatches theme={t} />
    }))
    if (selected === NEW) {
      opts.unshift({
        value: NEW,
        label: draft?.name || 'New theme',
        group: 'Custom',
        note: 'unsaved draft'
      })
    }
    return opts
  }, [list, defaultId, selected, draft?.name])

  const users = theme ? agents.filter((a) => a.theme === theme.id).map((a) => a.name) : []
  const isDefault = theme && defaultId === theme.id
  const maker = draft?.createdBy ? (agents.find((a) => a.id === draft.createdBy)?.name ?? 'an agent') : null

  return (
    <div data-theme-studio className="flex min-h-0 min-w-0 flex-1 flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-2 border-b border-line/40 pb-2">
        <div
          className="min-w-44 flex-1 max-w-64"
          onContextMenu={theme ? rowMenu('theme', theme.id, theme.name, () => setSelected(theme.id)) : undefined}
        >
          <BrowsePick
            value={selected}
            options={themeOptions}
            placeholder="Pick a theme"
            clearable={false}
            onChange={(id) => id && !switching && setSelected(id)}
          />
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-1">
          {draft && <MakeOrSaved made={selected !== NEW} saver={editor} what="theme" onMake={make} disabled={!draft.name.trim()} />}
          <Button size="sm" variant="badge" icon={<Plus />} disabled={switching} onClick={create}>
            New
          </Button>
          {theme && !isDefault && (
            <Button size="sm" variant="ghost" icon={<Star />} title="Use as default theme" onClick={() => applyTheme(theme.id)}>
              Default
            </Button>
          )}
          {theme && (
            <Button size="sm" variant="ghost" icon={<Copy />} title="Copy theme" onClick={() => copy(theme)}>
              Copy
            </Button>
          )}
          {theme && !readOnly && (
            <Button size="sm" variant="ghost" icon={<Trash2 />} title="Delete theme" onClick={() => remove(theme)}>
              Delete
            </Button>
          )}
          {draft && !readOnly && (
            <Popover
              title="Theme details"
              align="end"
              trigger={
                <Button size="sm" variant="ghost" icon={<FileText />} title="Edit theme name and description">
                  Details
                </Button>
              }
            >
              {() => (
                <div className="flex w-72 flex-col gap-2 p-2.5">
                  <div className="flex flex-col gap-1">
                    <span className="font-label text-[10px] caps-12 text-dim">Name</span>
                    <Input
                      value={draft.name}
                      placeholder="Theme name"
                      onChange={(e) => set({ name: e.target.value })}
                      className="h-7 text-[12px]"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="font-label text-[10px] caps-12 text-dim">Description</span>
                    <Input
                      value={draft.description}
                      placeholder="Read by agents when picking a theme"
                      onChange={(e) => set({ description: e.target.value })}
                      className="h-7 text-[12px]"
                    />
                  </div>
                </div>
              )}
            </Popover>
          )}
          {!floating && !hasForm && (
            <Button
              size="sm"
              variant="secondary"
              icon={<PictureInPicture2 />}
              title="Float Theme Studio over Chat, Files, or Play so you edit on the real app"
              onClick={() => openThemeStudioSlate(selected)}
            >
              Float
            </Button>
          )}
        </div>
      </div>
      {draft && selected === NEW && (
        <div className="flex items-center gap-2 border-b border-line/25 pb-2">
          <span className="font-label text-[10px] caps-12 text-dim">Name</span>
          <InlineEdit
            value={draft.name}
            placeholder="Name your new theme…"
            onSave={(name) => set({ name })}
            className="flex-1 text-[12px]"
          />
        </div>
      )}
      {readOnly && theme ? (
        <div className="flex items-center justify-between gap-2 border border-line/40 tone-panel-50 px-2.5 py-1.5">
          <span className="font-ui text-[11px] text-dim">Built-in theme · browse freely or copy to edit.</span>
          <Button size="sm" variant="primary" icon={<Copy />} onClick={() => copy(theme)}>
            Copy & edit
          </Button>
        </div>
      ) : (maker || users.length > 0) ? (
        <div className="font-ui text-[10.5px] text-faint">
          {maker ? `Made by ${maker}.` : ''}
          {users.length ? ` Used by ${users.join(', ')}.` : ''}
        </div>
      ) : null}
      {!draft ? (
        <EmptyState title="No theme selected">Pick a theme above, or make a new one.</EmptyState>
      ) : (
        <ThemeEditor draft={draft} set={set} readOnly={readOnly} />
      )}
    </div>
  )
}

export function ThemesPanel({ initial = null }: { initial?: string | null }) {
  const list = useThemes((s) => s.list)
  const hudOpen = useThemeStudioHud((s) => s.open)

  return (
    <Panel
      className="min-w-0 flex-1"
      title="Theme Studio"
      meta={`${list.length}`}
      bodyClassName="flex min-h-0 flex-col p-3"
    >
      {hudOpen ? (
        <EmptyState title="Theme Studio HUD is live">
          <div className="flex flex-col items-center gap-3">
            <span>Switch to Chat, Files, or Play and snap the Element &amp; Look slates to any edge while editing live.</span>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                closeThemeScreenSlates()
                useThemeStudioHud.getState().closeHud()
              }}
            >
              Dock back here
            </Button>
          </div>
        </EmptyState>
      ) : (
        <ThemeStudioContent initial={initial} />
      )}
    </Panel>
  )
}

export function ThemePicker({ value, onChange, inherit }: { value: string | null; onChange: (id: string | null) => void; inherit: string }) {
  const list = useThemes((s) => s.list)
  return <Select value={value ?? ''} options={[{ value: '', label: inherit }, ...list.map((t) => ({ value: t.id, label: t.name }))]} onChange={(v) => onChange(v || null)} />
}
