import type { ReactElement } from 'react';
import { Bubble } from '../../../design-system/primitives/bubble.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { ChatEvent } from '../../../../../shared/schemas/chat.schema';
import { useWording } from '../hooks/use-wording.hook';
import { PictureComponent } from './picture.component';
import { ToolComponent } from './tool.component';

type ResultEvent = Extract<ChatEvent, { type: 'result' }>;

interface EntryProps {
  readonly chat: string;
  readonly event: ChatEvent;
  /** Os resultados das ferramentas, pela chamada. */
  readonly results: ReadonlyMap<string, ResultEvent>;
  /** As chamadas que têm o seu evento de ferramenta (o resultado aparece junto dela). */
  readonly tools: ReadonlySet<string>;
}

/** O que a pessoa mandou: as imagens e o texto, à direita. */
function UserEntry({
  chat,
  event,
}: {
  readonly chat: string;
  readonly event: Extract<ChatEvent, { type: 'user' }>;
}): ReactElement {
  return (
    <Stack align="end" gap="small">
      {event.images.map((path) => (
        <PictureComponent chat={chat} key={path} path={path} />
      ))}
      {event.text && <Bubble variant="user">{event.text}</Bubble>}
    </Stack>
  );
}

/** Um evento do histórico na tela; o fim de um turno não aparece. */
function Entry({ chat, event, results, tools }: EntryProps): ReactElement | null {
  switch (event.type) {
    case 'user':
      return <UserEntry chat={chat} event={event} />;
    case 'text':
      return <Bubble variant="assistant">{event.text}</Bubble>;
    case 'reasoning':
      return <Bubble variant="reasoning">{event.text}</Bubble>;
    case 'tool':
      return <ToolComponent chat={chat} result={results.get(event.call)} tool={event} />;
    case 'result':
      return tools.has(event.call) ? null : (
        <Text size="small" tone={event.ok ? 'faint' : 'danger'}>
          {event.summary}
        </Text>
      );
    case 'image':
      return <PictureComponent chat={chat} path={event.path} />;
    case 'error':
      return <Bubble variant="error">{event.message}</Bubble>;
    default:
      return null;
  }
}

export interface ConversationProps {
  readonly chat: string;
  readonly events: readonly ChatEvent[];
  /** Há um turno rodando: o aviso de que o assistente está trabalhando. */
  readonly running: boolean;
}

/**
 * O histórico do chat, na ordem em que foi gravado: as mensagens da pessoa, o texto e o raciocínio do
 * assistente, cada ferramenta com o seu resultado, as imagens e os erros.
 */
export function ConversationComponent({ chat, events, running }: ConversationProps): ReactElement {
  const wording = useWording();
  const results = new Map(
    events.flatMap((event) => (event.type === 'result' ? [[event.call, event] as const] : [])),
  );
  const tools = new Set(events.flatMap((event) => (event.type === 'tool' ? [event.call] : [])));
  return (
    <>
      {events.map((event, index) => (
        <Entry chat={chat} event={event} key={index} results={results} tools={tools} />
      ))}
      {running && (
        <Text size="small" tone="faint">
          {wording.working}
        </Text>
      )}
    </>
  );
}
