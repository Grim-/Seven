import type { CellLoss } from '@shared/game/cellLosses'
import { areaShared, sameArea, type HeldMap, type SpaceArea, type TileArea } from '@shared/mapLayers'
import { completeMapOf } from '@shared/mapLayers/completeMap'
import { contentArea, trimPlan, type MapMark, type TrimPlan } from '@shared/mapLayers/trim'
import { spaceArea } from '@shared/maps'
import { failed } from '../../../lib/notify'
import { toast } from '../../../store/toasts'
import { Button } from '../../ui'
import type { HeldSpace } from '../useHeldDraft'
import { CellLossesChip, type CellEditHost } from './cellTools'
import { LossChip } from './LossChip'

/** What a studio gives the Trim tool. */
export interface TrimHost {
  /** Which chunks a trim cuts, and which hold the map's outermost tiles. */
  held: Pick<HeldMap, 'edgeReach' | 'trimReach'>
  /** Loads some areas of the space worked on and gives it with them in. */
  hold(areas: readonly SpaceArea[]): Promise<HeldSpace>
  /** The spots that have to stay on the map: doors, and parties standing on it. */
  fixed(): Promise<MapMark[]>
  /** The characters put on it. */
  standing(): MapMark[]
  /** Cuts the space worked on back to `area` as one undo step; what it cuts is loaded. */
  cut(area: TileArea): void
}

/** What the Trim tool works through: the space worked on, what goes with its cells, and `trim`. */
export type TrimToolHost = CellEditHost & { trim: TrimHost }

/** A trim worked out and shown, until applied or dropped. */
export interface TrimProposal {
  space: string
  plan: TrimPlan
  /** The regions that lose cells. */
  losses: CellLoss[]
}

export interface TrimOptions {
  proposal: TrimProposal | null
}

export const TRIM_TOOL = 'trim-map'

/** A size as it is written everywhere: `40 × 32`. */
export const sizeText = ({ columns, rows }: TileArea): string => `${columns} × ${rows}`

/** What cutting the space back to `area` would do, worked out with everything it cuts loaded. */
async function planned(host: TrimToolHost, area: TileArea, fixed: readonly MapMark[]): Promise<TrimPlan> {
  const held = await host.trim.hold(host.trim.held.trimReach(host.map.space, area))
  try {
    return trimPlan(held.map, area, fixed, host.trim.standing())
  } finally {
    held.release()
  }
}

/** The area everything on the space takes up (its tiles, painted collision, what stands on it, doors and parties); null when there is nothing. */
async function filledArea({ map, trim }: TrimToolHost, marks: readonly MapMark[]): Promise<TileArea | null> {
  const { space } = map
  const edge = await trim.hold(trim.held.edgeReach(space))
  try {
    // Painted collision reaching further than the tiles lies in chunks past them.
    const tiles = contentArea(edge.map, marks) ?? { ...spaceArea(map), columns: 1, rows: 1 }
    const past = await trim.hold(trim.held.trimReach(space, tiles))
    try {
      return contentArea(past.map, marks)
    } finally {
      past.release()
    }
  } finally {
    edge.release()
  }
}

/** Works out a trim to `box` (tiles), or to what is there; null, saying why, when there is nothing to trim. */
export async function proposeTrim(host: TrimToolHost, box: TileArea | null): Promise<TrimProposal | null> {
  const { space } = host.map
  const own = completeMapOf(host.map, space).area
  const fixed = await host.trim.fixed()
  const wanted = box ?? (await filledArea(host, [...fixed, ...host.trim.standing()]))
  const area = wanted && areaShared(own, wanted)
  if (!area) {
    toast.info(box ? 'Drag over the part of the map to keep' : 'There is nothing on this map yet')
    return null
  }
  if (sameArea(area, own)) {
    toast.info('There is nothing to trim')
    return null
  }
  const plan = await planned(host, area, fixed)
  return { space, plan, losses: await host.lossesOf({ removed: plan.cells, made: [], keepsOwners: false }) }
}

/** Cuts the map as proposed, checked again as the map is now; refused, naming them, while a door or a party would be left outside. */
async function applyTrim(host: TrimToolHost, { plan }: TrimProposal): Promise<void> {
  const held = await host.trim.hold(host.trim.held.trimReach(host.map.space, plan.area))
  try {
    const { blocked } = trimPlan(held.map, plan.area, await host.trim.fixed(), [])
    if (blocked.length) throw new Error(`${blockedNames(blocked).join(', ')} would be left off the map.`)
    host.trim.cut(plan.area)
  } finally {
    held.release()
  }
}

/** Each thing named once, however many of its spots there are. */
const blockedNames = (marks: readonly MapMark[]): string[] => [...new Set(marks.map((mark) => mark.name))]

/** The proposal, while it is for the space shown and still cuts something off it. */
export function liveTrim(host: TrimToolHost, { proposal }: TrimOptions): TrimProposal | null {
  if (proposal?.space !== host.map.space) return null
  const own = completeMapOf(host.map, host.map.space).area
  const left = areaShared(own, proposal.plan.area)
  return left && sameArea(left, proposal.plan.area) && !sameArea(left, own) ? proposal : null
}

/** The Trim tool's controls: how big the map is, To what's there, and while a trim shows, what goes with it, Apply and Drop. */
export function TrimBar({ host, opts, setOpts }: { host: TrimToolHost; opts: TrimOptions; setOpts(patch: Partial<TrimOptions>): void }) {
  const proposal = liveTrim(host, opts)
  const { area } = completeMapOf(host.map, host.map.space)
  const fit = () => proposeTrim(host, null).then((next) => setOpts({ proposal: next })).catch(failed('Could not work out the trim'))
  return (
    <div className="flex flex-col gap-2 p-2.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="font-data text-[11px] text-dim">{sizeText(area)}</span>
        {proposal && <span className="font-data text-[11px] text-ink">→ {sizeText(proposal.plan.area)}</span>}
        <Button size="sm" variant="secondary" className="ml-auto" onClick={() => void fit()} title="Cut the map back to the smallest box holding everything on it">
          To what&rsquo;s there
        </Button>
      </div>
      {proposal && <TrimProposalBar host={host} proposal={proposal} close={() => setOpts({ proposal: null })} />}
    </div>
  )
}

function TrimProposalBar({ host, proposal, close }: { host: TrimToolHost; proposal: TrimProposal; close(): void }) {
  const { plan, losses } = proposal
  const blocked = blockedNames(plan.blocked)
  const apply = () => void applyTrim(host, proposal).then(close).catch(failed('Could not trim the map'))
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="font-data text-[11px] text-dim">{plan.tiles ? `${plan.tiles.toLocaleString()} ${plan.tiles === 1 ? 'tile goes' : 'tiles go'}` : 'No tiles go'}</span>
      {plan.cells.length > 0 && <CellLossesChip losses={losses} note={host.lossNote} />}
      {plan.outside.length > 0 && (
        <LossChip label={`${plan.outside.length} off the map`} title="Left off the map" note="These are kept, past the map's new edge.">
          {plan.outside.map(({ name }, i) => (
            <span key={i} className="text-ink">
              {name}
            </span>
          ))}
        </LossChip>
      )}
      {blocked.length > 0 && (
        <LossChip label={`${blocked.length} in the way`} title="In the way" note="The map can't be trimmed while these are past its new edge.">
          {blocked.map((name) => (
            <span key={name} className="text-ink">
              {name}
            </span>
          ))}
        </LossChip>
      )}
      <div className="ml-auto flex items-center gap-1.5">
        <Button size="sm" variant="ghost" onClick={close}>
          Drop
        </Button>
        <Button size="sm" variant="primary" disabled={blocked.length > 0} onClick={apply} title="Cut the map back to this">
          Apply
        </Button>
      </div>
    </div>
  )
}
