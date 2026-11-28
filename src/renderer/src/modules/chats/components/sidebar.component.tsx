import type { ReactElement } from 'react';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { NavItem } from '../../../design-system/primitives/nav-item.primitive';
import { NavSection } from '../../../design-system/primitives/nav-section.primitive';
import type { Chat } from '../../../../../shared/schemas/chat.schema';
import type { Crew } from '../../agents/hooks/use-chat-tiles.hook';
import { useText } from '../../language/hooks/use-text.hook';
import type { Activity } from '../hooks/use-activity.hook';
import { useWording, type Wording } from '../hooks/use-wording.hook';
import { FaceComponent } from './face.component';

export interface SidebarProps {
  readonly chats: readonly Chat[];
  /** Os chats abertos nas janelas (`undefined`: o começo de um chat novo está aberto). */
  readonly opened: readonly (string | undefined)[];
  /** O que os chats estão fazendo: cada um aparece na seção do que faz. */
  readonly activity: Activity;
  /** Os agentes e as salas: uma conversa com um deles aparece com o rosto dele. */
  readonly crew: Crew;
  /** Abre um chat; sem id, começa um novo. */
  readonly onOpen: (id?: string) => void;
}

/** As seções pelo que o chat faz, na ordem da barra (cada chat só na primeira que lhe cabe). */
const GROUPS = ['asking', 'working', 'unread'] as const;

type Group = (typeof GROUPS)[number];

/** A seção do chat pelo que ele faz agora (nenhuma: fica em Chats). */
function groupOf(activity: Activity, id: string): Group | undefined {
  return GROUPS.find((group) => activity[group].includes(id));
}

/**
 * O que vai embaixo do título: com quem o chat conversa (o agente, com a branch da cópia de trabalho
 * da tarefa, se ela tem uma; a sala) ou, livre, o modelo.
 */
function detailOf(chat: Chat, crew: Crew, wording: Wording): string {
  const { subject } = chat;
  if (subject?.kind === 'agent') {
    const agent = crew.agents.find((candidate) => candidate.slug === subject.slug);
    if (agent) return chat.worktree ? `${agent.name} · ${chat.worktree.branch}` : agent.name;
  }
  if (subject?.kind === 'room') {
    const room = crew.rooms.find((candidate) => candidate.slug === subject.slug);
    if (room) return wording.room(room.name);
  }
  return chat.runtime.model;
}

/**
 * Um chat na barra: com quem ele conversa (o mascote do agente, a marca da sala ou a do provedor), o
 * título e, embaixo, o agente (com a branch da tarefa), a sala ou o modelo.
 */
function Item({
  chat,
  crew,
  opened,
  onOpen,
}: {
  readonly chat: Chat;
  readonly crew: Crew;
  readonly opened: SidebarProps['opened'];
  readonly onOpen: SidebarProps['onOpen'];
}): ReactElement {
  const wording = useWording();
  return (
    <NavItem
      active={opened.includes(chat.id)}
      detail={detailOf(chat, crew, wording)}
      height="roomy"
      label={chat.title.trim() || wording.untitled}
      leading={<FaceComponent chat={chat} crew={crew} size="large" />}
      onPress={() => onOpen(chat.id)}
    />
  );
}

/**
 * Os chats na barra lateral da seção, no mesmo card dos agentes. Em cima, pelo que fazem agora: os
 * que precisam de aprovação, os que estão trabalhando e os não lidos; depois, os outros, do mais
 * novo ao mais velho, com o "+" de começar outro (o chat novo aberto aparece no topo, destacado).
 */
export function SidebarComponent({
  chats,
  opened,
  activity,
  crew,
  onOpen,
}: SidebarProps): ReactElement {
  const text = useText();
  const wording = useWording();
  const titles: Readonly<Record<Group, string>> = {
    asking: wording.asking,
    working: wording.busy,
    unread: wording.unread,
  };
  const rest = chats.filter((chat) => groupOf(activity, chat.id) === undefined);
  return (
    <>
      {GROUPS.map((group) => {
        const members = chats.filter((chat) => groupOf(activity, chat.id) === group);
        if (members.length === 0) return null;
        return (
          <NavSection key={group} title={titles[group]}>
            {members.map((chat) => (
              <Item chat={chat} crew={crew} key={chat.id} onOpen={onOpen} opened={opened} />
            ))}
          </NavSection>
        );
      })}
      <NavSection
        action={
          <IconButton icon="add" label={wording.newChat} onPress={() => onOpen()} shape="small" />
        }
        title={text.chats}
      >
        {opened.includes(undefined) && (
          <NavItem
            active
            height="roomy"
            label={wording.newChat}
            leading={<Icon name="chats" size="large" />}
            onPress={() => onOpen()}
          />
        )}
        {rest.map((chat) => (
          <Item chat={chat} crew={crew} key={chat.id} onOpen={onOpen} opened={opened} />
        ))}
      </NavSection>
    </>
  );
}
