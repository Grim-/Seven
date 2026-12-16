import { cn } from '../../../../lib/cn'
import { useExtensions } from '../../../../lib/useExtensions'
import { vfxScreenImpactRegistry } from '../../../../vfx/impacts/registry'
import { CompactField, LayerInspectorBody, NumInput } from '../fields'
import { registerVfxLayerInspector, type VfxLayerInspectorProps } from '../registry'

function ScreenFxInspector({ layer, patch }: VfxLayerInspectorProps) {
  const impacts = useExtensions(vfxScreenImpactRegistry)
  return (
    <LayerInspectorBody layer={layer} patch={patch}>
      <CompactField label="Impact Effect">
        <div className="grid grid-cols-2 gap-1">
          {impacts.map((imp) => (
            <button
              key={imp.id}
              type="button"
              onClick={() => patch({ screenImpactId: imp.id })}
              className={cn(
                'h-7 border px-2 text-left font-ui text-[10.5px] font-semibold cursor-pointer',
                (layer.screenImpactId ?? 'shake_light') === imp.id ? 'border-alert bg-alert/18 text-alert' : 'border-line/45 tone-well-60 text-dim hover:text-ink'
              )}
            >
              {imp.label}
            </button>
          ))}
        </div>
      </CompactField>
      <CompactField label="Impact Intensity (%)">
        <NumInput
          value={Math.round((layer.screenIntensity ?? 0.7) * 100)}
          min={5}
          max={100}
          step={5}
          onChange={(v) => patch({ screenIntensity: Math.round(v) / 100 }, 'Impact Intensity', `l:${layer.id}:si`)}
          className="h-7 w-28 px-2"
        />
      </CompactField>
    </LayerInspectorBody>
  )
}

registerVfxLayerInspector({ id: 'screen_fx', component: ScreenFxInspector }, 'builtin')
