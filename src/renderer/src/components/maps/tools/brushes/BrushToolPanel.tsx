import { useDeferredValue, useMemo } from 'react'
import { LibrarySplit, PictureRail, PictureStrip, usePictureSearch } from '../../../canvasEditor/PictureGrid'
import type { CanvasTool, ToolProps } from '../../../canvasEditor/toolRegistry'
import { BrushKeyList } from './BrushKeyList'
import { BrushMixRibbon } from './BrushMixRibbon'
import type { MapBrush } from './MapBrush'
import { useBrushPick } from './useBrushPick'

/** The brush drawn as it is set, after everything else: neither opening its panel nor changing a setting waits on the picture. */
function DeferredSample<Ctx, Opts extends object>({ brush, props }: { brush: MapBrush<Ctx, Opts>; props: ToolProps<Ctx, Opts> }) {
  const shown = useDeferredValue<ToolProps<Ctx, Opts> | null>(props, null)
  return useMemo(() => shown && brush.sample(shown), [brush, shown])
}

/**
 * A brush tool's whole Slate: a search line, then a thin `LibrarySplit`. On the left everything it can paint with, one
 * picture per line (a click picks one, a Ctrl-click adds it to the mix); on the right the tool, all in view without
 * scrolling: a small picture of the brush as it is set beside how it paints, a line for each other group of settings,
 * its mix's shares, then its keys.
 */
export function BrushToolPanel<Ctx, Opts extends object>({ tool, brush, props }: { tool: CanvasTool<Ctx, Opts>; brush: MapBrush<Ctx, Opts>; props: ToolProps<Ctx, Opts> }) {
  const { choices, values, pick } = useBrushPick(brush, props)
  const { shown, bar } = usePictureSearch(choices)
  const [how, ...rest] = brush.settingGroups(props)
  return (
    <>
      <div className="shrink-0 border-b border-line/45">{bar}</div>
      <LibrarySplit
        thin
        library={shown.length > 0 ? <PictureRail choices={shown} values={values} onPick={pick} /> : <div className="py-3 text-center font-ui text-[10.5px] text-faint">None</div>}
      >
        {/* Scrolls only when the Slate itself is made shorter than this. */}
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="flex border-b border-line/50">
            <div className="my-1.5 ml-1.5 h-[88px] w-36 shrink-0 overflow-hidden border border-line/50 tone-well-70">
              <DeferredSample brush={brush} props={props} />
            </div>
            {how && (
              <div className="min-w-0 flex-1 [&>*]:border-b-0">
                <PictureStrip grid>{how.body}</PictureStrip>
              </div>
            )}
          </div>
          {rest.map((g) => (
            <PictureStrip key={g.id} line>
              {g.body}
            </PictureStrip>
          ))}
          <BrushMixRibbon brush={brush} props={props} />
          <BrushKeyList tool={tool} brush={brush} />
        </div>
      </LibrarySplit>
    </>
  )
}
