import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  Copy,
  Crosshair,
  FileText,
  Layers,
  Palette,
  Plus,
  Search,
  Star,
  Trash2,
  X
} from 'lucide-react'
import { SEVEN_THEME, cleanTheme, type Theme, type ThemeDraft } from '@shared/theme'
import { engine } from '../../../lib/ipc'
import { errorText, formatRelative } from '../../../lib/format'
import { failed } from '../../../lib/notify'
import { useSlashFocus } from '../../../lib/useSlashFocus'
import { useResolvedLook } from '../../../lib/skins/useResolvedLook'
import { cn } from '../../../lib/cn'
import { useApp } from '../../../store/app'
import { useThemes, applyTheme } from '../../../store/themes'
import { useScreenSlates } from '../../../store/screenSlates'
import { noteFailure } from '../../../store/problems'
import { toast } from '../../../store/toasts'
import { useThemeStudioHud } from '../../../store/themeStudioHud'
import {
  closeThemeScreenSlates,
  ensureThemeScreenSlate,
  toggleThemeScreenSlate,
  useThemeStudioSession,
  type ThemeLookTab
} from '../../../store/themeStudioSession'
import { BrowsePick, Button, Input, MakeOrSaved, Popover, askText, confirmDelete, useAutosavedState, type BrowseOption } from '../../ui'
import { Swatches } from '../Themes'
import { useSurfaceOutline, useSurfacePick } from '../editor/useSurfacePreview'
import { useLiveSurfaceContextMenu } from '../editor/surfaceContextMenu'
import { buildThemeSearchIndex, filterThemeSearch } from '../editor/searchIndex'

const NEW = '_new'

function toDraft(t: Theme): ThemeDraft {
  const { id: _id, createdAt: _c, updatedAt: _u, builtin: _b, ...rest } = t
  return rest
}

const TAB_TO_LOOK: Record<string, ThemeLookTab> = {
  look: 'palette',
  palette: 'palette',
  type: 'type',
  chrome: 'chrome',
  scene: 'scene'
}

function ThemeStudioHudInner() {
  const themeId = useThemeStudioHud((s) => s.themeId)
  const setThemeId = useThemeStudioHud((s) => s.setThemeId)
  const closeHud = useThemeStudioHud((s) => s.closeHud)

  const selectedSurface = useThemeStudioSession((s) => s.selectedSurface)
  const selectSurface = useThemeStudioSession((s) => s.selectSurface)
  const setLookTab = useThemeStudioSession((s) => s.setLookTab)
  const syncSession = useThemeStudioSession((s) => s.sync)

  const elementOpen = useScreenSlates((s) => s.slates.some((sl) => (sl.body.kind === 'theme-element' || sl.body.kind === 'theme-studio') && sl.open))
  const lookOpen = useScreenSlates((s) => s.slates.some((sl) => sl.body.kind === 'theme-look' && sl.open))

  const list = useThemes((s) => s.list)
  const switching = useThemes((s) => s.switching)
  const settings = useApp((s) => s.settings)
  const defaults = useResolvedLook(SEVEN_THEME)

  useEffect(() => {
    void useThemes.getState().refresh().catch(noteFailure('themes', 'Could not list the themes'))
  }, [])

  const selected = themeId ?? settings?.defaultTheme ?? SEVEN_THEME.id
  const theme = list.find((t) => t.id === selected) ?? null
  const readOnly = Boolean(theme?.builtin)

  const editor = useAutosavedState<ThemeDraft | null>(
    selected === NEW ? { ...toDraft(SEVEN_THEME), name: '', description: '', createdBy: null } : null,
    (d) => engine('themes.save', { ...d!, id: selected }),
    { when: (d) => Boolean(d?.name.trim()) && Boolean(selected) && selected !== NEW }
  )
  const draft = editor.value
  const setDraft = editor.reset

  useEffect(() => {
    if (selected === NEW || editor.status === 'saving') return
    setDraft(theme ? toDraft(theme) : null)
  }, [selected, theme?.updatedAt])

  useEffect(() => {
    useThemes.setState({
      preview: draft
        ? { ...SEVEN_THEME, ...cleanTheme(draft, SEVEN_THEME), id: theme?.id ?? NEW, builtin: readOnly, createdAt: 0, updatedAt: theme?.updatedAt ?? 0 }
        : null
    })
  }, [draft, theme?.id, readOnly])

  useEffect(
    () => () => {
      useThemes.setState({ preview: null, lockPreview: false })
      closeThemeScreenSlates()
    },
    []
  )

  const set = useCallback(
    (patch: Partial<ThemeDraft>) => {
      if (!readOnly) editor.set((d) => (d ? { ...d, ...patch } : d))
    },
    [readOnly, editor]
  )

  // One-shot click-to-pick (automatically turns off after selecting an element)
  const { picking, hovered, pick } = useSurfacePick(
    useCallback(
      (id: string) => {
        selectSurface(id)
        ensureThemeScreenSlate('theme-element')
      },
      [selectSurface]
    )
  )
  useSurfaceOutline(elementOpen ? selectedSurface : null)
  useLiveSurfaceContextMenu({
    enabled: true,
    draft,
    set,
    readOnly,
    onInspect: (id) => {
      selectSurface(id)
      ensureThemeScreenSlate('theme-element')
    }
  })

  // Keep shared session store in sync for both native ScreenSlates
  useEffect(() => {
    syncSession({ draft, defaults, readOnly, set, selectedSurface, picking, hovered, startPick: pick })
  }, [draft, defaults, readOnly, set, selectedSurface, picking, hovered, pick, syncSession])

  // Quick search across all theme tokens & surfaces
  const [query, setQuery] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)
  useSlashFocus(searchRef, true)
  const searchIndex = useMemo(() => buildThemeSearchIndex(), [])
  const matches = useMemo(() => filterThemeSearch(searchIndex, query), [searchIndex, query])

  const defaultId = settings?.defaultTheme ?? SEVEN_THEME.id
  const isDefault = Boolean(theme && defaultId === theme.id)

  const themeOptions = useMemo<BrowseOption[]>(() => {
    const opts: BrowseOption[] = list.map((t) => ({
      value: t.id,
      label: t.name,
      group: t.builtin ? 'Built-in' : 'Custom',
      note: `${t.builtin ? 'built in' : formatRelative(t.updatedAt)}${defaultId === t.id ? ' · default' : ''}`,
      leading: <Swatches theme={t} />
    }))
    if (selected === NEW) opts.unshift({ value: NEW, label: draft?.name || 'New theme', group: 'Custom', note: 'unsaved draft' })
    return opts
  }, [list, defaultId, selected, draft?.name])

  const make = () =>
    draft &&
    void engine('themes.save', { ...draft, id: null })
      .then((saved) => {
        setThemeId(saved.id)
        toast.success('Theme made', saved.name)
      })
      .catch(failed('Could not make the theme'))

  const copy = (from: Theme) =>
    askText('Copy theme', 'Name', `${from.name} copy`, async (name) => {
      try {
        const saved = await engine('themes.save', { ...toDraft(from), name, createdBy: null, id: null })
        setThemeId(saved.id)
      } catch (err) {
        toast.error('Could not copy the theme', errorText(err))
      }
    })

  const remove = (t: Theme) =>
    confirmDelete(
      `Delete ${t.name}?`,
      'Agents and chats using it go back to the default theme.',
      () => engine('themes.delete', { id: t.id }),
      () => setThemeId(SEVEN_THEME.id)
    )

  const create = () => {
    setThemeId(NEW)
    setDraft({ ...toDraft(SEVEN_THEME), name: '', description: '', createdBy: null })
  }

  const handleClose = () => {
    closeThemeScreenSlates()
    closeHud()
  }

  return createPortal(
    <div data-theme-editor-ui className="pointer-events-none fixed inset-0 z-[500]">
      {/* Floating top Theme Studio HUD bar (sits cleanly below TitleBar) */}
      <div className="pointer-events-auto fixed left-1/2 top-11 z-[520] flex max-w-[calc(100vw-24px)] -translate-x-1/2 items-center gap-1.5 border border-line/70 tone-panel-90 px-2.5 py-1.5 shadow-panel backdrop-blur-[var(--panel-blur)]">
        {/* Theme selector */}
        <div className="w-44 shrink-0">
          <BrowsePick
            value={selected}
            options={themeOptions}
            placeholder="Pick a theme…"
            clearable={false}
            onChange={(id) => {
              if (!id) return
              setThemeId(id)
              if (id !== NEW) applyTheme(id)
            }}
          />
        </div>

        <div className="h-5 w-px shrink-0 bg-line/35" />

        {/* Click-to-pick element on screen */}
        <button
          type="button"
          onClick={pick}
          title={picking ? 'Click any element in the app to inspect it' : 'Pick any element on screen'}
          className={cn(
            'inline-flex h-7 shrink-0 items-center gap-1.5 border px-2 font-label text-[10px] caps-12 transition-colors cursor-pointer',
            picking
              ? 'border-accent bg-accent/20 text-accent'
              : 'border-line/40 tone-panel-40 text-dim hover:border-line hover:text-ink'
          )}
        >
          <Crosshair className="h-3.5 w-3.5" />
          <span>{picking ? (hovered ? hovered : 'Click…') : 'Pick'}</span>
        </button>

        {/* Native snappable ScreenSlate toggles: Element & Look */}
        <button
          type="button"
          onClick={() => toggleThemeScreenSlate('theme-element')}
          title="Toggle Element Inspector slate (snappable)"
          className={cn(
            'inline-flex h-7 shrink-0 items-center gap-1.5 border px-2 font-label text-[10px] caps-12 transition-colors cursor-pointer',
            elementOpen
              ? 'border-accent bg-accent/15 text-accent'
              : 'border-line/40 tone-panel-40 text-dim hover:border-line hover:text-ink'
          )}
        >
          <Layers className="h-3.5 w-3.5" />
          <span>Element</span>
        </button>

        <button
          type="button"
          onClick={() => toggleThemeScreenSlate('theme-look')}
          title="Toggle Theme Look slate — Palette, Type, Chrome, Scene & Audio (snappable)"
          className={cn(
            'inline-flex h-7 shrink-0 items-center gap-1.5 border px-2 font-label text-[10px] caps-12 transition-colors cursor-pointer',
            lookOpen
              ? 'border-accent bg-accent/15 text-accent'
              : 'border-line/40 tone-panel-40 text-dim hover:border-line hover:text-ink'
          )}
        >
          <Palette className="h-3.5 w-3.5" />
          <span>Look</span>
        </button>

        <div className="h-5 w-px shrink-0 bg-line/35" />

        {/* Quick Search */}
        <div className="relative flex w-36 shrink-0 items-center">
          <Search className="pointer-events-none absolute left-2 h-3 w-3 text-faint" />
          <input
            ref={searchRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find… (/)"
            className="h-7 w-full border border-line/45 tone-well-60 pl-6 pr-5 font-ui text-[11px] text-ink outline-none placeholder:text-faint focus:border-accent"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-1.5 text-faint hover:text-ink cursor-pointer"
              title="Clear search"
            >
              <X className="h-3 w-3" />
            </button>
          )}
          {query.trim().length > 0 && (
            <div className="absolute left-0 top-8 z-[550] flex max-h-60 w-64 flex-col gap-0.5 overflow-y-auto border border-line/70 tone-panel-90 p-1 shadow-panel">
              {matches.length === 0 ? (
                <span className="px-2 py-1 font-ui text-[11px] text-faint">No matching controls</span>
              ) : (
                matches.slice(0, 10).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      if (m.surfaceId || m.tab === 'inspect') {
                        if (m.surfaceId) selectSurface(m.surfaceId)
                        ensureThemeScreenSlate('theme-element')
                      } else {
                        setLookTab(TAB_TO_LOOK[m.tab] ?? 'palette')
                        ensureThemeScreenSlate('theme-look')
                      }
                      setQuery('')
                    }}
                    className="flex items-center justify-between gap-2 px-2 py-1 text-left font-ui text-[11px] text-ink hover:tone-well-60 cursor-pointer"
                  >
                    <span className="truncate">{m.label}</span>
                    <span className="shrink-0 font-label text-[9px] caps text-faint">{m.section}</span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        <div className="h-5 w-px shrink-0 bg-line/35" />

        {/* Save status & theme actions */}
        <div className="flex shrink-0 items-center gap-1">
          {!readOnly && draft && (
            <MakeOrSaved
              made={selected !== NEW}
              saver={editor}
              what="theme"
              disabled={!draft.name.trim()}
              onMake={make}
              size="sm"
            />
          )}
          <Button size="sm" variant="ghost" icon={<Plus />} title="New theme" onClick={create} />
          {theme && !isDefault && (
            <Button
              size="sm"
              variant="ghost"
              icon={<Star />}
              disabled={switching}
              title="Set as default theme"
              onClick={() => applyTheme(theme.id)}
            />
          )}
          {theme && <Button size="sm" variant="ghost" icon={<Copy />} title="Copy theme" onClick={() => copy(theme)} />}
          {draft && (
            <Popover
              title="Theme details"
              align="end"
              trigger={<Button size="sm" variant="ghost" icon={<FileText />} title="Theme name & description" />}
            >
              {() => (
                <div className="flex w-64 flex-col gap-2.5 p-3">
                  <div className="flex flex-col gap-1">
                    <span className="font-label text-[10px] caps-12 text-dim">Name</span>
                    <Input value={draft.name} disabled={readOnly} onChange={(e) => set({ name: e.target.value })} />
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="font-label text-[10px] caps-12 text-dim">Description</span>
                    <Input
                      value={draft.description}
                      disabled={readOnly}
                      placeholder="Short note…"
                      onChange={(e) => set({ description: e.target.value })}
                    />
                  </div>
                  {readOnly && <span className="font-ui text-[10.5px] text-dim">Built-in theme — click Copy to edit.</span>}
                </div>
              )}
            </Popover>
          )}
          {theme && !theme.builtin && (
            <Button size="sm" variant="ghost" icon={<Trash2 />} title="Delete theme" onClick={() => remove(theme)} />
          )}
          <Button size="sm" variant="ghost" icon={<X />} title="Close Theme Studio" onClick={handleClose} />
        </div>
      </div>

      {/* Picking banner */}
      {picking && (
        <div className="pointer-events-none fixed left-1/2 top-24 z-[520] -translate-x-1/2 border border-accent/70 tone-panel-90 px-3 py-1 font-label text-[10.5px] caps-12 text-accent shadow-panel">
          {hovered ? `Click to inspect: ${hovered}` : 'Click any element in the app · Esc to cancel'}
        </div>
      )}
    </div>,
    document.body
  )
}

export function ThemeStudioHudHost() {
  const open = useThemeStudioHud((s) => s.open)
  if (!open) return null
  return <ThemeStudioHudInner />
}
