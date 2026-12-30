import { useMemo } from 'react'
import { LayoutDashboard, Library, MessageSquare, Shapes } from 'lucide-react'
import { isGameplayScene } from '@shared/almanac'
import { splitLink } from '@shared/text'
import { useDashboards } from '../../../store/dashboards'
import { useScreenSlates } from '../../../store/screenSlates'
import { useSessions } from '../../../store/sessions'
import { widgetUi } from '../../../registries/widgets'
import { entryMenuAt } from '../../../views/data/entryMenu'
import { SessionPicture } from '../../chat/SessionPicture'
import { WidgetPicture } from '../../dashboards/WidgetPicture'
import { useWidgetChoices } from '../../dashboards/useWidgetChoices'
import type { WidgetSource } from '@shared/types'
import { keepNewOnTop, keepSourceOnTop } from './keepOnTop'
import { launch, type LaunchFamily, type LaunchItem } from './launchItem'

/** The full menu of the entry a widget shows, when it shows one. */
function menuFor(source: WidgetSource, title: string, open: LaunchItem['open']): LaunchItem['onMenu'] {
  const entry = widgetUi(source).entry?.(source)
  const { kind, ref } = splitLink(entry ? `@${entry.replace('/', ':')}` : '')
  if (!kind) return undefined
  return (e) => entryMenuAt(e, kind, ref, title, [{ label: 'Open as a slate', onSelect: () => launch(open) }])
}

function useChats(): LaunchFamily {
  const sessions = useSessions((s) => s.list)
  return useMemo(() => {
    const add = useScreenSlates.getState().add
    return {
      key: 'chats',
      title: 'Chats',
      icon: <MessageSquare />,
      create: { title: 'New chat', open: () => add({ kind: 'chat', sessionId: null }, 'New chat') },
      items: sessions
        .filter((s) => !isGameplayScene(s.scene))
        .map((s) => {
          const title = s.title || 'Untitled chat'
          const open = () => add({ kind: 'chat', sessionId: s.id }, title)
          return { key: s.id, title, picture: <SessionPicture sessionId={s.id} />, open, onMenu: (e) => entryMenuAt(e, 'chat', s.id, title, [{ label: 'Open as a slate', onSelect: () => launch(open) }]) }
        })
    }
  }, [sessions])
}

/** One family per widget provider: what it can show, and making a new one. */
function useProviders(only: 'glances' | 'widgets'): LaunchFamily[] {
  const { choices, creates } = useWidgetChoices(only)
  return useMemo(
    () =>
      [...new Set([...choices, ...creates].map((c) => c.kind))].map((kind) => {
        const mine = choices.filter((c) => c.kind === kind)
        const create = creates.find((c) => c.kind === kind)
        return {
          key: `widget:${kind}`,
          title: mine[0]?.heading ?? create?.label ?? kind,
          icon: mine[0]?.icon ?? create?.icon ?? <Shapes />,
          create: create && { title: `New ${create.label.toLowerCase()}`, open: () => keepNewOnTop(kind) },
          items: mine.flatMap((c): LaunchItem[] => {
            const source = c.source()
            if (!source) return []
            const open = () => keepSourceOnTop(source, c.title)
            const picture = <WidgetPicture widget={{ id: `preview:${c.key}`, title: c.title, source, view: c.view, options: {} }} />
            return [{ key: c.key, title: c.title, picture, open, onMenu: menuFor(source, c.title, open) }]
          })
        }
      }),
    [choices, creates]
  )
}

function useBoardWidgets(): LaunchFamily {
  const boards = useDashboards((s) => s.list)
  return useMemo(
    () => ({
      key: 'boards',
      title: 'From your dashboards',
      icon: <LayoutDashboard />,
      items: boards.flatMap((board) =>
        board.widgets.map((w): LaunchItem => {
          const title = w.title || w.source.kind
          const open = () => useScreenSlates.getState().add({ kind: 'widget', dashboardId: board.id, widgetId: w.id }, title)
          return { key: `${board.id}:${w.id}`, title, detail: board.name, picture: <WidgetPicture widget={w} />, open, onMenu: menuFor(w.source, title, open) }
        })
      )
    }),
    [boards]
  )
}

/** Every type of thing that can be opened as a slate, one family each. */
export function useLaunchFamilies(browseLibrary: () => void): LaunchFamily[] {
  const chats = useChats()
  const glances = useProviders('glances')
  const widgets = useProviders('widgets')
  const boards = useBoardWidgets()
  return [
    chats,
    ...glances,
    ...widgets,
    ...(boards.items.length ? [boards] : []),
    { key: 'library', title: 'From the library', icon: <Library />, items: [], browse: browseLibrary }
  ]
}
