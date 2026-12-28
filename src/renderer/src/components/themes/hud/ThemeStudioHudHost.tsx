import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  Copy,
  Crosshair,
  FileText,
  Frame,
  Image,
  Palette,
  Plus,
  Search,
  SlidersHorizontal,
  Star,
  Trash2,
  Type,
  Volume2,
  X
} from 'lucide-react'
import { SEVEN_THEME, cleanTheme, type Theme, type ThemeDraft } from '@shared/theme'
import { skinSurfaceDef } from '@shared/themeLook'
import { engine } from '../../../lib/ipc'
import { errorText, formatRelative } from '../../../lib/format'
import { failed } from '../../../lib/notify'
import { useSlashFocus } from '../../../lib/useSlashFocus'
import { useResolvedLook } from '../../../lib/skins/useResolvedLook'
import { cn } from '../../../lib/cn'
import { useApp } from '../../../store/app'
import { useThemes, applyTheme } from '../../../store/themes'
import { noteFailure } from '../../../store/problems'
import { toast } from '../../../store/toasts'
import { useThemeStudioHud, type ThemeSlateId } from '../../../store/themeStudioHud'
import { BrowsePick, Button, Input, MakeOrSaved, Popover, askText, confirmDelete, useAutosavedState, type BrowseOption } from '../../ui'
import { VnToolSlateDeck, type ToolSlateItem } from '../../worlds/vnDirector/VnToolSlate'
import { Swatches } from '../Themes'
import { useSurfaceInspectMode, useSurfaceOutline } from '../editor/useSurfacePreview'
import { buildThemeSearchIndex, filterThemeSearch } from '../editor/searchIndex'
import type { SectionProps } from '../editor/edit'
import { AudioSlate, ChromeSlate, ColoursSlate, ElementSlate, FrameSlate, SceneSlate, TypeSlate } from './ThemeStudioSlates'

const NEW = '_new'

function toDraft(t: Theme): ThemeDraft {
  const { id: _id, createdAt: _c, updatedAt: _u, builtin: _b, ...rest } = t
  return rest
}

const HUD_SLATES: { id: ThemeSlateId; label: string; tag: string; icon: React.ReactNode; width: number; height: number }[] = [
  { id: 'colours', label: 'Colours', tag: 'LOOK', icon: <Palette className="h-3.5 w-3.5" />, width: 320, height: 480 },
  { id: 'type', label: 'Type', tag: 'TYPE', icon: <Type className="h-3.5 w-3.5" />, width: 330, height: 480 },
  { id: 'chrome', label: 'Chrome', tag: 'CHROME', icon: <SlidersHorizontal className="h-3.5 w-3.5" />, width: 320, height: 420 },
  { id: 'frame', label: 'Frame', tag: '9-SLICE', icon: <Frame className="h-3.5 w-3.5" />, width: 300, height: 440 },
  { id: 'scene', label: 'Scene', tag: 'SCENE', icon: <Image className="h-3.5 w-3.5" />, width: 340, height: 460 },
  { id: 'audio', label: 'Audio', tag: 'AUDIO', icon: <Volume2 className="h-3.5 w-3.5" />, width: 320, height: 400 }
]

const TAB_TO_SLATE: Record<string, ThemeSlateId> = {
  inspect: 'element',
  look: 'colours',
  chrome: 'chrome',
  scene: 'scene'
}

function ThemeStudioHudInner() {
  const themeId = useThemeStudioHud((s) => s.themeId)
  const setThemeId = useThemeStudioHud((s) => s.setThemeId)
  const closeHud = useThemeStudioHud((s) => s.closeHud)
  const inspectMode = useThemeStudioHud((s) => s.inspectMode)
  const toggleInspect = useThemeStudioHud((s) => s.toggleInspect)
  const selectedSurface = useThemeStudioHud((s) => s.selectedSurface)
  const selectSurface = useThemeStudioHud((s) => s.selectSurface)
  const openSlates = useThemeStudioHud((s) => s.openSlates)
  const zOrder = useThemeStudioHud((s) => s.zOrder)
  const toggleSlate = useThemeStudioHud((s) => s.toggleSlate)
  const focusSlate = useThemeStudioHud((s) => s.focusSlate)
  const closeSlate = useThemeStudioHud((s) => s.closeSlate)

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

  useEffect(() => () => useThemes.setState({ preview: null, lockPreview: false }), [])

  const set = useCallback(
    (patch: Partial<ThemeDraft>) => {
      if (!readOnly) editor.set((d) => (d ? { ...d, ...patch } : d))
    },
    [readOnly, editor]
  )

  // Persistent click-on-app inspection + selected surface dashed outline
  const hovered = useSurfaceInspectMode(
    inspectMode,
    useCallback((id: string) => selectSurface(id, true), [selectSurface]),
    useCallback(() => toggleInspect(false), [toggleInspect])
  )
  useSurfaceOutline(openSlates.includes('element') ? selectedSurface : null)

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

  const sectionProps: SectionProps | null = draft ? { draft, set, defaults, readOnly } : null
  const surfaceLabel = skinSurfaceDef(selectedSurface)?.label ?? selectedSurface

  const slateItems = useMemo<ToolSlateItem[]>(() => {
    if (!sectionProps) return []
    const items: ToolSlateItem[] = []
    if (openSlates.includes('element')) {
      items.push({
        id: 'element',
        title: surfaceLabel,
        shortTitle: 'Inspect',
        tag: 'ELEMENT',
        icon: <Crosshair className="h-3.5 w-3.5 text-accent" />,
        defaultWidth: 320,
        defaultHeight: 440,
        content: <ElementSlate {...sectionProps} />
      })
    }
    for (const def of HUD_SLATES) {
      if (!openSlates.includes(def.id)) continue
      const content =
        def.id === 'colours' ? (
          <ColoursSlate {...sectionProps} />
        ) : def.id === 'type' ? (
          <TypeSlate {...sectionProps} />
        ) : def.id === 'chrome' ? (
          <ChromeSlate {...sectionProps} />
        ) : def.id === 'frame' ? (
          <FrameSlate {...sectionProps} />
        ) : def.id === 'scene' ? (
          <SceneSlate {...sectionProps} />
        ) : (
          <AudioSlate {...sectionProps} />
        )
      items.push({
        id: def.id,
        title: def.label,
        shortTitle: def.label,
        tag: def.tag,
        icon: def.icon,
        defaultWidth: def.width,
        defaultHeight: def.height,
        content
      })
    }
    return items
  }, [openSlates, sectionProps, surfaceLabel])

  return createPortal(
    <>
      {/* Storyboard-style Floating Top HUD Bar */}
      <div
        data-theme-studio
        className="pointer-events-auto fixed left-1/2 top-11 z-[60] flex max-w-[calc(100vw-24px)] -translate-x-1/2 flex-col items-center gap-1.5"
      >
        <div className="flex items-center gap-1 border border-accent/70 tone-panel-95 px-2 py-1 shadow-panel backdrop-blur-[var(--panel-blur)]">
          {/* Theme Swatch Picker */}
          <div className="w-40 shrink-0">
            <BrowsePick
              value={selected}
              options={themeOptions}
              placeholder="Theme"
              clearable={false}
              onChange={(id) => id && !switching && setThemeId(id)}
            />
          </div>

          <span className="mx-0.5 h-4 w-px shrink-0 bg-line/40" />

          {/* Click-on-app Inspect Toggle */}
          <button
            type="button"
            onClick={() => toggleInspect()}
            title={inspectMode ? 'Click any element in the app to inspect it (Esc to pause)' : 'Turn on click-to-inspect'}
            className={cn(
              'inline-flex h-7 shrink-0 items-center gap-1 border px-2 font-label text-[10px] caps-10 transition-colors cursor-pointer',
              inspectMode ? 'border-accent bg-accent text-on-accent font-semibold' : 'border-line/50 tone-well-40 text-dim hover:border-accent hover:text-ink'
            )}
          >
            <Crosshair className="h-3 w-3" />
            <span>{inspectMode && hovered ? hovered : 'Inspect'}</span>
          </button>

          {/* Single-Concern Slate Toggles */}
          {HUD_SLATES.map((s) => {
            const active = openSlates.includes(s.id)
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => toggleSlate(s.id)}
                className={cn(
                  'inline-flex h-7 shrink-0 items-center gap-1 border px-2 font-label text-[10px] caps-10 transition-colors cursor-pointer',
                  active ? 'border-accent bg-accent/15 text-accent' : 'border-line/40 tone-panel-40 text-dim hover:border-line hover:text-ink'
                )}
              >
                {s.icon}
                <span className="hidden md:inline">{s.label}</span>
              </button>
            )
          })}

          <span className="mx-0.5 h-4 w-px shrink-0 bg-line/40" />

          {/* Compact Search Input */}
          <div className="relative shrink-0">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-faint" />
            <input
              ref={searchRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && query) {
                  e.stopPropagation()
                  setQuery('')
                }
              }}
              placeholder="Find… (/)"
              className="h-7 w-24 border border-line/50 tone-well-40 pl-6 pr-2 font-ui text-[11px] text-ink outline-none transition-all placeholder:text-faint focus:w-40 focus:border-accent"
            />
          </div>

          {/* Save / New / Details / Actions */}
          {draft && selected === NEW && <MakeOrSaved made={false} saver={editor} what="theme" onMake={make} disabled={!draft.name.trim()} />}
          <Button size="sm" variant="ghost" icon={<Plus />} title="New theme" disabled={switching} onClick={create} />
          {theme && !isDefault && <Button size="sm" variant="ghost" icon={<Star />} title="Use as default theme" onClick={() => applyTheme(theme.id)} />}
          {theme && <Button size="sm" variant="ghost" icon={<Copy />} title="Copy theme" onClick={() => copy(theme)} />}
          {draft && !readOnly && (
            <Popover
              title="Theme details"
              align="end"
              trigger={<Button size="sm" variant="ghost" icon={<FileText />} title="Edit theme name & description" />}
            >
              {() => (
                <div className="flex w-72 flex-col gap-2 p-2.5">
                  <div className="flex flex-col gap-1">
                    <span className="font-label text-[10px] caps-12 text-dim">Name</span>
                    <Input value={draft.name} placeholder="Theme name" onChange={(e) => set({ name: e.target.value })} className="h-7 text-[12px]" />
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="font-label text-[10px] caps-12 text-dim">Description</span>
                    <Input value={draft.description} placeholder="Read by agents when picking a theme" onChange={(e) => set({ description: e.target.value })} className="h-7 text-[12px]" />
                  </div>
                </div>
              )}
            </Popover>
          )}
          {theme && !readOnly && <Button size="sm" variant="ghost" icon={<Trash2 />} title="Delete theme" onClick={() => remove(theme)} />}
          <Button size="sm" variant="ghost" icon={<X />} title="Close Theme Studio" onClick={closeHud} />
        </div>

        {/* Built-in theme thin pill */}
        {readOnly && theme && (
          <div className="flex items-center gap-2 border border-line/50 tone-panel-95 px-2.5 py-1 shadow backdrop-blur-[var(--panel-blur)]">
            <span className="font-ui text-[11px] text-dim">Built-in theme · browse live or copy to edit</span>
            <Button size="sm" variant="primary" icon={<Copy />} onClick={() => copy(theme)}>
              Copy & edit
            </Button>
          </div>
        )}

        {/* Search Quick-Jump Dropdown */}
        {query.trim().length > 0 && (
          <div className="flex w-80 max-w-[90vw] flex-col gap-0.5 border border-accent/70 tone-panel-95 p-1.5 shadow-panel backdrop-blur-[var(--panel-blur)]">
            {matches.length === 0 ? (
              <span className="px-2 py-1 font-ui text-[11px] text-faint">No matches for “{query.trim()}”.</span>
            ) : (
              matches.slice(0, 8).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    if (m.surfaceId) {
                      selectSurface(m.surfaceId, true)
                    } else if (m.id.startsWith('font:') || m.id.startsWith('type:') || m.id === 'look:lettering') {
                      toggleSlate('type', true)
                    } else if (m.id === 'chrome:frame') {
                      useThemeStudioHud.getState().openFrameFor('global')
                    } else if (m.id.startsWith('audio:')) {
                      toggleSlate('audio', true)
                    } else {
                      toggleSlate(TAB_TO_SLATE[m.tab] ?? 'colours', true)
                    }
                    setQuery('')
                  }}
                  className="flex items-center justify-between px-2 py-1 text-left font-ui text-[11px] text-ink hover:tone-well-60 cursor-pointer"
                >
                  <span className="truncate">{m.label}</span>
                  <span className="shrink-0 font-label text-[9.5px] caps text-accent">{m.section}</span>
                </button>
              ))
            )}
          </div>
        )}
      </div>

      {/* Draggable, Stackable, Collapsible Single-Concern Slates */}
      <VnToolSlateDeck
        items={slateItems}
        zOrder={zOrder}
        onFocusItem={(id) => focusSlate(id as ThemeSlateId)}
        onCloseItem={(id) => closeSlate(id as ThemeSlateId)}
        posesKey="themeStudio.slatePoses"
        themeStudioScope
      />
    </>,
    document.body
  )
}

export function ThemeStudioHudHost() {
  const open = useThemeStudioHud((s) => s.open)
  if (!open) return null
  return <ThemeStudioHudInner />
}
