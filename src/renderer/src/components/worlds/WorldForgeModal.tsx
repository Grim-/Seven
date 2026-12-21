import { useMemo, useState } from 'react'
import { Compass, ImagePlus, Map as MapIcon, Sparkles } from 'lucide-react'
import { mapRecipeRegistry, type MapRecipeDef } from '@shared/extensions/mapGen/recipes'
import '@shared/mapGen'
import type { WorldMeta } from '@shared/world'
import { cn } from '../../lib/cn'
import { errorText } from '../../lib/format'
import { engine } from '../../lib/ipc'
import { useExtensions } from '../../lib/useExtensions'
import { toast } from '../../store/toasts'
import { openArtMenu } from '../play/stageVisuals'
import { MapRecipeThumb } from '../maps/generator/RecipeGallery'
import { AssetMedia } from '../pictures/AssetMedia'
import { Button, Input, Modal, Textarea, ToggleChips } from '../ui'

const VIBE_OPTIONS = [
  'Dark Fantasy',
  'High Fantasy',
  'Cyberpunk',
  'Sci-Fi',
  'Horror',
  'Cozy',
  'Mythic',
  'Post-Apocalyptic',
  'Steampunk',
  'Noir',
  'Sandbox'
].map((v) => ({ value: v, label: v }))

const CELL = 32

interface Props {
  open: boolean
  onClose: () => void
  onCreated: (world: WorldMeta) => void
}

/**
 * Immersive World Identity Creator — replaces bare `askText` with a visual world-building studio modal:
 * cover art (generate or pick), world name, genre/tone vibes, premise, rules, and optional starting map recipe.
 */
export function WorldForgeModal({ open, onClose, onCreated }: Props) {
  const registeredRecipes = useExtensions(mapRecipeRegistry)
  const starterRecipes = useMemo<MapRecipeDef[]>(
    () =>
      [...registeredRecipes]
        .sort((a, b) => (a.order ?? 100) - (b.order ?? 100) || a.name.localeCompare(b.name))
        .slice(0, 6),
    [registeredRecipes]
  )

  const [name, setName] = useState('')
  const [coverImage, setCoverImage] = useState<string>('')
  const [vibes, setVibes] = useState<string[]>([])
  const [premise, setPremise] = useState('')
  const [rules, setRules] = useState('')
  const [pickedRecipeId, setPickedRecipeId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)

  const reset = () => {
    setName('')
    setCoverImage('')
    setVibes([])
    setPremise('')
    setRules('')
    setPickedRecipeId(null)
    setCreating(false)
  }

  const handleClose = () => {
    reset()
    onClose()
  }

  const handleCreate = async () => {
    const cleanName = name.trim()
    if (!cleanName || creating) return
    setCreating(true)
    try {
      const created = await engine('worlds.create', { name: cleanName })
      if (vibes.length > 0) {
        await engine('worlds.setTags', { id: created.id, tags: vibes }).catch(() => undefined)
      }

      let startingMapId: string | null = null
      const chosenRecipe = pickedRecipeId ? starterRecipes.find((r) => r.id === pickedRecipeId) : null
      if (chosenRecipe) {
        const w = 128
        const h = 128
        const map = await engine('maps.create', {
          name: `${cleanName} — ${chosenRecipe.name}`,
          init: {
            size: { w: w * CELL, h: h * CELL },
            tile: { w: CELL, h: CELL }
          }
        })
        await engine('mapGraphs.applyToMap', {
          graphId: chosenRecipe.id,
          target: { kind: 'blueprint', map: map.id },
          width: w,
          height: h
        })
        await engine('worlds.useMap', { id: created.id, map: map.id })
        startingMapId = map.id
      }

      if (premise.trim() || rules.trim() || coverImage || vibes.length > 0 || startingMapId) {
        await engine('worlds.setLaunch', {
          id: created.id,
          launch: {
            premise: premise.trim(),
            setting: rules.trim(),
            tone: vibes.join(', '),
            ...(coverImage ? { coverImage } : {}),
            ...(startingMapId ? { startingMap: startingMapId } : {})
          }
        }).catch(() => undefined)
      }

      toast.success('World Forged', `"${created.name}" is ready in World Studio.`)
      reset()
      onCreated(created)
    } catch (err) {
      toast.error('Could not create world', errorText(err))
      setCreating(false)
    }
  }

  return (
    <Modal
      open={open}
      wide
      title="Forge a New World"
      onClose={handleClose}
      footer={
        <>
          <Button variant="ghost" onClick={handleClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={!name.trim() || creating}
            icon={<Sparkles className="h-3.5 w-3.5" />}
            onClick={() => void handleCreate()}
          >
            {creating ? 'Forging World…' : 'Create World'}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-5 font-ui lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        {/* Left: World Identity, Cover Art & Tone */}
        <div className="flex flex-col gap-4">
          {/* Illustrated Cover Banner */}
          <button
            type="button"
            onClick={(e) =>
              openArtMenu(e, {
                title: 'World Cover Art',
                prompt: [name.trim() || 'Fantasy world vista', vibes.join(', '), premise.trim()].filter(Boolean).join('. '),
                currentImage: coverImage || null,
                onPicked: (next) => setCoverImage(next ?? '')
              })
            }
            className="group relative flex h-44 w-full flex-col items-center justify-center overflow-hidden border border-line/60 tone-well-70 text-center transition-colors hover:border-accent cursor-pointer"
          >
            {coverImage ? (
              <>
                <AssetMedia id={coverImage} className="h-full w-full object-cover" />
                <div className="absolute inset-0 flex items-end justify-end bg-gradient-to-t from-bg/70 via-transparent to-transparent p-2.5 opacity-0 transition-opacity group-hover:opacity-100">
                  <span className="border border-accent/60 tone-panel-90 px-2 py-0.5 font-label text-[10px] font-bold caps-8 text-accent">
                    Change Cover Art
                  </span>
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center gap-2 px-4">
                <div className="flex h-11 w-11 items-center justify-center border border-accent/50 bg-accent/12 text-accent">
                  <ImagePlus className="h-5 w-5" />
                </div>
                <span className="font-display text-[13px] font-bold text-ink">Add or Generate World Cover Art</span>
                <span className="text-[11px] text-dim">Optional — click to pick a picture or generate an illustrated vista</span>
              </div>
            )}
          </button>

          <div className="flex flex-col gap-1.5">
            <label className="font-label text-[10px] font-bold caps-12 text-accent-soft">World Name</label>
            <Input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && name.trim() && !creating) void handleCreate()
              }}
              placeholder="e.g. The Sunken Spire, Neon Kowloon, Ashen Reach…"
              className="h-9 text-[13.5px] font-semibold"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="font-label text-[10px] font-bold caps-12 text-dim">Genre &amp; Atmosphere</label>
            <ToggleChips options={VIBE_OPTIONS} value={vibes} onChange={setVibes} />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="font-label text-[10px] font-bold caps-12 text-dim">Premise &amp; Opening Hook (Optional)</label>
            <Textarea
              value={premise}
              onChange={(e) => setPremise(e.target.value)}
              rows={3}
              placeholder="What defines this world? Who holds power, what feels strange or dangerous, and where do stories begin?"
              className="text-[12px]"
            />
          </div>
        </div>

        {/* Right: Starting Map Recipe & World Rules */}
        <div className="flex flex-col gap-4 border-l border-line/40 pl-0 lg:pl-5">
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-label text-[10px] font-bold caps-12 text-ok">
                <MapIcon className="h-3.5 w-3.5" />
                Starting Map (Optional)
              </span>
              {pickedRecipeId && (
                <button
                  type="button"
                  onClick={() => setPickedRecipeId(null)}
                  className="text-[10.5px] text-dim hover:text-ink cursor-pointer"
                >
                  Clear selection
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPickedRecipeId(null)}
                className={cn(
                  'flex flex-col justify-between gap-1.5 border p-2.5 text-left transition-colors cursor-pointer',
                  pickedRecipeId === null
                    ? 'border-ok bg-ok/12 text-ink'
                    : 'border-line/50 tone-well-60 text-dim hover:border-line hover:text-ink'
                )}
              >
                <Compass className="h-4 w-4 text-ok" />
                <div className="flex flex-col">
                  <span className="font-display text-[12px] font-bold text-ink">Start Blank</span>
                  <span className="text-[10px] text-dim">Add or paint maps later in Map Studio</span>
                </div>
              </button>

              {starterRecipes.map((r) => {
                const active = pickedRecipeId === r.id
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setPickedRecipeId(r.id)}
                    className={cn(
                      'flex flex-col overflow-hidden border text-left transition-colors cursor-pointer',
                      active ? 'border-accent bg-accent/14' : 'border-line/50 tone-well-60 hover:border-accent/60'
                    )}
                  >
                    <MapRecipeThumb recipe={r} className="h-16 w-full border-b border-line/35" />
                    <div className="flex flex-col px-2 py-1.5">
                      <span className="truncate font-display text-[11.5px] font-bold text-ink">{r.name}</span>
                      <span className="font-data text-[9px] uppercase text-faint">{r.category}</span>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="font-label text-[10px] font-bold caps-12 text-dim">Tone &amp; World Rules for Agents (Optional)</label>
            <Textarea
              value={rules}
              onChange={(e) => setRules(e.target.value)}
              rows={4}
              placeholder="House rules, magic/tech constraints, or storytelling notes shared with Play DM agents…"
              className="text-[12px]"
            />
          </div>
        </div>
      </div>
    </Modal>
  )
}
