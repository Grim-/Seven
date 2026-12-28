// Auto-discover and register every problem fix in ./defs/
import.meta.glob('./defs/*.ts', { eager: true })

export * from './registry'
