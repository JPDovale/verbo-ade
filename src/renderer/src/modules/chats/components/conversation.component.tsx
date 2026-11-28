import type { ReactElement } from 'react';
import { Bubble } from '../../../design-system/primitives/bubble.primitive';
import { Divider } from '../../../design-system/primitives/divider.primitive';
import { Markdown } from '../../../design-system/primitives/markdown.primitive';
import { Pulsar } from '../../../design-system/primitives/pulsar.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Arriving, ChatEvent } from '../../../../../shared/schemas/chat.schema';
import { useWording } from '../hooks/use-wording.hook';
import { AskedComponent } from './asked.component';
import { PictureComponent } from './picture.component';
import { EvalsComponent } from './evals.component';
import { RetargetComponent } from './retarget.component';
import { ToolComponent } from './tool.component';
import { ToolsComponent } from './tools.component';
import { useTypewriter } from '../hooks/use-typewriter.hook';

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

/** O resultado de uma ferramenta que não tem o seu evento (os outros aparecem com a ferramenta). */
function LoneResult({
  event,
  tools,
}: {
  readonly event: ResultEvent;
  readonly tools: ReadonlySet<string>;
}): ReactElement | null {
  if (tools.has(event.call)) return null;
  return (
    <Text size="small" tone={event.ok ? 'faint' : 'danger'}>
      {event.summary}
    </Text>
  );
}

/** O turno retomado depois que o servidor parou no meio dele. */
function Resumed(): ReactElement {
  return <Divider>{useWording().resumed}</Divider>;
}

/**
 * Uma marca no meio da conversa: uma troca de como o chat roda, um turno retomado, uma rodada dos
 * evals ou um pedido já respondido.
 */
function Mark({ event }: { readonly event: ChatEvent }): ReactElement | null {
  if (event.type === 'retarget') return <RetargetComponent from={event.from} to={event.to} />;
  if (event.type === 'resume') return <Resumed />;
  if (event.type === 'evals') return <EvalsComponent event={event} />;
  return event.type === 'ask' ? <AskedComponent event={event} /> : null;
}

/** Um evento do histórico na tela; o fim de um turno e o uso da janela de contexto não aparecem. */
function Entry({ chat, event, results, tools }: EntryProps): ReactElement | null {
  switch (event.type) {
    case 'user':
      return <UserEntry chat={chat} event={event} />;
    case 'text':
      return (
        <Markdown renderPicture={(path) => <PictureComponent chat={chat} path={path} />}>
          {event.text}
        </Markdown>
      );
    case 'reasoning':
      return <Bubble variant="reasoning">{event.text}</Bubble>;
    case 'tool':
      return <ToolComponent chat={chat} result={results.get(event.call)} tool={event} />;
    case 'result':
      return <LoneResult event={event} tools={tools} />;
    case 'image':
      return <PictureComponent chat={chat} path={event.path} />;
    case 'error':
      return <Bubble variant="error">{event.message}</Bubble>;
    default:
      return <Mark event={event} />;
  }
}

type ToolEvent = Extract<ChatEvent, { type: 'tool' }>;

/** Um item da conversa: um evento sozinho, ou uma sequência de ferramentas juntas. */
type Block =
  | { readonly kind: 'event'; readonly event: ChatEvent; readonly index: number }
  | {
      readonly kind: 'tools';
      readonly first: ToolEvent;
      readonly tools: ToolEvent[];
      readonly index: number;
    };

/**
 * Os eventos em itens: ferramentas seguidas (os resultados delas entre uma e outra não contam, já
 * aparecem com elas) viram um grupo só; o resto fica como veio.
 */
function blocksOf(events: readonly ChatEvent[], tools: ReadonlySet<string>): Block[] {
  const blocks: Block[] = [];
  events.forEach((event, index) => {
    if (event.type === 'result' && tools.has(event.call)) return;
    const last = blocks.at(-1);
    if (event.type === 'tool' && last?.kind === 'tools') return void last.tools.push(event);
    blocks.push(
      event.type === 'tool'
        ? { kind: 'tools', first: event, tools: [event], index }
        : { kind: 'event', event, index },
    );
  });
  return blocks;
}

/** O texto que está chegando, aparecendo aos poucos, como num terminal. */
function ArrivingEntry({ arriving }: { readonly arriving: Arriving }): ReactElement {
  const shown = useTypewriter(arriving.text);
  return arriving.kind === 'text' ? (
    <Markdown>{shown}</Markdown>
  ) : (
    <Bubble variant="reasoning">{shown}</Bubble>
  );
}

export interface ConversationProps {
  readonly chat: string;
  readonly events: readonly ChatEvent[];
  /** Há um turno rodando: o aviso de que o assistente está trabalhando. */
  readonly running: boolean;
  /** O texto que está chegando no turno (ainda não gravado). */
  readonly arriving?: Arriving | null;
}

/**
 * O histórico do chat, na ordem em que foi gravado: as mensagens da pessoa, o texto (em Markdown) e o
 * raciocínio do assistente, as ferramentas seguidas num grupo só, as imagens e os erros; enquanto o
 * turno roda, o texto que está chegando, aos poucos, e a estrela pulsar de trabalhando.
 */
export function ConversationComponent({
  chat,
  events,
  running,
  arriving = null,
}: ConversationProps): ReactElement {
  const wording = useWording();
  const results = new Map(
    events.flatMap((event) => (event.type === 'result' ? [[event.call, event] as const] : [])),
  );
  const tools = new Set(events.flatMap((event) => (event.type === 'tool' ? [event.call] : [])));
  return (
    <>
      {blocksOf(events, tools).map((block) =>
        block.kind === 'tools' && block.tools.length > 1 ? (
          <ToolsComponent chat={chat} key={block.index} results={results} tools={block.tools} />
        ) : (
          <Entry
            chat={chat}
            event={block.kind === 'tools' ? block.first : block.event}
            key={block.index}
            results={results}
            tools={tools}
          />
        ),
      )}
      {arriving && <ArrivingEntry arriving={arriving} />}
      {running && (
        <Stack direction="row" gap="small">
          <Pulsar label={wording.working} />
          <Text inline size="small" tone="faint">
            {wording.working}
          </Text>
        </Stack>
      )}
    </>
  );
}
