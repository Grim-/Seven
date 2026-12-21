import { useMemo, useState } from 'react'
import { Film, GitBranch, Play, Plus, Unlink, X } from 'lucide-react'
import type { Storyboard } from '@shared/game/storyboards'
import { storyRecipeRegistry } from '@shared/extensions/storyboards/recipes'
import '@shared/game/storyboards/recipes'
import { toId } from '@shared/ids'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { useLive } from '../../lib/useLive'
import { runPlayStoryboard } from '../play/storyboard/runPlayStoryboard'
import { BrowsePick, Button, Eyebrow } from '../ui'
import { StoryboardGraphEditor } from './StoryboardGraphEditor'

interface Props {
  world: string
  placeKey: string
  placeName: string
  mode?: 'editor' | 'play'
  player?: string | null
}

export function PlaceStoryboardsSection({
  world,
  placeKey,
  placeName,
  mode = 'editor',
  player = null
}: Props) {
  const boards =
    useLive<Storyboard[]>(
      () => (world ? engine('storyboards.list', { world }).catch(() => []) : Promise.resolve([])),
      'storyboards.changed',
      [world]
    ) ?? []

  const [editingBoardId, setEditingBoardId] = useState<string | null>(null)

  const isBoundToPlace = (b: Storyboard) =>
    (b.trigger.on === 'enter_place' || b.trigger.on === 'manual') && b.trigger.refId === placeKey

  const bound = useMemo(() => boards.filter(isBoundToPlace), [boards, placeKey])
  const availableToLink = useMemo(
    () =>
      boards
        .filter((b) => !isBoundToPlace(b) && (b.trigger.on === 'manual' || b.trigger.on === 'enter_place'))
        .map((b) => ({
          value: b.id,
          label: b.title || b.id,
          group: 'World Storyboards',
          note: b.description || undefined
        })),
    [boards, placeKey]
  )

  const createForPlace = async () => {
    const title = `${placeName || placeKey} Scene`
    const id = `${toId(placeKey) || 'place'}_${Date.now().toString(36)}`
    const seed = storyRecipeRegistry.get('blank')!.build(world, id, title)
    seed.trigger = { on: 'manual', once: false, refId: placeKey }
    const saved = await engine('storyboards.save', { world, storyboard: seed }).catch(
      failed('Could not create Storyboard')
    )
    if (saved) setEditingBoardId(saved.id)
  }

  const linkExisting = async (boardId: string | null) => {
    if (!boardId) return
    const target = boards.find((b) => b.id === boardId)
    if (!target) return
    await engine('storyboards.save', {
      world,
      storyboard: { ...target, trigger: { ...target.trigger, refId: placeKey } }
    }).catch(failed('Could not link Storyboard to this place'))
  }

  const unlinkBoard = async (board: Storyboard) => {
    const { refId: _removed, ...restTrigger } = board.trigger
    await engine('storyboards.save', {
      world,
      storyboard: { ...board, trigger: restTrigger }
    }).catch(failed('Could not unlink Storyboard'))
  }

  if (mode === 'play') {
    if (!bound.length) return null
    return (
      <div className="flex flex-col gap-1.5">
        <Eyebrow>Storyboards</Eyebrow>
        <div className="flex flex-col gap-1.5">
          {bound.map((b) => (
            <Button
              key={b.id}
              size="sm"
              variant="secondary"
              icon={<Play className="h-3.5 w-3.5 text-secondary-ink" />}
              onClick={() =>
                void runPlayStoryboard({
                  world,
                  title: b.title || b.id,
                  binding: { storyboardId: b.id },
                  actorSheet: player
                })
              }
              className="justify-start"
            >
              <span className="truncate">{b.title || b.id}</span>
            </Button>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-2.5 font-ui">
      <div className="flex items-center justify-between gap-2 border-b border-line/40 pb-1.5">
        <div className="flex items-center gap-1.5">
          <GitBranch className="h-3.5 w-3.5 text-accent" />
          <Eyebrow>Place Storyboards</Eyebrow>
        </div>
        <Button size="sm" variant="secondary" icon={<Plus className="h-3 w-3" />} onClick={() => void createForPlace()}>
          New Storyboard
        </Button>
      </div>

      {bound.length === 0 ? (
        <div className="border border-dashed border-line/50 tone-panel-30 p-3 text-center text-[11px] text-faint">
          No World Storyboards bound to this place yet.
        </div>
      ) : (
        <div className="flex flex-col gap-1.5">
          {bound.map((b) => (
            <div
              key={b.id}
              className="flex items-center justify-between gap-2 border border-line/60 tone-well-60 px-2.5 py-2"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <Film className="h-3 w-3 shrink-0 text-secondary-ink" />
                  <span className="truncate text-[12px] font-semibold text-ink">{b.title || b.id}</span>
                </div>
                <div className="mt-0.5 text-[10px] text-dim">
                  {b.trigger.on === 'enter_place' ? 'Auto on enter' : 'Manual'} · {b.nodes.length} node
                  {b.nodes.length === 1 ? '' : 's'}
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<GitBranch className="h-3 w-3" />}
                  onClick={() => setEditingBoardId(b.id)}
                >
                  Edit
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Unlink className="h-3 w-3" />}
                  title="Unlink from this place (keeps Storyboard in World)"
                  onClick={() => void unlinkBoard(b)}
                  className="text-dim hover:text-alert"
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {availableToLink.length > 0 && (
        <BrowsePick
          value={null}
          options={availableToLink}
          placeholder="Bind an existing World Storyboard to this place…"
          onChange={(id) => void linkExisting(id)}
        />
      )}

      {editingBoardId && (
        <div className="fixed inset-0 z-50 flex flex-col bg-bg">
          <div className="flex shrink-0 items-center justify-between border-b border-line tone-panel-90 px-4 py-2">
            <div className="flex items-center gap-2">
              <GitBranch className="h-4 w-4 text-accent" />
              <span className="font-display text-[14px] font-bold text-ink">
                Place Storyboard — {placeName || placeKey}
              </span>
            </div>
            <Button size="sm" variant="primary" icon={<X className="h-3.5 w-3.5" />} onClick={() => setEditingBoardId(null)}>
              Done
            </Button>
          </div>
          <div className="flex min-h-0 flex-1">
            <StoryboardGraphEditor worldId={world} initialBoardId={editingBoardId} />
          </div>
        </div>
      )}
    </div>
  )
}
