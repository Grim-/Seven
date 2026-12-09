export interface ManifestType {
  type: string
  label: string
}

const types = new Map<string, ManifestType>()

export function registerManifestType(type: ManifestType): void {
  types.set(type.type, type)
}

export function manifestTypes(): ManifestType[] {
  return [...types.values()]
}

registerManifestType({ type: 'item', label: 'An item someone carries' })
registerManifestType({ type: 'character', label: 'A character standing on the map' })
