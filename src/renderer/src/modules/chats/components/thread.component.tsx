import type { ReactElement } from 'react';
import { Bubble } from '../../../design-system/primitives/bubble.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Markdown } from '../../../design-system/primitives/markdown.primitive';
import { Speech } from '../../../design-system/primitives/speech.primitive';
import type { Arriving, Chat, ChatEvent } from '../../../../../shared/schemas/chat.schema';
import type { Crew } from '../../agents/hooks/use-chat-tiles.hook';
import { useTimeline, type Segment } from '../hooks/use-timeline.hook';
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

const PROVIDERS = { 'claude-code': 'Claude Code', codex: 'Codex' } as const;

/**
 * Como chamar quem fala numa conversa: o agente, a sala, o subagente (pela parte dele) ou, sem
 * nenhum deles, o provedor.
 */
function nameOf(chat: Chat, crew: Crew): string {
  const { subject, subagent } = chat;
  if (subagent) return `${subagent.label} · ${PROVIDERS[chat.runtime.provider]}`;
  if (!subject) return PROVIDERS[chat.runtime.provider];
  const known = subject.kind === 'agent' ? crew.agents : crew.rooms;
  return known.find((candidate) => candidate.slug === subject.slug)?.name ?? subject.slug;
}

type Message = Extract<Segment, { kind: 'message' }>;

/** A mensagem de um agente a outro, com a menção a quem a recebe. */
function Sent({ segment, crew }: { readonly segment: Message; readonly crew: Crew }): ReactElement {
  const { from, to, event } = segment;
  return (
    <Speech
      avatar={<FaceComponent chat={from} crew={crew} size="medium" />}
      name={nameOf(from, crew)}
    >
      <Bubble variant="message">
        <Markdown mention={nameOf(to, crew)}>{event.text}</Markdown>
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
  onStop,
}: {
  readonly part: ThreadPart;
  readonly events: readonly ChatEvent[];
  /** Este trecho é o fim da conversa dele: mostra que ele ainda trabalha. */
  readonly live: boolean;
  readonly crew: Crew;
  /** Interrompe o turno dele (quem conduz para pela caixa de mensagem, não por aqui). */
  readonly onStop: ((chat: string) => void) | undefined;
}): ReactElement {
  const wording = useWording();
  const { chat } = part;
  const name = nameOf(chat, crew);
  const working = part.asking ? 'asking' : 'working';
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
          events={events}
          running={live}
        />
      </Bubble>
    </Speech>
  );
}

/**
 * Quem aparece trabalhando na sala. Quem conduz e está só esperando um agente a quem delegou não
 * aparece (o turno dele continua rodando por baixo): fica só quem está trabalhando na vez. Um pedido
 * dele à pessoa sempre aparece.
 */
function busyOf(parts: readonly ThreadPart[]): ReadonlySet<string> {
  const running = parts.filter((part) => part.running);
  const waiting = (part: ThreadPart): boolean =>
    !part.asking &&
    running.some(
      ({ chat }) => chat.parent === part.chat.id || chat.subagent?.caller === part.chat.id,
    );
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
}

/**
 * As conversas de uma sala mostradas como uma só: a pessoa à direita e, à esquerda, cada um com o
 * rosto dele, um quadro com o que disse e fez (os comandos dentro) e as mensagens que mandou aos
 * outros, na ordem em que aconteceu. Embaixo, quem está trabalhando na vez.
 */
export function ThreadComponent({ parts, caller, crew, onStop }: ThreadProps): ReactElement {
  const segments = useTimeline(parts, caller);
  const busy = busyOf(parts);
  const byChat = new Map(parts.map((part) => [part.chat.id, part]));
  const last = segments.at(-1);
  const tail = last?.kind === 'turn' ? last.chat.id : undefined;
  const stopOf = (part: ThreadPart) => (part === parts[0] ? undefined : onStop);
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
          return <Sent crew={crew} key={segment.key} segment={segment} />;
        const part = byChat.get(segment.chat.id);
        if (!part) return null;
        return (
          <Turn
            crew={crew}
            events={segment.events}
            key={segment.key}
            live={busy.has(part.chat.id) && segment === last}
            onStop={stopOf(part)}
            part={part}
          />
        );
      })}
      {parts
        .filter((part) => busy.has(part.chat.id) && part.chat.id !== tail)
        .map((part) => (
          <Turn
            crew={crew}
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
