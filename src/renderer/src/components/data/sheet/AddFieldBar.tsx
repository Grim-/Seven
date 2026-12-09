import { useState } from 'react'
import { X } from 'lucide-react'
import { Button, Input } from '../../ui'

const SUGGESTED = ['Age', 'Pronouns', 'Race', 'Class', 'Occupation', 'Backstory', 'Personality', 'Quirks', 'Fears', 'Secrets', 'Skills', 'Inventory', 'Catchphrases', 'Voice']

export function AddFieldBar({ fields, kept, onAdd, onClose }: { fields: string[]; kept: string[]; onAdd: (name: string) => void; onClose: () => void }) {
  const [name, setName] = useState('')
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-line/40 tone-panel-40 px-5 py-3">
      <Input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && name.trim()) {
            onAdd(name.trim())
            setName('')
          }
          if (e.key === 'Escape') onClose()
        }}
        placeholder="Field name, then Enter"
        className="h-8 w-56"
      />
      {SUGGESTED.filter((s) => !fields.includes(s)).map((s) => (
        <button key={s} onClick={() => onAdd(s)} className="border border-line/50 px-2 py-0.5 font-ui text-[11px] text-accent-soft hover:border-accent hover:text-ink">
          + {s}
        </button>
      ))}
      {kept.map((h) => (
        <button key={h} title="Off the sheet; its text was kept" onClick={() => onAdd(h)} className="border border-secondary/50 px-2 py-0.5 font-ui text-[11px] text-secondary hover:border-secondary hover:text-ink">
          ↩ {h}
        </button>
      ))}
      <Button size="sm" variant="ghost" icon={<X />} title="Close" onClick={onClose} className="ml-auto" />
    </div>
  )
}
