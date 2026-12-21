// Auto-discover and register all built-in graph checks in ./checks/
import.meta.glob('./checks/*.ts', { eager: true })

export * from './registry'
export { GraphProblemsPanel } from './GraphProblemsPanel'
