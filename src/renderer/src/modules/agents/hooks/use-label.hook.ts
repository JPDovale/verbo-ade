import { useText } from '../../language/hooks/use-text.hook';
import type { Context } from './use-tiles.hook';
import { useWording, type Wording } from './use-wording.hook';

/** Os ícones que as abas usam (nomes dos ícones do app). */
type TabIcon =
  | 'star'
  | 'chats'
  | 'agents'
  | 'rooms'
  | 'gallery'
  | 'terminal'
  | 'lab'
  | 'metrics'
  | 'queued'
  | 'settings'
  | 'browser'
  | 'automations';

/** O que a aba mostra de si: o nome e o ícone. */
export interface Label {
  readonly label: string;
  readonly icon: TabIcon;
}

/** Os nomes que só quem mostra a aba sabe: o do agente ou da sala do lugar dela, o título do chat. */
export interface Names {
  readonly agent?: string | undefined;
  readonly room?: string | undefined;
  readonly chat?: string | undefined;
}

type Words = Pick<ReturnType<typeof useText>, 'newAgent' | 'newRoom' | 'newChat'> & {
  readonly wording: Wording;
};

type Kind = Context['kind'];

/** O ícone de cada aba, pelo que ela mostra. */
const ICONS: Readonly<Record<Kind, TabIcon>> = {
  welcome: 'star',
  chat: 'chats',
  'new-chat': 'chats',
  agent: 'agents',
  'new-agent': 'agents',
  room: 'rooms',
  'new-room': 'rooms',
  gallery: 'gallery',
  sandbox: 'terminal',
  'new-sandbox': 'terminal',
  tests: 'lab',
  'test-run': 'lab',
  metrics: 'metrics',
  commands: 'queued',
  mine: 'settings',
  browser: 'browser',
  automations: 'automations',
};

/** O nome de cada aba pelo que ela mostra, sem nome próprio. */
function nameOf(kind: Kind, words: Words): string {
  const { tabNames, gallery } = words.wording;
  const names: Readonly<Record<Kind, string>> = {
    ...tabNames,
    welcome: 'Verbo ADE',
    'new-chat': words.newChat,
    agent: '',
    'new-agent': words.newAgent,
    room: '',
    'new-room': words.newRoom,
    gallery,
  };
  return names[kind];
}

/** O nome próprio do que a aba mostra, quando se sabe (um agente ou uma sala sem nome, o slug). */
function ownName(context: Context, names: Names): string | undefined {
  if (context.kind === 'chat') return names.chat;
  if (context.kind === 'agent') return names.agent ?? context.slug;
  return context.kind === 'room' ? (names.room ?? context.slug) : undefined;
}

/**
 * O nome e o ícone de uma aba pelo que ela mostra, nos textos da interface: o nome próprio, quando
 * se sabe (o do agente, o da sala, o título do chat), ou o do tipo de coisa.
 */
export function useLabel(): (context: Context, names: Names) => Label {
  const text = useText();
  const wording = useWording();
  return (context, names) => ({
    label: ownName(context, names) ?? nameOf(context.kind, { ...text, wording }),
    icon: ICONS[context.kind],
  });
}
