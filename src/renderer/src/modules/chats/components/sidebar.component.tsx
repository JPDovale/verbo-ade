import { Fragment, useState, type ReactElement } from 'react';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { NavItem, type NavItemProps } from '../../../design-system/primitives/nav-item.primitive';
import { NavSection } from '../../../design-system/primitives/nav-section.primitive';
import { NavTree } from '../../../design-system/primitives/nav-tree.primitive';
import { Brand } from '../../../design-system/primitives/brand.primitive';
import { Skeleton } from '../../../design-system/primitives/skeleton.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Chat } from '../../../../../shared/schemas/chat.schema';
import type { PullView } from '../../../../../shared/schemas/metrics.schema';
import { PullComponent } from '../../projects/components/pull.component';
import type { Crew } from '../../agents/hooks/use-chat-tiles.hook';
import { useFamily } from '../hooks/use-family.hook';
import type { Status, StatusOf } from '../hooks/use-status.hook';
import type { Task } from '../hooks/use-task.hook';
import { useWording, type Wording } from '../hooks/use-wording.hook';
import { FaceComponent } from './face.component';
import { MarkComponent } from './mark.component';

export interface SidebarProps {
  readonly chats: readonly Chat[];
  /** Os chats abertos nas janelas, marcados na barra. */
  readonly opened: readonly (string | undefined)[];
  /** O estado de cada conversa, como o servidor o apura: cada uma mostra o próprio. */
  readonly statusOf: StatusOf;
  /** Os agentes e as salas: uma conversa com um deles aparece com o rosto dele. */
  readonly crew: Crew;
  /** Abre um chat; sem id, começa um novo. */
  readonly onOpen: (id?: string) => void;
  readonly pulls?: ReadonlyMap<string, readonly PullView[]> | undefined;
  /**
   * A tarefa de cada conversa (com os delegados): o que o clique direito oferece. Sem ela, o clique
   * direito não faz nada.
   */
  readonly taskOf?: ((chat: Chat, members: readonly Chat[]) => Task) | undefined;
  /** O que a pessoa procura: só as conversas cujo título ou linha de baixo o contêm. */
  readonly query?: string | undefined;
}

/** Um chat na barra, com os delegados a partir dele (que não aparecem soltos). */
interface Entry {
  readonly chat: Chat;
  readonly members: readonly Chat[];
}

/** O que o rosto mostra em cada estado (terminado e visto, parado). */
const STATES = {
  approval: 'asking',
  question: 'asking',
  working: 'working',
  abandoned: 'sleeping',
  concluded: undefined,
  unread: 'done',
  read: undefined,
} as const;

/** Os estados que pedem a atenção da pessoa: o nome fica em destaque. */
const CALLING: ReadonlySet<Status> = new Set(['approval', 'question', 'unread']);

/** A frase do estado que vai na frente da linha de baixo (os outros se veem pelo sinal). */
function sayingOf(status: Status, wording: Wording): string | undefined {
  if (status === 'approval') return wording.asking;
  if (status === 'question') return wording.answering;
  if (status === 'abandoned') return wording.abandoned;
  if (status === 'concluded') return wording.concluded;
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
 * As ações da conversa no clique direito, as mesmas do cabeçalho da janela dela: concluir (ou reabrir)
 * a tarefa de iteração, abandonar (ou retomar), arquivar (ou desarquivar, apagada enquanto não dá) e
 * apagar (não enquanto trabalha).
 */
function menuOf(task: Task, wording: Wording): NonNullable<NavItemProps['menu']>['items'] {
  const archiving = !task.archived;
  const { onConclude } = task;
  const conclude =
    onConclude === undefined
      ? []
      : [
          {
            id: 'conclude',
            icon: task.concluded ? ('resume' as const) : ('conclude' as const),
            label: task.concluded ? wording.reopenChat : wording.concludeChat,
            disabled: task.busy,
            onChoose: () => onConclude(!task.concluded),
          },
        ];
  return [
    ...conclude,
    {
      id: 'abandon',
      icon: task.abandoned ? 'resume' : 'abandon',
      label: task.abandoned ? wording.resumeChat : wording.abandonChat,
      onChoose: () => task.onAbandon(!task.abandoned),
    },
    {
      id: 'archive',
      icon: archiving ? 'archive' : 'unarchive',
      label: archiving ? wording.archiveChat : wording.unarchiveChat,
      disabled: archiving && task.blocked !== undefined,
      hint: archiving ? task.blocked : undefined,
      onChoose: () => task.onArchive(archiving),
    },
    {
      id: 'remove',
      icon: 'remove',
      label: wording.removeChat,
      tone: 'danger',
      disabled: task.busy,
      onChoose: task.onRemove,
    },
  ];
}

/** Quando o PR andou por último (o último evento dele; sem nenhum, nunca). */
function movedAt(pull: PullView): string {
  return pull.events.at(-1)?.at ?? '';
}

/**
 * O PR que a barra mostra ao lado da tarefa: o aberto, enquanto houver um; senão, o que andou por
 * último (mergeado ou fechado), com o ícone do desfecho dele.
 */
function shownPull(pulls: readonly PullView[]): PullView | undefined {
  return (
    pulls.find((one) => one.verdict === 'open') ??
    pulls.toSorted((a, b) => movedAt(b).localeCompare(movedAt(a))).at(0)
  );
}

/**
 * O que vai à direita de um item: o sinal do estado (enquanto trabalha ou pede a pessoa), o PR e, num
 * orquestrador, o botão que recolhe ou mostra os agentes da sala.
 */
function Accessory({
  status,
  pull,
  folded,
  onFold,
}: {
  readonly status: Status;
  readonly pull: PullView | undefined;
  readonly folded: boolean | undefined;
  readonly onFold: () => void;
}): ReactElement {
  const wording = useWording();
  return (
    <>
      {(status === 'working' || CALLING.has(status)) && <MarkComponent status={status} />}
      {pull !== undefined && <PullComponent compact pull={pull} />}
      {folded !== undefined && (
        <IconButton
          icon={folded ? 'unfoldTree' : 'foldTree'}
          label={folded ? wording.unfoldRoom : wording.foldRoom}
          onPress={onFold}
          shape="tiny"
          tone="raised"
        />
      )}
    </>
  );
}

/**
 * Um chat na barra: com quem ele conversa (o rosto do agente, a marca da sala ou a do provedor, no
 * estado dele), o título e, embaixo, o agente (com a branch da tarefa), a sala ou o modelo, com o que
 * ele espera da pessoa na frente. À direita, o sinal do estado e o PR (o aberto; senão, o mergeado ou
 * fechado). Quando ele delegou tarefas, é o orquestrador da sala: o rosto é o dele, o que os outros
 * fazem conta para ele e cada um deles tem a própria linha na árvore embaixo, que um botão à direita
 * recolhe e mostra. Enquanto os agentes e as
 * salas do lugar não chegam, o esboço dele, do mesmo tamanho: o rosto e a linha de baixo não trocam na
 * frente da pessoa.
 */
function Item({
  entry,
  crew,
  status,
  opened,
  onOpen,
  pulls,
  task,
  folded,
  onFold,
}: {
  readonly entry: Entry;
  readonly crew: Crew;
  readonly status: Status;
  readonly opened: SidebarProps['opened'];
  readonly onOpen: SidebarProps['onOpen'];
  readonly pulls: SidebarProps['pulls'];
  readonly task: Task | undefined;
  /** Num orquestrador, se a árvore dos agentes está recolhida; sem agentes, nada. */
  readonly folded: boolean | undefined;
  readonly onFold: () => void;
}): ReactElement {
  const wording = useWording();
  const { chat, members } = entry;
  const family = [chat, ...members];
  // Os subagentes contam no estado e na última mensagem, mas não mudam a linha de baixo.
  const agents = { chat, members: members.filter((one) => one.subagent === undefined) };
  const pull = shownPull(family.flatMap((one) => pulls?.get(one.id) ?? []));
  if (crew.loading === true) return <Skeleton rows={1} />;
  const saying = sayingOf(status, wording);
  const detail = detailOf(agents, crew, wording);
  const quiet = pull === undefined && folded === undefined && !signals(status);
  const accessory = quiet ? undefined : (
    <Accessory folded={folded} onFold={onFold} pull={pull} status={status} />
  );
  return (
    <NavItem
      accessory={accessory}
      active={opened.includes(chat.id)}
      detail={saying === undefined ? detail : `${saying} · ${detail}`}
      emphasis={CALLING.has(status)}
      height="cozy"
      label={chat.title.trim() || wording.untitled}
      menu={
        task && {
          title: chat.title.trim() || wording.untitled,
          hint: detail,
          items: menuOf(task, wording),
        }
      }
      leading={<FaceComponent chat={chat} crew={crew} size="medium" state={STATES[status]} />}
      onPress={() => onOpen(chat.id)}
    />
  );
}

/** Se o subagente pede um sinal: trabalha, espera a pessoa ou terminou sem ser visto. */
function signals(status: Status): boolean {
  return status === 'working' || CALLING.has(status);
}

/** Quanto cada estado pede a pessoa: o que pede mais fala pelo agente na árvore. */
const URGENCY: Readonly<Record<Status, number>> = {
  approval: 5,
  question: 5,
  unread: 4,
  working: 3,
  read: 2,
  concluded: 1,
  abandoned: 0,
};

/**
 * As conversas de um mesmo agente na sala, juntas: cada tarefa que ele recebeu é uma conversa, e o
 * agente aparece uma vez só, do mais velho ao mais novo.
 */
function byAgent(delegates: readonly Chat[]): Chat[][] {
  const groups = new Map<string, Chat[]>();
  for (const one of delegates) {
    const key = one.subject?.slug ?? one.id;
    groups.set(key, [...(groups.get(key) ?? []), one]);
  }
  return [...groups.values()];
}

/**
 * Um agente que trabalha para o orquestrador, na árvore embaixo dele, uma vez só por mais tarefas que
 * tenha recebido: o rosto e o estado da conversa dele que mais pede a pessoa (empatadas, a mais nova),
 * o nome (o título da conversa, se o agente não existe mais), quantas conversas ele tem e, enquanto
 * pede, o sinal. Pressionar abre essa conversa; o clique direito lista todas, para abrir qualquer uma.
 */
function Delegate({
  chats,
  crew,
  statusOf,
  opened,
  onOpen,
}: {
  readonly chats: readonly Chat[];
  readonly crew: Crew;
  readonly statusOf: (chat: Chat) => Status;
  readonly opened: SidebarProps['opened'];
  readonly onOpen: SidebarProps['onOpen'];
}): ReactElement | null {
  const wording = useWording();
  // A ordem se mantém entre os empatados: a última é a mais nova.
  const chat = chats
    .toSorted((one, other) => URGENCY[statusOf(one)] - URGENCY[statusOf(other)])
    .at(-1);
  if (chat === undefined) return null;
  const status = statusOf(chat);
  const agent = crew.agents.find((one) => one.slug === chat.subject?.slug);
  const name = agent?.name ?? (chat.title.trim() || wording.untitled);
  const count = chats.length > 1 && (
    <Text inline numeric size="small" tone="faint">
      {wording.conversations(chats.length)}
    </Text>
  );
  return (
    <NavItem
      accessory={
        count || signals(status) ? (
          <>
            {signals(status) && <MarkComponent status={status} />}
            {count}
          </>
        ) : undefined
      }
      active={chats.some((one) => opened.includes(one.id))}
      emphasis={CALLING.has(status)}
      label={name}
      leading={<FaceComponent chat={chat} crew={crew} size="small" state={STATES[status]} />}
      menu={
        chats.length > 1
          ? {
              title: name,
              items: chats.toReversed().map((one) => ({
                id: one.id,
                icon: 'chats' as const,
                label: one.title.trim() || wording.untitled,
                onChoose: () => onOpen(one.id),
              })),
            }
          : undefined
      }
      onPress={() => onOpen(chat.id)}
    />
  );
}

/** Um subagente na árvore: a marca do provedor, a parte que ele faz e, enquanto pede, o sinal. */
function Helper({
  chat,
  status,
  opened,
  onOpen,
}: {
  readonly chat: Chat;
  readonly status: Status;
  readonly opened: SidebarProps['opened'];
  readonly onOpen: SidebarProps['onOpen'];
}): ReactElement {
  return (
    <NavItem
      accessory={signals(status) ? <MarkComponent status={status} /> : undefined}
      active={opened.includes(chat.id)}
      emphasis={CALLING.has(status)}
      label={chat.subagent?.label ?? chat.title}
      leading={<Brand name={chat.runtime.provider} size="mini" />}
      onPress={() => onOpen(chat.id)}
    />
  );
}

/**
 * Quem aparece na árvore de uma conversa: os agentes que ela chamou, sempre, e os subagentes (os dela
 * e os dos agentes) enquanto algum deles pede um sinal ou a conversa (ou alguém dela) está aberta.
 */
function branchesOf(
  entry: Entry,
  statusOf: (chat: Chat) => Status,
  opened: SidebarProps['opened'],
): { readonly delegates: readonly Chat[]; readonly helpers: readonly Chat[] } {
  const delegates = entry.members.filter((one) => one.subagent === undefined);
  const helpers = entry.members.filter((one) => one.subagent !== undefined);
  const family = [entry.chat, ...entry.members];
  const unfolded =
    helpers.some((one) => signals(statusOf(one))) || family.some((one) => opened.includes(one.id));
  return { delegates, helpers: unfolded ? helpers : [] };
}

/** Se a conversa tem uma árvore à mostra (agentes ou subagentes): ela se recolhe. */
function branched(
  entry: Entry,
  statusOf: (chat: Chat) => Status,
  opened: SidebarProps['opened'],
): boolean {
  const { delegates, helpers } = branchesOf(entry, statusOf, opened);
  return delegates.length + helpers.length > 0;
}

/**
 * Quem trabalha para a conversa, numa árvore embaixo do item, do mais velho ao mais novo, como os
 * arquivos de uma pasta: primeiro os agentes da sala (cada um uma vez, com as conversas dele juntas),
 * depois os subagentes; a pessoa recolhe a árvore.
 */
function Tree({
  entry,
  crew,
  opened,
  statusOf,
  onOpen,
  folded,
}: {
  readonly entry: Entry;
  readonly crew: Crew;
  readonly opened: SidebarProps['opened'];
  readonly statusOf: (chat: Chat) => Status;
  readonly onOpen: SidebarProps['onOpen'];
  /** Recolhida pela pessoa: nada aparece embaixo do item. */
  readonly folded: boolean;
}): ReactElement | null {
  const { delegates, helpers } = branchesOf(entry, statusOf, opened);
  if (folded || crew.loading === true || delegates.length + helpers.length === 0) return null;
  return (
    <NavTree>
      {byAgent(delegates).map((group) => (
        <Delegate
          chats={group}
          crew={crew}
          key={group[0]?.id}
          onOpen={onOpen}
          opened={opened}
          statusOf={statusOf}
        />
      ))}
      {helpers.map((one) => (
        <Helper chat={one} key={one.id} onOpen={onOpen} opened={opened} status={statusOf(one)} />
      ))}
    </NavTree>
  );
}

/** As seções da barra, de cima para baixo: o que espera a pessoa, o que ela não leu, o resto e o que roda. */
const BANDS = ['waiting', 'unread', 'recent', 'running'] as const;
type Band = (typeof BANDS)[number];

/** Em que seção fica uma conversa, pelo estado dela. */
const BAND_OF: Readonly<Record<Status, Band>> = {
  approval: 'waiting',
  question: 'waiting',
  unread: 'unread',
  read: 'recent',
  concluded: 'recent',
  abandoned: 'recent',
  working: 'running',
};

/** O texto sem maiúsculas nem acentos, para a busca achar "revisao" em "Revisão". */
function plain(text: string): string {
  return text.normalize('NFD').replaceAll(/\p{M}/gu, '').toLocaleLowerCase();
}

/** O título de cada seção. */
function titleOf(band: Band, wording: Wording): string {
  const titles = {
    waiting: wording.waitingYou,
    unread: wording.toRead,
    recent: wording.recent,
    running: wording.running,
  };
  return titles[band];
}

/**
 * Os chats do lugar escolhido na barra lateral, em seções: no topo, o que espera a pessoa (uma
 * aprovação, uma resposta); depois, o que terminou e ela não leu; depois, o resto; embaixo, o que está
 * rodando. Dentro de cada seção, da última mensagem mais nova para a mais velha; uma seção vazia não
 * aparece. A busca deixa só as conversas cujo título ou linha de baixo contêm o que foi escrito. Os
 * arquivados não aparecem: ficam na galeria do lugar. Um chat só entra aqui depois de nascer (o que
 * ainda está sendo escrito fica só na janela dele). Quem trabalha para um chat (os agentes que ele
 * chamou e os subagentes) fica numa árvore embaixo dele, cada um com a própria linha; a pessoa recolhe
 * e mostra a árvore de cada um.
 */
export function SidebarComponent({
  chats,
  opened,
  statusOf: statuses,
  crew,
  onOpen,
  pulls,
  taskOf,
  query = '',
}: SidebarProps): ReactElement {
  const wording = useWording();
  const family = useFamily(chats);
  // As salas que a pessoa recolheu, pelo id do orquestrador: vale enquanto o app está aberto.
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set());
  const fold = (id: string): void =>
    setFolded((now) => {
      const next = new Set(now);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const statusOf = (chat: Chat): Status => statuses(chat).status;
  // A conversa vai pela última mensagem dela ou de quem trabalha para ela (o servidor sabe qual).
  const lastOf = ({ chat }: Entry): string => statuses(chat).lastAt;
  const sought = plain(query.trim());
  const matches = (entry: Entry): boolean =>
    plain(`${entry.chat.title} ${detailOf(entry, crew, wording)}`).includes(sought);
  const live = family.roots
    .map((chat) => ({ chat, members: family.membersOf(chat.id) }))
    .filter(({ chat }) => chat.archivedAt === undefined)
    .filter(matches)
    .toSorted((one, other) => lastOf(other).localeCompare(lastOf(one)));
  const item = (entry: Entry): ReactElement => (
    <Fragment key={entry.chat.id}>
      <Item
        crew={crew}
        entry={entry}
        onOpen={onOpen}
        opened={opened}
        pulls={pulls}
        folded={
          folded.has(entry.chat.id) || branched(entry, statusOf, opened)
            ? folded.has(entry.chat.id)
            : undefined
        }
        onFold={() => fold(entry.chat.id)}
        status={statusOf(entry.chat)}
        task={taskOf?.(entry.chat, entry.members)}
      />
      <Tree
        crew={crew}
        entry={entry}
        folded={folded.has(entry.chat.id)}
        onOpen={onOpen}
        opened={opened}
        statusOf={statusOf}
      />
    </Fragment>
  );
  return (
    <>
      {BANDS.map((band) => {
        const inBand = live.filter((entry) => BAND_OF[statusOf(entry.chat)] === band);
        return (
          inBand.length > 0 && (
            <NavSection key={band} level="nested" title={titleOf(band, wording)}>
              {inBand.map(item)}
            </NavSection>
          )
        );
      })}
      {sought !== '' && live.length === 0 && (
        <NavSection level="nested" title={wording.noChatFound}>
          {null}
        </NavSection>
      )}
    </>
  );
}
