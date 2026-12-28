import { FolderOpen } from 'lucide-react'
import { sideTabRegistry } from '../../../../registries/side'
import { FilesTab } from '../../FilesTab'

sideTabRegistry.register({ id: 'files', label: 'Files', icon: <FolderOpen className="h-3.5 w-3.5" />, order: 0, render: () => <FilesTab /> }, 'builtin')
