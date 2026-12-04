// Auto-discover every self-registering layout module beside this file.
// It lives here, not in `../layouts`, because an eager glob is hoisted above that module's own state.
import.meta.glob('./*.tsx', { eager: true })
