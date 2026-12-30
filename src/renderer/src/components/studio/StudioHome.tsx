import { useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { CheckSquare, ChevronDown, ChevronRight, Copy, FolderOpen, Pencil, Plus, Tag, Trash2, X } from 'lucide-react'
import { cleanTagList, normalizeTag } from '@shared/tags'
import { useEscapeLayer } from '../../lib/escape'
import { moveGridFocus } from '../../lib/gridArrowKeys'
import { useMultiSelect } from '../../lib/useMultiSelect'
import { typingIn, useSlashFocus } from '../../lib/useSlashFocus'
import { ActionBar, Button, EmptyState, Segmented, TokenFilterInput, askText, confirmDelete, openMenu, type MenuItem } from '../ui'
import { openStudioNew } from './NewFromRecipePicker'
import { StudioItemCard } from './StudioItemCard'
import { StudioRecipeGallery } from './StudioRecipeGallery'
import type { StudioItem, StudioItemActions, StudioNewEntries, StudioNewSource } from './studioTypes'
import { usePropertyNames } from './usePropertyNames'
import { useStudioFilter, useStudioQuery, type StudioQuery } from './useStudioFilter'
import { useViewSearch } from '../../store/viewSearch'

/** A source's New entries, read by its own hook and handed down: the page below is made from them. */
function WithEntries({ source, children }: { source: StudioNewSource; children: (entries: StudioNewEntries) => ReactNode }) {
  return <>{children(source.useEntries())}</>
}

/**
 * The landing page every studio shares: one search (also the main search bar's, for this page), your saved items as cards
 * you can open, rename, tag, duplicate and delete, then New's recipes (the same picker the header's New opens).
 */
export function StudioHome<T extends StudioItem>(props: StudioHomeProps<T>) {
  const active = props.sources.find((s) => s.id === props.source) ?? props.sources[0]
  const query = useStudioQuery()
  const [recipesOpen, setRecipesOpen] = useState(true)
  return (
    <WithEntries key={active.id} source={active}>
      {(entries) => <HomePage {...props} active={active} entries={entries} query={query} recipesOpen={recipesOpen} onRecipesOpen={setRecipesOpen} />}
    </WithEntries>
  )
}

/** What a studio's landing page is given. */
export interface StudioHomeProps<T extends StudioItem> {
  title: string
  icon: ReactNode
  sources: StudioNewSource[]
  source: string
  onSource?: (id: string) => void
  items: readonly T[]
  itemLabel: string
  headerActions?: ReactNode
  emptyHint: string
  onOpen: (item: T) => void
  onRename: (item: T, name: string) => void
  onSetTags: (item: T, tags: string[]) => void
  onDuplicate?: (item: T) => void
  /** Deletes one item; the page asks once for one or many and reports failures. */
  deleteItem?: (item: T) => Promise<unknown>
  /** What else goes with a deleted item, added to the confirm. */
  deleteWarning?: string
  actions?: (item: T) => StudioItemActions
}

/** The page for the active source: its entries' recipes are searched with the items. */
function HomePage<T extends StudioItem>({
  title,
  icon,
  sources,
  onSource,
  items,
  itemLabel,
  headerActions,
  emptyHint,
  onOpen,
  onRename,
  onSetTags,
  onDuplicate,
  deleteItem,
  deleteWarning,
  actions,
  active,
  entries,
  query,
  recipesOpen,
  onRecipesOpen
}: StudioHomeProps<T> & { active: StudioNewSource; entries: StudioNewEntries; query: StudioQuery; recipesOpen: boolean; onRecipesOpen: (open: boolean) => void }) {
  const activeIndex = Math.max(0, sources.indexOf(active))
  const search = useRef<HTMLInputElement>(null)
  useSlashFocus(search, true)
  const filter = useStudioFilter(items, query, entries.recipes)
  const nameOf = usePropertyNames(items)
  const placeholder = `Filter ${itemLabel.toLowerCase()} and recipes, or #tag…`
  useViewSearch({ id: `studio:${title}`, label: title, placeholder, query: query.text, setQuery: query.setText, count: filter.shown.length, total: items.length, priority: 2 })
  const [tagsFor, setTagsFor] = useState<string | null>(null)
  const tagSuggestions = useMemo(() => filter.tagOptions.map((t) => t.id), [filter.tagOptions])
  const order = useMemo(() => filter.shown.map((i) => i.id), [filter.shown])
  const selection = useMultiSelect(order)
  const picked = filter.shown.filter((i) => selection.selected.has(i.id))
  const noun = itemLabel.toLowerCase()
  useEscapeLayer(selection.selected.size > 0, selection.clear)

  const remove = (list: readonly T[]) => {
    if (!deleteItem || !list.length) return
    const names = list.slice(0, 8).map((i) => `"${i.name}"`).join(', ') + (list.length > 8 ? ` and ${list.length - 8} more` : '')
    confirmDelete(
      list.length === 1 ? `Delete ${names}?` : `Delete ${list.length} ${noun}?`,
      `${list.length === 1 ? 'This is permanently removed.' : `${names} will be permanently removed.`}${deleteWarning ? ` ${deleteWarning}` : ''}`,
      async () => {
        for (const item of list) await deleteItem(item)
      },
      selection.clear
    )
  }

  const addTagTo = (list: readonly T[]) =>
    askText(`Add a tag to ${list.length} ${noun}`, 'Tag', '', (tag) => {
      if (!normalizeTag(tag)) return
      for (const item of list) onSetTags(item, cleanTagList([...item.tags, tag]))
    })

  const selectAllItem: MenuItem = { label: 'Select all', icon: <CheckSquare className="h-3.5 w-3.5" />, hint: 'Ctrl+A', onSelect: selection.selectAll }
  const pickedItems: MenuItem[] = [
    { label: 'Add tag…', icon: <Tag className="h-3.5 w-3.5" />, onSelect: () => addTagTo(picked) },
    { label: 'Clear selection', icon: <X className="h-3.5 w-3.5" />, hint: 'Esc', onSelect: selection.clear },
    ...(deleteItem
      ? [{ label: '', separator: true }, { label: `Delete ${picked.length}`, icon: <Trash2 className="h-3.5 w-3.5" />, hint: 'Del', danger: true, onSelect: () => remove(picked) }]
      : [])
  ]
  const bulkMenu: MenuItem[] = [selectAllItem, ...pickedItems]
  const spotMenu: MenuItem[] = [
    { label: 'New…', icon: <Plus className="h-3.5 w-3.5" />, onSelect: () => openStudioNew(sources, activeIndex) },
    ...(order.length ? [selectAllItem] : []),
    ...(picked.length ? pickedItems : [])
  ]

  const onPageKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (typingIn(e.target)) return
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a' && order.length) {
      e.preventDefault()
      selection.selectAll()
    } else if (e.key === 'Delete' && picked.length) {
      e.preventDefault()
      remove(picked)
    }
  }

  const menuFor = (item: T): MenuItem[] => {
    const extra = actions?.(item)
    return [
      { label: 'Open', icon: <FolderOpen className="h-3.5 w-3.5" />, onSelect: () => onOpen(item) },
      {
        label: 'Rename…',
        icon: <Pencil className="h-3.5 w-3.5" />,
        onSelect: () => askText(`Rename "${item.name}"`, 'Name', item.name, (name) => {
          if (name.trim()) onRename(item, name.trim())
        })
      },
      { label: 'Edit tags', icon: <Tag className="h-3.5 w-3.5" />, onSelect: () => setTagsFor(item.id) },
      ...(onDuplicate ? [{ label: 'Duplicate', icon: <Copy className="h-3.5 w-3.5" />, onSelect: () => onDuplicate(item) }] : []),
      ...(extra?.menu.length ? [{ label: '', separator: true }, ...extra.menu] : []),
      { label: '', separator: true },
      { label: selection.isSelected(item.id) ? 'Deselect' : 'Select', icon: <CheckSquare className="h-3.5 w-3.5" />, hint: 'Space', onSelect: () => selection.toggle(item.id) },
      ...(deleteItem
        ? [{ label: '', separator: true }, { label: 'Delete', icon: <Trash2 className="h-3.5 w-3.5" />, danger: true, onSelect: () => remove([item]) }]
        : [])
    ]
  }

  const quickFor = (item: T): MenuItem[] => [
    ...(actions?.(item).quick ?? []),
    ...(deleteItem ? [{ label: 'Delete', icon: <Trash2 className="h-3 w-3" />, danger: true, onSelect: () => remove([item]) }] : [])
  ]

  return (
    <div onKeyDown={onPageKey} className="flex h-full min-h-0 flex-1 flex-col overflow-y-auto bg-bg p-5 font-ui text-ink tablet:p-3 phone:p-2">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 phone:gap-3">
        <header className="flex flex-wrap items-center justify-between gap-3 border border-l-2 border-line/55 border-l-accent tone-panel-85 px-4 py-3 phone:px-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center border border-accent/50 bg-accent/12 text-accent">{icon}</div>
            <div className="flex min-w-0 flex-col">
              <h1 className="truncate font-display text-[16px] font-bold text-ink">{title}</h1>
              <span className="font-data text-[10.5px] text-faint">
                {items.length} {itemLabel.toLowerCase()}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onSource && sources.length > 1 && (
              <Segmented value={active.id} onChange={onSource} options={sources.map((s) => ({ value: s.id, label: s.label }))} />
            )}
            {headerActions}
            <Button variant="primary" size="sm" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => openStudioNew(sources, activeIndex)} title="Start something new (Blank or a recipe)">
              New
            </Button>
          </div>
        </header>

        <TokenFilterInput {...filter.inputProps} inputRef={search} placeholder={placeholder} className="w-full" />

        <section className="flex min-h-48 flex-col gap-3" onContextMenu={(e) => openMenu(e, `Your ${itemLabel}`, spotMenu)}>
          <span className="font-label text-[10.5px] font-bold caps-12 text-accent">
            Your {itemLabel} <span className="font-data text-faint">({filter.shown.length})</span>
          </span>
          {picked.length > 0 && (
            <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 border border-l-2 border-accent/50 border-l-accent tone-panel-95 px-3 py-1.5">
              <span className="font-data text-[11px] font-bold text-accent">{picked.length} selected</span>
              <span className="flex-1" />
              <ActionBar row items={bulkMenu} />
            </div>
          )}
          {filter.shown.length === 0 ? (
            <EmptyState title={items.length === 0 ? `No ${itemLabel.toLowerCase()} yet` : 'Nothing matches'}>
              {items.length === 0 ? emptyHint : 'Clear the filter or a #tag.'}
            </EmptyState>
          ) : (
            <div className="grid grid-cols-1 gap-3 tablet:grid-cols-2 lg:grid-cols-3" onKeyDown={moveGridFocus}>
              {filter.shown.map((item) => (
                <StudioItemCard
                  key={item.id}
                  item={item}
                  nameOf={nameOf}
                  selected={selection.isSelected(item.id)}
                  selecting={picked.length > 0}
                  onPick={(e) => selection.click(item.id, e)}
                  onToggle={() => selection.toggle(item.id)}
                  onMenu={
                    picked.length > 1 && selection.isSelected(item.id)
                      ? (e) => openMenu(e, `${picked.length} ${noun}`, bulkMenu)
                      : undefined
                  }
                  menu={menuFor(item)}
                  quick={quickFor(item)}
                  tagSuggestions={tagSuggestions}
                  editingTags={tagsFor === item.id}
                  onEditTags={(open) => setTagsFor(open ? item.id : null)}
                  onOpen={() => onOpen(item)}
                  onRename={(name) => onRename(item, name)}
                  onSetTags={(tags) => onSetTags(item, tags)}
                  onTag={filter.addTag}
                />
              ))}
            </div>
          )}
        </section>

        <section className="flex flex-col gap-3">
          <button
            type="button"
            onClick={() => onRecipesOpen(!recipesOpen)}
            className="flex items-center gap-2 self-start font-label text-[10.5px] font-bold caps-12 text-accent cursor-pointer"
          >
            {recipesOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            Start from
          </button>
          {recipesOpen && <StudioRecipeGallery entries={entries} query={query} />}
        </section>
      </div>
    </div>
  )
}
