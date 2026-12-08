import type { ReactElement, ReactNode } from 'react';
import { Bubble } from '../../../design-system/primitives/bubble.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Markdown } from '../../../design-system/primitives/markdown.primitive';
import { Speech } from '../../../design-system/primitives/speech.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import type { Arriving, Chat, ChatEvent } from '../../../../../shared/schemas/chat.schema';
import type { Crew } from '../../agents/hooks/use-chat-tiles.hook';
import { useRuntimeLabel } from '../../agents/hooks/use-runtime-label.hook';
import { useTimeline, type Segment } from '../hooks/use-timeline.hook';
import { CopyComponent } from './copy.component';
import { useWording } from '../hooks/use-wording.hook';
import { ConversationComponent } from './conversation.component';
import { FaceComponent } from './face.component';

/** Uma das conversas juntas na tela: o que foi gravado nela e como ela está agora. */
export interface ThreadPart {
  readonly chat: Chat;
  readonly events: readonly ChatEvent[];
  readonly running: boolean;
  /** O turno dela espera a pessoa responder um pedido. */
  readonly asking: boolean;
  /** O texto que está chegando nela (ainda não gravado). */
  readonly partial: Arriving | null;
}

/** O nome de um harness pelo id. */
type HarnessName = (provider: string) => string;

/** Como chamar quem fala numa conversa: o agente, a sala ou, sem nenhum deles, o harness. */
function nameOf(chat: Chat, crew: Crew, harnessName: HarnessName): string {
  const { subject } = chat;
  if (!subject) return harnessName(chat.runtime.provider);
  const known = subject.kind === 'agent' ? crew.agents : crew.rooms;
  return known.find((candidate) => candidate.slug === subject.slug)?.name ?? subject.slug;
}

type Message = Extract<Segment, { kind: 'message' }>;

/** O que não aparece na conversa: o fim do turno, o uso e o resultado de uma ferramenta. */
const QUIET: ReadonlySet<ChatEvent['type']> = new Set(['end', 'usage', 'result']);

/** Se o trecho termina numa resposta escrita: o texto dela (o que o botão de copiar leva). */
function answerOf(events: readonly ChatEvent[]): string | undefined {
  const last = events.findLast(
    (event) =>
      !QUIET.has(event.type) &&
      !((event.type === 'text' || event.type === 'reasoning') && event.text.trim() === ''),
  );
  return last?.type === 'text' ? last.text : undefined;
}

/** A mensagem de um agente a outro, com a menção a quem a recebe. */
function Sent({
  segment,
  crew,
  harnessName,
}: {
  readonly segment: Message;
  readonly crew: Crew;
  readonly harnessName: HarnessName;
}): ReactElement {
  const { from, to, event } = segment;
  return (
    <Speech
      avatar={<FaceComponent chat={from} crew={crew} size="medium" />}
      name={nameOf(from, crew, harnessName)}
    >
      <Bubble variant="message">
        <Markdown
          mention={nameOf(to, crew, harnessName)}
          renderCopy={(text) => <CopyComponent text={text} />}
        >
          {event.text}
        </Markdown>
      </Bubble>
    </Speech>
  );
}

/** O que um deles fez e disse em seguida e, se ainda responde, o que está chegando. */
function Turn({
  part,
  events,
  live,
  crew,
  harnessName,
  onStop,
  ask,
}: {
  readonly part: ThreadPart;
  readonly events: readonly ChatEvent[];
  /** Este trecho é o fim da conversa dele: mostra que ele ainda trabalha. */
  readonly live: boolean;
  readonly crew: Crew;
  readonly harnessName: HarnessName;
  /** Interrompe o turno dele (quem conduz para pela caixa de mensagem, não por aqui). */
  readonly onStop: ((chat: string) => void) | undefined;
  /** O pedido dele que espera a pessoa: no fim do quadro, como o que ele disse por último. */
  readonly ask?: ReactNode;
}): ReactElement {
  const wording = useWording();
  const { chat } = part;
  const name = nameOf(chat, crew, harnessName);
  const working = part.asking ? 'asking' : 'working';
  const answer = live ? undefined : answerOf(events);
  return (
    <Speech
      action={
        live &&
        onStop && (
          <IconButton
            icon="stop"
            label={wording.stopAgent(name)}
            onPress={() => onStop(chat.id)}
            shape="tiny"
          />
        )
      }
      avatar={
        <FaceComponent chat={chat} crew={crew} size="medium" state={live ? working : undefined} />
      }
      detail={chat.worktree?.branch}
      name={name}
    >
      <Bubble variant="message">
        <ConversationComponent
          arriving={live ? part.partial : null}
          chat={chat.id}
          copies={false}
          events={events}
          running={live && ask === undefined}
        />
        {ask}
      </Bubble>
      {answer !== undefined && (
        <Stack direction="row">
          <CopyComponent text={answer} />
        </Stack>
      )}
    </Speech>
  );
}

/**
 * Quem aparece trabalhando na sala. Quem conduz e está só esperando um agente a quem delegou não
 * aparece (o turno dele continua rodando por baixo): fica só quem está trabalhando na vez. Um pedido
 * dele à pessoa sempre aparece. Quem espera os próprios subagentes aparece trabalhando: eles não estão
 * na sala, e os processos deles andam no trecho dele.
 */
function busyOf(parts: readonly ThreadPart[]): ReadonlySet<string> {
  const running = parts.filter((part) => part.running);
  const waiting = (part: ThreadPart): boolean =>
    !part.asking && running.some(({ chat }) => chat.parent === part.chat.id);
  return new Set(running.filter((part) => !waiting(part)).map((part) => part.chat.id));
}

export interface ThreadProps {
  /** A conversa de quem conduz primeiro; depois, as dos agentes que trabalham para ele. */
  readonly parts: readonly ThreadPart[];
  /** A conversa que pediu a tarefa a quem conduz: assina as mensagens dela, sem aparecer. */
  readonly caller?: ThreadPart | undefined;
  readonly crew: Crew;
  /** Interrompe o turno de um dos agentes. */
  readonly onStop: (chat: string) => void;
  /** O pedido de um deles que espera a pessoa (pelo chat dele): entra no quadro de quem pediu. */
  readonly asking?: { readonly chat: string; readonly ask: ReactNode } | undefined;
}

/**
 * As conversas de uma sala mostradas como uma só: a pessoa à direita e, à esquerda, cada um com o
 * rosto dele, um quadro com o que disse e fez (os comandos dentro) e as mensagens que mandou aos
 * outros, na ordem em que aconteceu. Embaixo, quem está trabalhando na vez; o pedido de um deles à
 * pessoa, no fim do quadro dele.
 */
export function ThreadComponent({
  parts,
  caller,
  crew,
  onStop,
  asking,
}: ThreadProps): ReactElement {
  const segments = useTimeline(parts, caller);
  const { nameOf: harnessName } = useRuntimeLabel();
  // Quem espera a pessoa aparece no fim, com o pedido no quadro, mesmo sem o turno marcado rodando.
  const busy = new Set([...busyOf(parts), ...(asking ? [asking.chat] : [])]);
  const byChat = new Map(parts.map((part) => [part.chat.id, part]));
  const last = segments.at(-1);
  const tail = last?.kind === 'turn' ? last.chat.id : undefined;
  const stopOf = (part: ThreadPart) => (part === parts[0] ? undefined : onStop);
  // O pedido vai no turno que está rodando de quem pediu (o último trecho dele, ou o que entra no fim).
  const askOf = (part: ThreadPart, live: boolean): ReactNode =>
    live && asking?.chat === part.chat.id ? asking.ask : undefined;
  return (
    <>
      {segments.map((segment) => {
        if (segment.kind === 'person')
          return (
            <ConversationComponent
              chat={segment.chat.id}
              events={[segment.event]}
              key={segment.key}
              running={false}
            />
          );
        if (segment.kind === 'message')
          return <Sent crew={crew} harnessName={harnessName} key={segment.key} segment={segment} />;
        const part = byChat.get(segment.chat.id);
        if (!part) return null;
        const live = busy.has(part.chat.id) && segment === last;
        return (
          <Turn
            ask={askOf(part, live)}
            crew={crew}
            harnessName={harnessName}
            events={segment.events}
            key={segment.key}
            live={live}
            onStop={stopOf(part)}
            part={part}
          />
        );
      })}
      {parts
        .filter((part) => busy.has(part.chat.id) && part.chat.id !== tail)
        .map((part) => (
          <Turn
            ask={askOf(part, true)}
            crew={crew}
            harnessName={harnessName}
            events={[]}
            key={`live-${part.chat.id}`}
            live
            onStop={stopOf(part)}
            part={part}
          />
        ))}
    </>
  );
}
