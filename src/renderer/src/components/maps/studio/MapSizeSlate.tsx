import type { MapSpace } from '@shared/maps'
import { failed } from '../../../lib/notify'
import { GraphCanvasSlate } from '../../nodeGraph'
import { MapCanvasSetupPanel } from '../MapCanvasSetupPanel'
import { proposeTrim, TRIM_TOOL, type TrimToolHost } from '../tools/trimMap'
import type { AnyStudioMap } from './useStudioMap'

/** The size and grid slate of a map studio: how big the map layer is, trimming it (through the Trim tool), its tile grid and its pictures. */
export function MapSizeSlate({ studio, storageKey, tools, host, onChange, onSelectLayer }: {
  studio: Pick<AnyStudioMap, 'space' | 'sizeOpen' | 'setSizeOpen' | 'showGrid' | 'setShowGrid' | 'gridOpacity' | 'setGridOpacity'>
  storageKey: string
  tools: { selectTool(id: string, opts?: object): void }
  host: TrimToolHost
  /** The map layer changed, as one undo step. */
  onChange: (next: MapSpace) => void
  /** A picture was added; for a studio that selects pictures. */
  onSelectLayer?: (layerId: string) => void
}) {
  const { space } = studio
  return (
    <GraphCanvasSlate
      open={studio.sizeOpen}
      storageKey={storageKey}
      defaultDock="left"
      title="Map Size & Grid"
      shortTitle="Size"
      tag="SIZE"
      defaultWidth={340}
      defaultHeight={520}
      minWidth={300}
      anchor="left"
      zIndex={47}
      onClose={() => studio.setSizeOpen(false)}
    >
      {space && (
        <MapCanvasSetupPanel
          map={space}
          showGrid={studio.showGrid}
          gridOpacity={studio.gridOpacity}
          onToggleGrid={studio.setShowGrid}
          onGridOpacityChange={studio.setGridOpacity}
          onUpdateMap={onChange}
          onTrim={() => tools.selectTool(TRIM_TOOL)}
          onTrimToFit={() =>
            void proposeTrim(host, null)
              .then((proposal) => proposal && tools.selectTool(TRIM_TOOL, { proposal }))
              .catch(failed('Could not work out the trim'))
          }
          onSelectLayer={(id) => onSelectLayer?.(id)}
        />
      )}
    </GraphCanvasSlate>
  )
}
