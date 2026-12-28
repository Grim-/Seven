/** A collision type's picture: a tile in its colour, hatched the way the Collision tool tints its patches. */
export function CollisionSwatch({ colour }: { colour: string }) {
  return (
    <svg viewBox="0 0 40 40" className="h-full w-full">
      <rect x="2" y="2" width="36" height="36" fill={colour} fillOpacity={0.45} stroke={colour} strokeWidth={2} />
      <path d="M2 14 L14 2 M2 26 L26 2 M2 38 L38 2 M14 38 L38 14 M26 38 L38 26" stroke={colour} strokeOpacity={0.7} strokeWidth={1.5} />
    </svg>
  )
}
