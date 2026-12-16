// Auto-discover and register all built-in map generator graph checks in ./checks/
import.meta.glob('./checks/*.ts', { eager: true })

export * from './registry'
