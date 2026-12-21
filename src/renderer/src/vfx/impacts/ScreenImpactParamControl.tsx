import { VFX_SCREEN_IMPACT_CONTROL } from '@shared/vfx/nodes/defs/ScreenFxNode'
import { registerParamControl, type ParamControlProps } from '../../components/canvasEditor/paramControls'
import { Popover } from '../../components/ui'
import { cn } from '../../lib/cn'
import { useExtensions } from '../../lib/useExtensions'
import { vfxScreenImpactRegistry } from './registry'

/** A text setting holding a screen impact id: its name; click to pick one of the registered impacts. */
function ScreenImpactParamControl({ value, label, onChange }: ParamControlProps) {
  const impacts = useExtensions(vfxScreenImpactRegistry)
  const current = impacts.find((imp) => imp.id === value)
  return (
    <Popover
      align="start"
      side="bottom"
      className="w-[240px] p-1"
      title={label}
      trigger={
        <span className="block h-6 cursor-pointer border border-line/55 px-2 font-ui text-[11px] leading-6 text-ink hover:border-accent">
          {current?.label ?? (value || 'Default')}
        </span>
      }
    >
      {(close) => (
        <div className="flex flex-wrap gap-1">
          {impacts.map((imp) => (
            <button
              key={imp.id}
              type="button"
              title={imp.description}
              onClick={() => {
                onChange(imp.id)
                close()
              }}
              className={cn(
                'h-6 cursor-pointer border px-2 font-ui text-[10.5px] font-semibold',
                value === imp.id ? 'border-alert bg-alert/18 text-alert' : 'border-line/45 tone-well-60 text-dim hover:text-ink'
              )}
            >
              {imp.label}
            </button>
          ))}
        </div>
      )}
    </Popover>
  )
}

registerParamControl({ id: VFX_SCREEN_IMPACT_CONTROL, component: ScreenImpactParamControl })
