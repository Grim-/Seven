import { PictureField } from '../pictures/PictureField'
import { registerParamControl, type ParamControlProps } from './paramControls'

export { PICTURE_CONTROL } from '@shared/mapGen/controls'
import { PICTURE_CONTROL } from '@shared/mapGen/controls'

/** A text setting holding a picture asset id, picked from the library, disk or generation. */
export function PictureParamControl({ value, label, onChange }: ParamControlProps) {
  return <PictureField value={value || null} onChange={(id) => onChange(id ?? '')} options={{ kinds: ['image'], what: label.toLowerCase() }} />
}

registerParamControl({ id: PICTURE_CONTROL, component: PictureParamControl })
