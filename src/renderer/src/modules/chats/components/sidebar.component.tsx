import { useState, type ReactElement } from 'react';
import { Dot } from '../../../design-system/primitives/dot.primitive';
import { NavItem } from '../../../design-system/primitives/nav-item.primitive';
import { NavSection } from '../../../design-system/primitives/nav-section.primitive';
import { Pulsar } from '../../../design-system/primitives/pulsar.primitive';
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
  /** O que os chats estão fazendo: cada um mostra o próprio estado. */
  readonly activity: Activity;
  /** Os agentes e as salas: uma conversa com um deles aparece com o rosto dele. */
  readonly crew: Crew;
  /** Abre um chat; sem id, começa um novo. */
  readonly onOpen: (id?: string) => void;
  readonly pulls?: ReadonlyMap<string, readonly PullView[]> | undefined;
}

/** Um chat na barra, com os delegados a partir dele (que não aparecem soltos). */
interface Entry {
  readonly chat: Chat;
  readonly members: readonly Chat[];
}

/**
 * O que a conversa está fazendo, ela ou alguém que trabalha para ela, do que mais pede a pessoa ao
 * que menos: esperando uma aprovação, esperando uma resposta, trabalhando, abandonada, terminada sem
 * ser vista, ou terminada e vista.
 */
type Status = 'approval' | 'question' | 'working' | 'abandoned' | 'unread' | 'read';

function statusOf(activity: Activity, { chat, members }: Entry): Status {
  const ids = [chat, ...members].map((one) => one.id);
  const any = (list: readonly string[]): boolean => ids.some((id) => list.includes(id));
  if (any(activity.approving)) return 'approval';
  if (any(activity.asking)) return 'question';
  if (any(activity.working)) return 'working';
  if (chat.abandonedAt !== undefined) return 'abandoned';
  if (any(activity.unread)) return 'unread';
  return 'read';
}

/** O que o mascote mostra em cada estado (terminado e visto, parado). */
const STATES = {
  approval: 'asking',
  question: 'asking',
  working: 'working',
  abandoned: 'sleeping',
  unread: 'done',
  read: undefined,
} as const;

/** Os estados que pedem a atenção da pessoa: o nome fica em destaque. */
const CALLING: ReadonlySet<Status> = new Set(['approval', 'question', 'unread']);

/** Quando a conversa teve a última mensagem: a dela ou a de quem trabalha para ela. */
function lastOf({ chat, members }: Entry): string {
  return [chat, ...members]
    .map((one) => one.lastAt ?? one.createdAt)
    .reduce((latest, at) => (at > latest ? at : latest));
}

/**
 * O sinal do estado, à direita: um ponto da cor dele, ou a estrela de trabalhando (terminada e vista,
 * ou abandonada, nenhum: a linha de baixo diz).
 */
function Mark({ status }: { readonly status: Status }): ReactElement | null {
  const wording = useWording();
  if (status === 'working') return <Pulsar label={wording.busy} />;
  if (status === 'approval') return <Dot label={wording.asking} tone="amber" />;
  if (status === 'question') return <Dot label={wording.answering} tone="violet" />;
  if (status === 'unread') return <Dot label={wording.unread} tone="accent" />;
  return null;
}

/** A frase do estado que vai na frente da linha de baixo (os outros se veem pelo sinal). */
function sayingOf(status: Status, wording: Wording): string | undefined {
  if (status === 'approval') return wording.asking;
  if (status === 'question') return wording.answering;
  if (status === 'abandoned') return wording.abandoned;
  return undefined;
}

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
 * Um chat na barra: com quem ele conversa (o mascote do agente, a marca da sala ou a do provedor,
 * no estado dele), o título e, embaixo, o agente (com a branch da tarefa), a sala ou o modelo, com o
 * que ele espera da pessoa na frente. À direita, o sinal do estado e o PR aberto. Quando ele delegou
 * tarefas, é a sala inteira num item só. Enquanto os agentes e as salas do lugar não chegam, o esboço
 * dele, do mesmo tamanho: o rosto e a linha de baixo não trocam na frente da pessoa.
 */
function Item({
  entry,
  crew,
  status,
  opened,
  onOpen,
  pulls,
}: {
  readonly entry: Entry;
  readonly crew: Crew;
  readonly status: Status;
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
  const saying = sayingOf(status, wording);
  const detail = detailOf(entry, crew, wording);
  const mark = <Mark status={status} />;
  const accessory =
    pull === undefined && status !== 'working' && !CALLING.has(status) ? undefined : (
      <>
        {mark}
        {pull !== undefined && <PullComponent compact pull={pull} />}
      </>
    );
  return (
    <NavItem
      accessory={accessory}
      active={family.some((one) => opened.includes(one.id))}
      detail={saying === undefined ? detail : `${saying} · ${detail}`}
      emphasis={CALLING.has(status)}
      height="roomy"
      label={chat.title.trim() || wording.untitled}
      leading={
        <FaceComponent
          chat={chat}
          crew={crew}
          members={members}
          size="large"
          state={STATES[status]}
        />
      }
      onPress={() => onOpen(chat.id)}
    />
  );
}

/**
 * Os chats de um grupo da barra lateral (a pasta pessoal ou um projeto), da última mensagem mais nova
 * para a mais velha, sem seções: o que cada um faz (espera aprovação, espera resposta, trabalha,
 * terminou sem ser visto, terminou, foi abandonado) aparece no próprio item. Os arquivados ficam
 * guardados no fim, atrás de um item que os mostra. Um chat só entra aqui depois de nascer (o que
 * ainda está sendo escrito fica só na janela dele). Os chats delegados ficam dentro do chat que os
 * abriu.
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
  const [showing, setShowing] = useState(false);
  const family = useFamily(chats);
  const entries = family.roots
    .map((chat) => ({ chat, members: family.membersOf(chat.id) }))
    .toSorted((one, other) => lastOf(other).localeCompare(lastOf(one)));
  const live = entries.filter(({ chat }) => chat.archivedAt === undefined);
  const archived = entries.filter(({ chat }) => chat.archivedAt !== undefined);
  const item = (entry: Entry): ReactElement => (
    <Item
      crew={crew}
      entry={entry}
      key={entry.chat.id}
      onOpen={onOpen}
      opened={opened}
      pulls={pulls}
      status={statusOf(activity, entry)}
    />
  );
  return (
    <>
      {live.length > 0 && <NavSection level="nested">{live.map(item)}</NavSection>}
      {archived.length > 0 && (
        <NavSection level="nested">
          <NavItem
            active={false}
            icon="archive"
            label={wording.archived(archived.length)}
            onPress={() => setShowing(!showing)}
          />
          {showing && archived.map(item)}
        </NavSection>
      )}
    </>
  );
}
