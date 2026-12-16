import { VfxColorField } from '../../VfxColorField'
import { CompactField, LayerInspectorBody, NumInput } from '../fields'
import { registerVfxLayerInspector, type VfxLayerInspectorProps } from '../registry'

function LightGlowInspector({ layer, patch }: VfxLayerInspectorProps) {
  return (
    <LayerInspectorBody layer={layer} patch={patch}>
      <div className="grid grid-cols-3 gap-1.5">
        <CompactField label="Radius (px)">
          <NumInput value={layer.lightRadius ?? 110} min={8} max={800} step={8} onChange={(v) => patch({ lightRadius: v }, 'Radius', `l:${layer.id}:lr`)} />
        </CompactField>
        <CompactField label="Intensity (%)">
          <NumInput
            value={Math.round((layer.lightIntensity ?? 0.65) * 100)}
            min={5}
            max={150}
            step={5}
            onChange={(v) => patch({ lightIntensity: Math.round(v) / 100 }, 'Glow Intensity', `l:${layer.id}:li`)}
          />
        </CompactField>
        <CompactField label="Flicker (%)">
          <NumInput
            value={Math.round((layer.lightFlicker ?? 0) * 100)}
            min={0}
            max={80}
            step={2}
            onChange={(v) => patch({ lightFlicker: Math.round(v) / 100 }, 'Flicker', `l:${layer.id}:lf`)}
          />
        </CompactField>
      </div>
      <VfxColorField label="Light Color" value={layer.lightColor ?? layer.color ?? 'accent'} onChange={(lightColor) => patch({ lightColor })} />
    </LayerInspectorBody>
  )
}

registerVfxLayerInspector({ id: 'light_glow', component: LightGlowInspector }, 'builtin')
