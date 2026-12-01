import type { ReactElement } from 'react';
import { NavItem } from '../../../design-system/primitives/nav-item.primitive';
import { NavSection } from '../../../design-system/primitives/nav-section.primitive';
import { Skeleton } from '../../../design-system/primitives/skeleton.primitive';
import type { Chat } from '../../../../../shared/schemas/chat.schema';
import type { PullView } from '../../../../../shared/schemas/metrics.schema';
import { PullComponent } from '../../projects/components/pull.component';
import type { Crew } from '../../agents/hooks/use-chat-tiles.hook';
import type { Activity } from '../hooks/use-activity.hook';
import { useFamily } from '../hooks/use-family.hook';
import { useWording, type Wording } from '../hooks/use-wording.hook';
import { FaceComponent } from './face.component';

export interface SidebarProps {
  readonly chats: readonly Chat[];
  /** Os chats abertos nas janelas, marcados na barra. */
  readonly opened: readonly (string | undefined)[];
  /** O que os chats estão fazendo: cada um aparece na seção do que faz. */
  readonly activity: Activity;
  /** Os agentes e as salas: uma conversa com um deles aparece com o rosto dele. */
  readonly crew: Crew;
  /** Abre um chat; sem id, começa um novo. */
  readonly onOpen: (id?: string) => void;
  readonly pulls?: ReadonlyMap<string, readonly PullView[]> | undefined;
}

/** As seções pelo que o chat faz, na ordem da barra (cada chat só na primeira que lhe cabe). */
const GROUPS = ['asking', 'working', 'unread'] as const;

type Group = (typeof GROUPS)[number];

/** Um chat na barra, com os delegados a partir dele (que não aparecem soltos). */
interface Entry {
  readonly chat: Chat;
  readonly members: readonly Chat[];
}

/**
 * A seção pelo que a conversa faz agora, ela ou alguém que trabalha para ela (nenhuma: fica com os
 * outros, sem título).
 */
function groupOf(activity: Activity, { chat, members }: Entry): Group | undefined {
  const ids = [chat, ...members].map((one) => one.id);
  return GROUPS.find((group) => ids.some((id) => activity[group].includes(id)));
}

/** O que o mascote mostra em cada seção (fora delas, parado). */
const STATES = { asking: 'asking', working: 'working', unread: 'done' } as const;

/**
 * O que vai embaixo do título de uma conversa entre vários: a sala que um dos agentes lidera ou os
 * nomes deles, com a branch quando a tarefa é uma só.
 */
function roomOf({ chat, members }: Entry, crew: Crew, wording: Wording): string {
  const all = [chat, ...members];
  const joined = [
    ...new Set(all.flatMap(({ subject }) => (subject?.kind === 'agent' ? [subject.slug] : []))),
  ];
  const led = joined.flatMap((slug) => crew.rooms.filter((room) => room.lead === slug))[0];
  const names = joined.map((slug) => crew.agents.find((one) => one.slug === slug)?.name ?? slug);
  const who = led ? wording.room(led.name) : names.join(', ');
  const branches = new Set(all.flatMap((one) => (one.worktree ? [one.worktree.branch] : [])));
  return branches.size === 1 ? `${who} · ${[...branches].join('')}` : who;
}

/**
 * O que vai embaixo do título: com quem o chat conversa (o agente, com a branch da cópia de trabalho
 * da tarefa, se ela tem uma; a sala) ou, livre, o modelo. Com agentes trabalhando para ele, a sala.
 */
function detailOf(entry: Entry, crew: Crew, wording: Wording): string {
  const { chat, members } = entry;
  if (members.length > 0) return roomOf(entry, crew, wording);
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
 * título e, embaixo, o agente (com a branch da tarefa), a sala ou o modelo. Quando ele delegou
 * tarefas, é a sala inteira num item só. Enquanto os agentes e as salas do lugar não chegam, o esboço
 * dele, do mesmo tamanho: o rosto e a linha de baixo não trocam na frente da pessoa.
 */
function Item({
  entry,
  crew,
  group,
  opened,
  onOpen,
  pulls,
}: {
  readonly entry: Entry;
  readonly crew: Crew;
  readonly group?: Group;
  readonly opened: SidebarProps['opened'];
  readonly onOpen: SidebarProps['onOpen'];
  readonly pulls: SidebarProps['pulls'];
}): ReactElement {
  const wording = useWording();
  const { chat, members } = entry;
  const family = [chat, ...members];
  const pull = family
    .flatMap((one) => pulls?.get(one.id) ?? [])
    .find((one) => one.verdict === 'open');
  if (crew.loading === true) return <Skeleton rows={1} />;
  return (
    <NavItem
      accessory={pull === undefined ? undefined : <PullComponent compact pull={pull} />}
      active={family.some((one) => opened.includes(one.id))}
      detail={detailOf(entry, crew, wording)}
      height="roomy"
      label={chat.title.trim() || wording.untitled}
      leading={
        <FaceComponent
          chat={chat}
          crew={crew}
          members={members}
          size="large"
          state={group && STATES[group]}
        />
      }
      onPress={() => onOpen(chat.id)}
    />
  );
}

/**
 * Os chats de um grupo da barra lateral (a pasta pessoal ou um projeto). Em
 * cima, pelo que fazem agora: os que precisam de aprovação, os que estão trabalhando e os não lidos;
 * depois, sem título, os outros, do mais novo ao mais velho. Um chat só entra aqui depois de nascer
 * (o que ainda está sendo escrito fica só na janela dele). Os chats delegados ficam dentro do chat que os abriu.
 */
export function SidebarComponent({
  chats,
  opened,
  activity,
  crew,
  onOpen,
  pulls,
}: SidebarProps): ReactElement {
  const wording = useWording();
  const titles: Readonly<Record<Group, string>> = {
    asking: wording.asking,
    working: wording.busy,
    unread: wording.unread,
  };
  const family = useFamily(chats);
  const entries = family.roots.map((chat) => ({ chat, members: family.membersOf(chat.id) }));
  const rest = entries.filter((entry) => groupOf(activity, entry) === undefined);
  return (
    <>
      {GROUPS.map((group) => {
        const listed = entries.filter((entry) => groupOf(activity, entry) === group);
        if (listed.length === 0) return null;
        return (
          <NavSection key={group} level="nested" title={titles[group]}>
            {listed.map((entry) => (
              <Item
                crew={crew}
                entry={entry}
                group={group}
                key={entry.chat.id}
                onOpen={onOpen}
                opened={opened}
                pulls={pulls}
              />
            ))}
          </NavSection>
        );
      })}
      {rest.length > 0 && (
        <NavSection level="nested">
          {rest.map((entry) => (
            <Item
              crew={crew}
              entry={entry}
              key={entry.chat.id}
              onOpen={onOpen}
              opened={opened}
              pulls={pulls}
            />
          ))}
        </NavSection>
      )}
    </>
  );
}
