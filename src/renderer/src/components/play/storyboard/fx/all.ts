// Auto-discover every self-registering transition under `defs/`.
// It lives here, not in `./registry`, because an eager glob is hoisted above that module's own state.
import.meta.glob('./defs/*.ts', { eager: true })
