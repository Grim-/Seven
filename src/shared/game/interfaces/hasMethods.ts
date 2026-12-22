/** True when `value` is an object with every named method. Interface guards are built on it. */
export function hasMethods(value: unknown, ...names: string[]): boolean {
  if (!value || typeof value !== 'object') return false
  const record = value as Record<string, unknown>
  return names.every((name) => typeof record[name] === 'function')
}
