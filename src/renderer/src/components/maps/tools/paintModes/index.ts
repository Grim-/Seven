// Every built-in paint mode, found from its folder (a new mode is a new file there; Modules add theirs at runtime).
const modeDefs = import.meta.glob('./defs/*.tsx', { eager: true })
void modeDefs

export { PaintMode, type PaintSpot, type PaintTile } from './PaintMode'
export type { GhostTile, PaintBrushOptions, PaintStamp, PaintTarget } from './PaintTarget'
export { findPaintMode, paintModeRegistry, registerPaintMode } from './registry'
