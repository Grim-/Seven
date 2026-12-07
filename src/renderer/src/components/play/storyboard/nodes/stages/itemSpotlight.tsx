import { useCallback, useEffect, useRef } from 'react'
import { ChevronRight, Gem } from 'lucide-react'
import { interpolateStoryVars } from '@shared/game/storyboards'
import { engine } from '../../../../../lib/ipc'
import { failed } from '../../../../../lib/notify'
import { toast } from '../../../../../store/toasts'
import { Markdown } from '../../../../chat/Markdown'
import { AssetMedia } from '../../../../pictures/AssetMedia'
import { registerStoryNode } from '../../registry'
import { useAutoAdvance } from '../../stagePacing'
import { StageShell } from '../../StageShell'
import type { StageProps } from '../../types'

/**
 * Illustrated Item / Relic Reveal Showcase (Zelda / BG3 / Hades discovery moment).
 * Pulls live artwork, name, and description from any Catalog Item, with optional automatic grant.
 */
function ItemSpotlightStage({
  node,
  engine: vm,
  world,
  isStandalone,
  playerSheet,
  catalog,
  mergedFlags,
  dayPhase,
  activeMoodScope,
  activeWeather
}: StageProps) {
  const d = node.data
  const grantedRef = useRef(false)
  const itemId = d.itemId?.trim() || ''
  const template = itemId && catalog ? catalog.template('item', itemId) : undefined
  const tplRec = template && typeof template === 'object' ? (template as Record<string, unknown>) : null
  const tplName = typeof tplRec?.name === 'string' && tplRec.name.trim() ? tplRec.name.trim() : ''
  const tplDesc = typeof tplRec?.description === 'string' && tplRec.description.trim() ? tplRec.description.trim() : ''
  const tplImage = typeof tplRec?.image === 'string' && tplRec.image.trim() ? tplRec.image.trim() : ''

  const itemName = interpolateStoryVars(tplName || node.title || itemId || 'Mysterious Relic', mergedFlags)
  const eyebrow = interpolateStoryVars(d.subtitle?.trim() || 'Relic Discovered', mergedFlags)
  const lore = interpolateStoryVars(d.caption?.trim() || tplDesc, mergedFlags)
  const art = d.image || tplImage || null

  useEffect(() => {
    if (!d.grantItemOnView || !itemId || grantedRef.current || isStandalone || !world) return
    grantedRef.current = true
    void engine('worlds.applyMutations', {
      world,
      mutations: [{ kind: 'grant_item', itemId, quantity: d.quantity ?? 1 }],
      actorSheet: playerSheet
    })
      .then((res) => {
        if (res?.log?.length) toast.success(itemName, res.log[0])
      })
      .catch(failed(`Could not grant "${itemName}"`))
  }, [d.grantItemOnView, d.quantity, itemId, isStandalone, world, playerSheet, itemName])

  const advance = useCallback(() => {
    vm.recordBeat(`**${eyebrow}:** ${itemName}${lore ? ` — ${lore}` : ''}`)
    vm.advanceFromStage(node, 'next')
  }, [vm, eyebrow, itemName, lore, node])

  useAutoAdvance(d.autoAdvanceMs, advance)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === 'Enter') {
        e.preventDefault()
        advance()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [advance])

  return (
    <StageShell
      node={node}
      dayPhase={dayPhase}
      activeMoodScope={activeMoodScope}
      activeWeather={activeWeather}
      ambientImage={art}
      darken="deep"
      onClick={advance}
      className="relative flex h-full w-full cursor-pointer flex-col items-center justify-center overflow-hidden bg-bg p-6 select-none"
    >
      <div className="relative z-10 flex w-full max-w-lg flex-col items-center gap-4 text-center">
        <span className="font-label text-[10.5px] font-bold caps-14 text-accent">{eyebrow}</span>

        {/* Glowing Pedestal Artwork Tile */}
        <div className="relative flex items-center justify-center">
          <div
            aria-hidden
            className="pointer-events-none absolute h-56 w-56 rounded-full bg-accent/25 blur-3xl"
          />
          <div className="shell-slate relative flex h-44 w-44 items-center justify-center overflow-hidden border-2 border-accent/70 shadow-2xl sm:h-52 sm:w-52">
            {art ? (
              <AssetMedia id={art} className="h-full w-full object-cover" />
            ) : (
              <Gem className="h-14 w-14 text-accent/70" />
            )}
          </div>
        </div>

        <h1 className="font-display text-[28px] font-bold tracking-wide text-ink sm:text-[34px]">
          {itemName}
        </h1>

        {lore && (
          <div className="shell-slate w-full border-t-2 border-t-accent/65 px-6 py-4 shadow-xl">
            <Markdown text={lore} className="font-serif text-[15px] leading-relaxed text-ink/90" />
          </div>
        )}

        <div className="flex w-full items-center justify-between pt-1">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              vm.handleExit()
            }}
            className="font-ui text-[11px] font-semibold text-dim hover:text-ink cursor-pointer"
          >
            Exit
          </button>
          <span className="inline-flex items-center gap-1 font-display text-[12.5px] font-bold text-accent">
            <span>{d.grantItemOnView ? 'Claim & Continue' : 'Continue'}</span>
            <ChevronRight className="h-4 w-4 animate-pulse" />
          </span>
        </div>
      </div>
    </StageShell>
  )
}
registerStoryNode({ kind: 'item_spotlight', Stage: ItemSpotlightStage })
