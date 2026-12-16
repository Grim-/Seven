// Auto-discover every drop-in Blueprint Map Editor tool in ./defs/*.ts
const toolModules = import.meta.glob('./defs/*.ts', { eager: true })
void toolModules
