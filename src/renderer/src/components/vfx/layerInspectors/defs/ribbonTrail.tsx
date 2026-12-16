import { VfxColorField } from '../../VfxColorField'
import { CompactField, LayerInspectorBody, NumInput } from '../fields'
import { registerVfxLayerInspector, type VfxLayerInspectorProps } from '../registry'

function RibbonTrailInspector({ layer, patch }: VfxLayerInspectorProps) {
  return (
    <LayerInspectorBody layer={layer} patch={patch}>
      <div className="grid grid-cols-2 gap-2">
        <CompactField label="Ribbon Width (px)">
          <NumInput value={layer.ribbonWidth ?? 16} min={1} max={120} onChange={(v) => patch({ ribbonWidth: v }, 'Width', `l:${layer.id}:rw`)} />
        </CompactField>
        <CompactField label="Samples Length">
          <NumInput
            value={layer.ribbonLength ?? 14}
            min={2}
            max={48}
            onChange={(v) => patch({ ribbonLength: Math.round(v) }, 'Length', `l:${layer.id}:rl`)}
          />
        </CompactField>
      </div>
      <VfxColorField
        label="Trail Color"
        value={layer.ribbonColor ?? layer.color ?? 'accent'}
        onChange={(ribbonColor) => patch({ ribbonColor })}
      />
    </LayerInspectorBody>
  )
}

registerVfxLayerInspector({ id: 'ribbon_trail', component: RibbonTrailInspector }, 'builtin')
