import { memo, type ReactElement, type ReactNode } from 'react';
import { Bubble } from '../../../design-system/primitives/bubble.primitive';
import { Divider } from '../../../design-system/primitives/divider.primitive';
import { Markdown } from '../../../design-system/primitives/markdown.primitive';
import { Pulsar } from '../../../design-system/primitives/pulsar.primitive';
import { Recede } from '../../../design-system/primitives/recede.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { TailList } from '../../../design-system/primitives/tail-list.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Arriving, ChatEvent } from '../../../../../shared/schemas/chat.schema';
import { useWording } from '../hooks/use-wording.hook';
import { AskedComponent } from './asked.component';
import { BackgroundComponent } from './background.component';
import { CopyComponent } from './copy.component';
import { OwnToolComponent } from './own-tool.component';
import { PictureComponent } from './picture.component';
import { EvalsComponent } from './evals.component';
import { ReasoningComponent } from './reasoning.component';
import { RetargetComponent } from './retarget.component';
import { SubagentsComponent } from './subagents.component';
import { ToolComponent } from './tool.component';
import { ToolsComponent } from './tools.component';
import { useTypewriter } from '../hooks/use-typewriter.hook';

type ResultEvent = Extract<ChatEvent, { type: 'result' }>;

/** A ferramenta que passa partes do trabalho a subagentes: aparece como processos, fora dos grupos. */
const HELPS = /(?:^|\.|__)run_subagents$/;

/**
 * As ferramentas do próprio app que aparecem numa faixa delas, fora dos grupos (os sandboxes, os
 * testes e o pull request).
 */
const OWN =
  /(?:^|\.|__)(?:sandbox_start|sandbox_status|sandbox_stop|run_tests|test_run|open_pull_request)$/;

/** A ferramenta que deixa um comando rodando em background: aparece numa faixa dele, fora dos grupos. */
const BACKGROUND = /(?:^|\.|__)background_start$/;

/** Se a ferramenta aparece sozinha, à mostra (os subagentes, as do app), e não num grupo. */
function standsAlone(name: string): boolean {
  return HELPS.test(name) || OWN.test(name) || BACKGROUND.test(name);
}

interface EntryProps {
  readonly chat: string;
  readonly event: ChatEvent;
  /** Os resultados das ferramentas, pela chamada. */
  readonly results: ReadonlyMap<string, ResultEvent>;
  /** As chamadas que têm o seu evento de ferramenta (o resultado aparece junto dela). */
  readonly tools: ReadonlySet<string>;
  /** O texto fecha um turno: embaixo dele, o botão de copiar. */
  readonly final?: boolean;
}

/** O que a pessoa mandou: as imagens e o texto, à direita, com o botão de copiar o texto embaixo. */
function UserEntry({
  chat,
  event,
}: {
  readonly chat: string;
  readonly event: Extract<ChatEvent, { type: 'user' }>;
}): ReactElement {
  const wording = useWording();
  return (
    <Stack align="end" gap="small">
      {event.images.map((path) => (
        <PictureComponent chat={chat} key={path} path={path} />
      ))}
      {event.text && <Bubble variant="user">{event.text}</Bubble>}
      {event.text && <CopyComponent label={wording.copyMessage} text={event.text} />}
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

/**
 * Uma ferramenta: a chamada de subagentes como processos; as do app e o comando em background, cada
 * uma na sua faixa; as outras, como comandos.
 */
function ToolEntry(props: {
  readonly chat: string;
  readonly tool: Extract<ChatEvent, { type: 'tool' }>;
  readonly result: ResultEvent | undefined;
}): ReactElement {
  if (HELPS.test(props.tool.name)) return <SubagentsComponent {...props} />;
  if (OWN.test(props.tool.name)) return <OwnToolComponent {...props} />;
  if (BACKGROUND.test(props.tool.name)) return <BackgroundComponent {...props} />;
  return <ToolComponent {...props} />;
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
function Entry({ chat, event, results, tools, final = false }: EntryProps): ReactElement | null {
  switch (event.type) {
    case 'user':
      return <UserEntry chat={chat} event={event} />;
    case 'text':
      return (
        <Stack align="stretch" gap="tiny">
          <Markdown
            renderCopy={(text) => <CopyComponent text={text} />}
            renderPicture={(path) => <PictureComponent chat={chat} path={path} />}
          >
            {event.text}
          </Markdown>
          {final && (
            <Stack direction="row">
              <CopyComponent text={event.text} />
            </Stack>
          )}
        </Stack>
      );
    case 'reasoning':
      return <ReasoningComponent text={event.text} />;
    case 'tool':
      return (
        <Recede>
          <ToolEntry chat={chat} result={results.get(event.call)} tool={event} />
        </Recede>
      );
    case 'result':
      return <LoneResult event={event} tools={tools} />;
    case 'image':
      return (
        <Stack align="start" gap="none">
          <PictureComponent chat={chat} path={event.path} />
        </Stack>
      );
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

/** Se o evento não aparece: o resultado que vai com a ferramenta, o fim, o uso e o texto vazio. */
function silent(event: ChatEvent, tools: ReadonlySet<string>): boolean {
  if (event.type === 'result') return tools.has(event.call);
  if (event.type === 'text' || event.type === 'reasoning') return event.text.trim() === '';
  return event.type === 'end' || event.type === 'usage';
}

/** O que pode aparecer no meio de uma sequência de ferramentas sem a partir. */
const ASIDES: ReadonlySet<ChatEvent['type']> = new Set(['image', 'ask']);

/**
 * Os eventos em itens: ferramentas seguidas viram um grupo só (o que não aparece, as imagens e os
 * pedidos respondidos no meio delas não o partem; esses vêm depois do grupo); o resto fica como veio.
 * A chamada de subagentes fica sozinha, à mostra: ela é o trabalho que anda, não um comando a mais.
 */
function blocksOf(events: readonly ChatEvent[], tools: ReadonlySet<string>): Block[] {
  const blocks: Block[] = [];
  let group: ToolEvent[] | undefined;
  events.forEach((event, index) => {
    if (silent(event, tools)) return;
    if (event.type !== 'tool' || standsAlone(event.name)) {
      if (!ASIDES.has(event.type)) group = undefined;
      return void blocks.push({ kind: 'event', event, index });
    }
    if (group) return void group.push(event);
    group = [event];
    blocks.push({ kind: 'tools', first: event, tools: group, index });
  });
  return blocks;
}

/**
 * Os textos que fecham um turno (o último antes do fim dele; com o turno parado, também o último da
 * conversa): é a resposta que a pessoa leva, e que ganha o botão de copiar.
 */
function finalsOf(events: readonly ChatEvent[], running: boolean): ReadonlySet<number> {
  const finals = new Set<number>();
  let last: number | undefined;
  events.forEach((event, index) => {
    if (event.type === 'text' && event.text.trim() !== '') last = index;
    if (event.type === 'user') last = undefined;
    if (event.type !== 'end' || last === undefined) return;
    finals.add(last);
    last = undefined;
  });
  if (!running && last !== undefined) finals.add(last);
  return finals;
}

/** Se o item é uma mensagem da pessoa. */
function fromPerson(block: Block): boolean {
  return block.kind === 'event' && block.event.type === 'user';
}

/**
 * Os itens em trechos: cada mensagem da pessoa sozinha e, entre elas, o que o assistente fez. Dentro
 * de um trecho, o texto e os comandos ficam juntos; entre os trechos, o espaço maior.
 */
function stretchesOf(blocks: readonly Block[]): Block[][] {
  const stretches: Block[][] = [];
  let current: Block[] | undefined;
  for (const block of blocks) {
    if (fromPerson(block)) {
      stretches.push([block]);
      current = undefined;
      continue;
    }
    if (!current) stretches.push((current = []));
    current.push(block);
  }
  return stretches;
}

/** O texto que está chegando, aparecendo aos poucos, como num terminal. */
function ArrivingEntry({ arriving }: { readonly arriving: Arriving }): ReactElement {
  const shown = useTypewriter(arriving.text);
  return arriving.kind === 'text' ? (
    <Markdown renderCopy={(text) => <CopyComponent text={text} />}>{shown}</Markdown>
  ) : (
    <ReasoningComponent live text={shown} />
  );
}

/**
 * Os trechos da conversa, cada um junto; o que ainda chega no turno (o texto, o aviso de trabalhando)
 * vai no fim do último trecho do assistente, ou num trecho novo depois da mensagem da pessoa. Uma
 * conversa longa monta só os últimos trechos, e os de antes entram quando quem lê sobe.
 */
function Stretches({
  stretches,
  entry,
  tail,
}: {
  readonly stretches: readonly Block[][];
  readonly entry: (block: Block) => ReactElement;
  readonly tail: ReactNode;
}): ReactElement {
  const last = stretches.at(-1);
  const apart = last === undefined || last.some(fromPerson);
  return (
    <>
      <TailList items={stretches} keyOf={(stretch, index) => stretch[0]?.index ?? index}>
        {(stretch) => (
          <Stack align="stretch" gap="small">
            {stretch.map(entry)}
            {!apart && stretch === last && tail}
          </Stack>
        )}
      </TailList>
      {apart && tail && (
        <Stack align="stretch" gap="small">
          {tail}
        </Stack>
      )}
    </>
  );
}

export interface ConversationProps {
  readonly chat: string;
  readonly events: readonly ChatEvent[];
  /** Há um turno rodando: o aviso de que o assistente está trabalhando. */
  readonly running: boolean;
  /** O texto que está chegando no turno (ainda não gravado). */
  readonly arriving?: Arriving | null;
  /**
   * A resposta que fecha um turno ganha, embaixo, o botão de copiar (desligado, quem mostra a
   * conversa num quadro põe o botão fora dele).
   */
  readonly copies?: boolean;
}

/**
 * A conversa, que só rende de novo quando o que recebe muda (os eventos lidos são os mesmos até o
 * chat ser relido): abrir ou fechar outra janela, que rende a mesa inteira, não refaz a conversa das
 * janelas que já estavam abertas.
 */
const Conversation = memo(function Conversation({
  chat,
  events,
  running,
  arriving = null,
  copies = true,
}: ConversationProps): ReactElement {
  const wording = useWording();
  const results = new Map(
    events.flatMap((event) => (event.type === 'result' ? [[event.call, event] as const] : [])),
  );
  const tools = new Set(events.flatMap((event) => (event.type === 'tool' ? [event.call] : [])));
  const finals = copies ? finalsOf(events, running) : new Set<number>();
  const entry = (block: Block): ReactElement =>
    block.kind === 'tools' && block.tools.length > 1 ? (
      <Recede key={block.index}>
        <ToolsComponent chat={chat} results={results} tools={block.tools} />
      </Recede>
    ) : (
      <Entry
        chat={chat}
        event={block.kind === 'tools' ? block.first : block.event}
        final={finals.has(block.index)}
        key={block.index}
        results={results}
        tools={tools}
      />
    );
  const tail = (arriving !== null || running) && (
    <>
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
  return (
    <Stretches
      entry={entry}
      key={chat}
      stretches={stretchesOf(blocksOf(events, tools))}
      tail={tail}
    />
  );
});

/**
 * O histórico do chat, na ordem em que foi gravado: as mensagens da pessoa, o texto (em Markdown) e o
 * raciocínio do assistente, as ferramentas seguidas num grupo só, as imagens e os erros; enquanto o
 * turno roda, o texto que está chegando, aos poucos, e a estrela pulsar de trabalhando.
 */
export function ConversationComponent(props: ConversationProps): ReactElement {
  return <Conversation {...props} />;
}
