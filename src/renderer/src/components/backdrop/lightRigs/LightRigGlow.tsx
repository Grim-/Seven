import { useEffect, type CSSProperties } from 'react'
import { lightRigColor, type LightRig } from '@shared/visualEffects'
import { ensureLightRigStoreLoaded, useLightRigStore } from '../../../store/lightRigs'

/** CSS for one ambient light washed over the stage (theme colours only). */
export function lightRigStyle(rig: LightRig): CSSProperties {
  const inner = lightRigColor(rig.innerColor, rig.inner)
  const mid = lightRigColor(rig.midColor, rig.mid)
  return {
    background: `radial-gradient(ellipse ${rig.spreadX}% ${rig.spreadY}% at ${rig.x}% ${rig.y}%, color-mix(in srgb, ${inner} ${rig.innerMix}%, transparent) 0%, color-mix(in srgb, ${mid} ${rig.midMix}%, transparent) ${rig.falloff}%, transparent 100%)`
  }
}

/** One ambient light at a strength, fading in like every stage light. */
export function LightRigGlow({ rig, intensity }: { rig: LightRig; intensity: number }) {
  const strength = Math.max(0, Math.min(1, intensity))
  if (strength <= 0) return null
  return (
    <div className="pointer-events-none absolute inset-0 transition-opacity duration-[2000ms]" style={{ opacity: strength, animation: 'reveal-fade 2s ease-out both' }}>
      <div className="absolute inset-0" style={lightRigStyle(rig)} />
    </div>
  )
}

/** A light by id (built-in or saved), kept live from the vault so edits relight every scene using it. */
export function LightRigGlowById({ id, intensity }: { id: string; intensity: number }) {
  useEffect(ensureLightRigStoreLoaded, [])
  const rig = useLightRigStore((s) => s.resolve(id))
  return rig ? <LightRigGlow rig={rig} intensity={intensity} /> : null
}
