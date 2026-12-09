import { useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, CornerDownLeft, Folder, FolderOpen, FolderPlus, Home } from 'lucide-react'
import { FOLDER_TYPE } from '@shared/ids'
import type { PageMeta } from '@shared/types'
import { cn } from '../../lib/cn'
import { pagePath, useData } from '../../store/data'
import { Input, Popover, SearchBox } from '../ui'

interface Node {
  path: string
  title: string
  count: number
  depth: number
  kids: Node[]
}

function treeOf(pages: PageMeta[]): Node[] {
  const folders = pages.filter((p) => p.type === FOLDER_TYPE)
  const byParent = new Map<string | null, PageMeta[]>()
  for (const f of folders) {
    const at = f.parent && folders.some((p) => p.id === f.parent) ? f.parent : null
    byParent.set(at, [...(byParent.get(at) ?? []), f])
  }
  const build = (parent: string | null, depth: number): Node[] =>
    (byParent.get(parent) ?? [])
      .sort((a, b) => a.title.localeCompare(b.title))
      .map((f) => ({ path: pagePath(pages, f.id), title: f.title, count: f.count, depth, kids: build(f.id, depth + 1) }))
  return build(null, 0)
}

const flatten = (nodes: Node[]): Node[] => nodes.flatMap((n) => [n, ...flatten(n.kids)])

function Row({
  node,
  value,
  shut,
  onShut,
  onPick
}: {
  node: Node
  value: string
  shut: Set<string>
  onShut: (path: string) => void
  onPick: (path: string) => void
}) {
  const open = !shut.has(node.path)
  const on = value === node.path
  const inside = value.startsWith(`${node.path}/`)
  return (
    <>
      <div
        className={cn(
          'flex items-center gap-1 border-l-2 pr-1 transition-colors',
          on ? 'border-l-accent tone-well-70' : inside ? 'border-l-accent/40' : 'border-l-transparent hover:tone-well-50'
        )}
        style={{ paddingLeft: `${node.depth * 14 + 2}px` }}
      >
        <button
          type="button"
          title={open ? 'Fold' : 'Unfold'}
          onClick={() => onShut(node.path)}
          className={cn('flex h-5 w-5 shrink-0 items-center justify-center text-faint hover:text-ink cursor-pointer', !node.kids.length && 'invisible')}
        >
          {open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
        </button>
        <button type="button" onClick={() => onPick(node.path)} className="flex min-w-0 flex-1 items-center gap-1.5 py-1 text-left cursor-pointer">
          {on || inside ? <FolderOpen className="h-3.5 w-3.5 shrink-0 text-accent" /> : <Folder className="h-3.5 w-3.5 shrink-0 text-dim" />}
          <span className={cn('min-w-0 flex-1 truncate font-ui text-[12px]', on ? 'text-ink' : 'text-dim')}>{node.title}</span>
          {node.count > 0 && <span className="shrink-0 font-data text-[10px] text-faint">{node.count}</span>}
        </button>
      </div>
      {open && node.kids.map((kid) => <Row key={kid.path} node={kid} value={value} shut={shut} onShut={onShut} onPick={onPick} />)}
    </>
  )
}

function Browser({ value, onChange, close }: { value: string; onChange: (folder: string) => void; close: () => void }) {
  const pages = useData((s) => s.pages)
  const tree = useMemo(() => treeOf(pages), [pages])
  const [query, setQuery] = useState('')
  const [shut, setShut] = useState<Set<string>>(new Set())
  const [made, setMade] = useState('')
  const q = query.trim().toLowerCase()
  const hits = useMemo(() => (q ? flatten(tree).filter((n) => n.path.toLowerCase().includes(q)) : []), [tree, q])

  const pick = (path: string) => {
    onChange(path)
    close()
  }
  const makeInside = () => {
    const name = made.trim().replace(/^\/+|\/+$/g, '')
    if (!name) return
    pick(value ? `${value}/${name}` : name)
  }

  return (
    <div className="flex max-h-[26rem] min-h-0 flex-col gap-2">
      <SearchBox value={query} onChange={setQuery} placeholder="Find a folder" />
      <div className="min-h-0 flex-1 overflow-y-auto border border-line/40 tone-well-40 py-1">
        <button
          type="button"
          onClick={() => pick('')}
          className={cn(
            'flex w-full items-center gap-1.5 border-l-2 px-2 py-1 text-left transition-colors cursor-pointer',
            value ? 'border-l-transparent text-dim hover:tone-well-50 hover:text-ink' : 'border-l-accent tone-well-70 text-ink'
          )}
        >
          <Home className="h-3.5 w-3.5 shrink-0 text-accent" />
          <span className="font-ui text-[12px]">Top level</span>
        </button>
        {q
          ? hits.map((n) => (
              <button
                key={n.path}
                type="button"
                onClick={() => pick(n.path)}
                className={cn(
                  'flex w-full items-center gap-1.5 border-l-2 px-2 py-1 text-left transition-colors cursor-pointer',
                  value === n.path ? 'border-l-accent tone-well-70' : 'border-l-transparent hover:tone-well-50'
                )}
              >
                <Folder className="h-3.5 w-3.5 shrink-0 text-dim" />
                <span className="min-w-0 flex-1 truncate font-ui text-[12px] text-dim">{n.path}</span>
              </button>
            ))
          : tree.map((n) => (
              <Row
                key={n.path}
                node={n}
                value={value}
                shut={shut}
                onShut={(path) =>
                  setShut((all) => {
                    const next = new Set(all)
                    if (next.has(path)) next.delete(path)
                    else next.add(path)
                    return next
                  })
                }
                onPick={pick}
              />
            ))}
        {!q && tree.length === 0 && <span className="block px-2 py-2 font-ui text-[11px] text-faint">No folders yet. Name a new one below.</span>}
      </div>
      <div className="flex items-center gap-1.5">
        <FolderPlus className="h-3.5 w-3.5 shrink-0 text-accent" />
        <Input
          value={made}
          onChange={(e) => setMade(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            e.preventDefault()
            makeInside()
          }}
          placeholder={value ? `New folder in ${value}` : 'New folder at the top level'}
          className="h-7 flex-1 font-ui text-[12px]"
        />
        <button
          type="button"
          title="Use that new folder"
          onClick={makeInside}
          className="flex h-7 w-7 items-center justify-center border border-line/60 text-dim hover:border-accent hover:text-accent cursor-pointer"
        >
          <CornerDownLeft className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  )
}

/** Picks the folder something goes in: the folder tree as it really is, searchable, with a new one when none fits. */
export function FolderInput({ value, onChange, placeholder = 'Top level' }: { value: string; onChange: (folder: string) => void; placeholder?: string }) {
  const parts = value.split('/').filter(Boolean)
  return (
    <Popover
      align="start"
      className="w-[min(28rem,92vw)] p-3"
      rootClassName="min-w-0"
      triggerClassName="flex h-8 w-full min-w-0 items-center gap-2 border border-line/60 tone-well-40 px-2 text-left hover:border-accent/70 cursor-pointer"
      trigger={
        <>
          {parts.length ? <Folder className="h-3.5 w-3.5 shrink-0 text-accent" /> : <Home className="h-3.5 w-3.5 shrink-0 text-dim" />}
          <span className="flex min-w-0 flex-1 items-center gap-1 truncate font-ui text-[12px]">
            {parts.length ? (
              parts.map((part, i) => (
                <span key={`${part}:${i}`} className="flex min-w-0 items-center gap-1">
                  {i > 0 && <ChevronRight className="h-3 w-3 shrink-0 text-faint" />}
                  <span className={cn('truncate', i === parts.length - 1 ? 'text-ink' : 'text-dim')}>{part}</span>
                </span>
              ))
            ) : (
              <span className="text-faint">{placeholder}</span>
            )}
          </span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-dim" />
        </>
      }
    >
      {(close) => <Browser value={value} onChange={onChange} close={close} />}
    </Popover>
  )
}
