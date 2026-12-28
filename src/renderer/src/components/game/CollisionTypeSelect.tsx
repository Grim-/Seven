import { BrowsePick } from '../ui'
import { useCollisionTypes } from './useCollisionTypes'

/**
 * Picks a collision type from the game's definitions, or None ('': walk over it).
 * With `keep`, it can also be cleared (null) to keep whatever was there before.
 */
export function CollisionTypeSelect({
  value,
  onChange,
  keep = false,
  className
}: {
  value: string | null
  onChange: (value: string | null) => void
  keep?: boolean
  className?: string
}) {
  const options = useCollisionTypes()
  return (
    <BrowsePick
      value={value}
      options={options}
      placeholder={keep ? 'Keep its own' : 'Collision'}
      clearable={keep}
      onChange={(v) => onChange(keep ? v : (v ?? ''))}
      className={className}
    />
  )
}
