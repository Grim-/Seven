import { useMemo } from 'react'
import { useData } from '../../../../store/data'
import { AudioAssetTilePicker, useAudioPreview } from '../../../shell/AudioCuePanel'
import { CompactField, LayerInspectorBody, NumInput } from '../fields'
import { registerVfxLayerInspector, type VfxLayerInspectorProps } from '../registry'

function AudioCueInspector({ layer, patch }: VfxLayerInspectorProps) {
  const assets = useData((s) => s.assets)
  const audioAssets = useMemo(() => assets.filter((a) => a.kind === 'audio'), [assets])
  const audioPreview = useAudioPreview()
  return (
    <LayerInspectorBody layer={layer} patch={patch}>
      <CompactField label="Vault Audio Track">
        <AudioAssetTilePicker
          assets={audioAssets}
          selectedId={layer.sfx?.trackId ?? null}
          previewId={audioPreview.previewId}
          onPreview={audioPreview.toggle}
          onPick={(asset) => patch({ sfx: { ...(layer.sfx ?? { trackId: asset.id }), trackId: asset.id } })}
          onClear={() => patch({ sfx: undefined })}
        />
      </CompactField>
      <div className="grid grid-cols-2 gap-2">
        <CompactField label="Volume (%)">
          <NumInput
            value={Math.round((layer.sfx?.volume ?? 0.85) * 100)}
            min={0}
            max={100}
            step={5}
            onChange={(v) => patch({ sfx: { trackId: layer.sfx?.trackId ?? '', volume: Math.round(v) / 100, delayMs: layer.sfx?.delayMs } })}
          />
        </CompactField>
        <CompactField label="Audio Delay (ms)">
          <NumInput
            value={layer.sfx?.delayMs ?? 0}
            min={0}
            max={10000}
            step={25}
            onChange={(v) => patch({ sfx: { trackId: layer.sfx?.trackId ?? '', volume: layer.sfx?.volume, delayMs: Math.round(v) } })}
          />
        </CompactField>
      </div>
    </LayerInspectorBody>
  )
}

registerVfxLayerInspector({ id: 'audio_cue', component: AudioCueInspector }, 'builtin')
