import { useEffect, useState } from 'react'
import { Input, SaveState, SettingCard, SettingRow, useAutosavedState } from '../../components/ui'
import { engine } from '../../lib/ipc'
import { Chip } from '../../components/chat/References'
import { MarkdownEditor } from '../../components/data/MarkdownEditor'
import { OwnerDeck } from '../../components/cards/OwnerDeck'
import { SheetSelect } from '../../components/data/sheet/SheetSelect'
import { noteFailure } from '../../store/problems'

export function Profile() {
  const [loaded, setLoaded] = useState(false)
  const autosave = useAutosavedState<{ name: string; about: string; playerSheet: string | null }>(
    { name: '', about: '', playerSheet: null },
    (u) => engine('user.set', u),
    { when: () => loaded }
  )
  const { name, about, playerSheet } = autosave.value
  useEffect(() => {
    void engine('user.get')
      .then((u) => {
        autosave.reset({ name: u.name, about: u.about, playerSheet: u.playerSheet ?? null })
        setLoaded(true)
      })
      .catch(noteFailure('settings', 'Could not read your profile', () => setLoaded(true)))
  }, [])
  return (
    <>
    <SettingCard
      title="You"
      actions={
        <>
          <span className="font-ui text-[10.5px] text-faint">kept in this vault</span>
          <SaveState status={autosave.status} error={autosave.error} />
        </>
      }
    >
      <SettingRow label="Name" hint="What every agent calls you. When you say I, me or my, this is who they take it to mean.">
        <Input value={name} disabled={!loaded} onChange={(e) => autosave.set((u) => ({ ...u, name: e.target.value }))} placeholder="Your name" maxLength={60} className="w-72" />
      </SettingRow>
      <SettingRow label="Default character" hint="The character sheet you play as across chats (unless a world save or chat overrides it).">
        <div className="w-72">
          <SheetSelect
            value={playerSheet}
            onChange={(sheet) => autosave.set((u) => ({ ...u, playerSheet: sheet }))}
            noneLabel="None (Unassigned)"
          />
        </div>
      </SettingRow>
      <SettingRow
        wide
        label="What every agent should know"
        hint="Anything you want every agent to always have: how to talk to you, what you're into, what to avoid. @links work, the same as in chat. Kept short, since it goes into every chat."
      >
        <div className="flex min-h-44 w-full">
          <MarkdownEditor
            compact
            value={about}
            onValue={(text) => autosave.set((u) => ({ ...u, about: text.slice(0, 4000) }))}
            placeholder="Prefer concise replies unless I ask for detail. Mention your preferred units, tone, or anything agents should always keep in mind."
            className="min-w-0 flex-1"
          />
        </div>
      </SettingRow>
      <SettingRow label="Your profile page" hint="Agents know this page for everything longer. Type /profile in a chat to have an agent update it.">
        <Chip kind="page" refText="User Profile" />
      </SettingRow>
    </SettingCard>
    <SettingCard title="Your cards">
      <div className="flex h-[32rem] min-h-0 flex-col">
        <OwnerDeck owner={{ user: true }} />
      </div>
    </SettingCard>
    </>
  )
}
