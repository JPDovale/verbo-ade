import type { Chat, ChatEvent } from '../../../../../shared/schemas/chat.schema';

type UserEvent = Extract<ChatEvent, { type: 'user' }>;
type ToolEvent = Extract<ChatEvent, { type: 'tool' }>;

/** Uma conversa que entra na linha do tempo: o chat e o que foi gravado nele. */
interface Part {
  readonly chat: Chat;
  readonly events: readonly ChatEvent[];
}

/**
 * Um trecho da conversa unificada: o que a pessoa mandou, a mensagem de um agente a outro ou o que
 * um deles fez e disse em seguida. A primeira
 * conversa é a de quem conduz a sala.
 */
export type Segment =
  | {
      readonly kind: 'person';
      readonly key: string;
      readonly chat: Chat;
      readonly event: UserEvent;
    }
  | {
      readonly kind: 'message';
      readonly key: string;
      readonly from: Chat;
      readonly to: Chat;
      readonly event: UserEvent;
    }
  | {
      readonly kind: 'turn';
      readonly key: string;
      readonly chat: Chat;
      readonly events: ChatEvent[];
    };

/** A posição da conversa de quem pediu a tarefa à sala: ela só diz quem mandou, não aparece. */
const OUTSIDE = -1;

/** Um evento de uma das conversas, com o lugar dele no tempo. */
interface Entry {
  readonly part: number;
  readonly chat: Chat;
  readonly index: number;
  readonly at: string;
  readonly event: ChatEvent;
}

/** As ferramentas que mandam uma mensagem a outro agente (o nome muda com o provedor). */
const SENDS = /(?:^|\.|__)(?:delegate|continue_agent)$/;

/** A ferramenta que passa partes do trabalho a subagentes. */
const HELPS = /(?:^|\.|__)run_subagents$/;

/** Um campo de texto da entrada da ferramenta, que pode vir cortada no meio. */
function fieldOf(input: string, name: string): string | undefined {
  return new RegExp(`"${name}"\\s*:\\s*"([^"]*)"`).exec(input)?.[1];
}

/** Os eventos de uma conversa, cada resultado junto da chamada dele. */
function entriesOf(part: Part, position: number): Entry[] {
  const calls = new Map(
    part.events.flatMap((event) => (event.type === 'tool' ? [[event.call, event.at]] : [])),
  );
  return part.events.map((event, index) => {
    const at = event.type === 'result' ? (calls.get(event.call) ?? event.at) : event.at;
    return { part: position, chat: part.chat, index, at, event };
  });
}

function byTime(one: Entry, other: Entry): number {
  return one.at.localeCompare(other.at) || one.part - other.part || one.index - other.index;
}

/** Se a mensagem recebida é a que esta chamada mandou. */
function delivers(tool: ToolEvent, caller: Chat, received: Entry): boolean {
  const { chat } = received;
  if (received.event.type !== 'user' || received.at < tool.at) return false;
  const conversation = fieldOf(tool.input, 'conversation');
  if (conversation !== undefined) return chat.id === conversation;
  return chat.parent === caller.id && chat.subject?.slug === fieldOf(tool.input, 'agent');
}

/** Quando a chamada terminou (nenhum: ela ainda espera os subagentes). */
function endOf(tool: ToolEvent, caller: Chat, entries: readonly Entry[]): string | undefined {
  const done = entries.find(
    ({ chat, event }) =>
      chat.id === caller.id && event.type === 'result' && event.call === tool.call,
  );
  return done?.event.at;
}

/** As mensagens que uma chamada da `run_subagents` mandou: as que os subagentes dela receberam enquanto ela esperava. */
function helpedBy(tool: ToolEvent, caller: Chat, entries: readonly Entry[]): Entry[] {
  const end = endOf(tool, caller, entries);
  return entries.filter(
    ({ chat, event, at }) =>
      event.type === 'user' &&
      chat.subagent?.caller === caller.id &&
      at >= tool.at &&
      (end === undefined || at <= end),
  );
}

/**
 * Quem mandou cada mensagem e quais chamadas viraram mensagem (elas não aparecem como ferramenta: a
 * mensagem já está na conversa). Uma chamada recusada não tem mensagem e continua aparecendo.
 */
function sendsOf(entries: readonly Entry[]): {
  readonly senders: ReadonlyMap<Entry, Chat>;
  readonly hidden: ReadonlySet<string>;
} {
  const senders = new Map<Entry, Chat>();
  const hidden = new Set<string>();
  for (const { event, chat } of entries) {
    if (event.type !== 'tool') continue;
    if (HELPS.test(event.name)) {
      const helped = helpedBy(event, chat, entries).filter((entry) => !senders.has(entry));
      for (const entry of helped) senders.set(entry, chat);
      if (helped.length > 0) hidden.add(`${chat.id} ${event.call}`);
      continue;
    }
    if (!SENDS.test(event.name)) continue;
    const received = entries.find(
      (entry) => entry.part > OUTSIDE && !senders.has(entry) && delivers(event, chat, entry),
    );
    if (!received) continue;
    senders.set(received, chat);
    hidden.add(`${chat.id} ${event.call}`);
  }
  return { senders, hidden };
}

/**
 * Se a mensagem veio depois de uma rodada de evals: é o app pedindo correção, não alguém falando (a
 * rodada, com o que falhou, já aparece no trecho do agente).
 */
function judged(part: Part, index: number): boolean {
  const before = part.events
    .slice(0, index)
    .findLast((event) => event.type !== 'end' && event.type !== 'usage');
  return before?.type === 'evals';
}

/** Se o evento aparece na conversa unificada. */
function shown(entry: Entry, hidden: ReadonlySet<string>): boolean {
  const { event, chat } = entry;
  if (entry.part === OUTSIDE || event.type === 'end' || event.type === 'usage') return false;
  if (event.type === 'text' || event.type === 'reasoning') return event.text.trim() !== '';
  if (event.type === 'tool' || event.type === 'result')
    return !hidden.has(`${chat.id} ${event.call}`);
  return true;
}

/**
 * Uma mensagem recebida: de um agente a outro ou, para quem conduz, da pessoa. A primeira que ele
 * recebe numa tarefa delegada é de quem pediu.
 */
function messageOf(
  entry: Entry,
  event: UserEvent,
  parts: readonly Part[],
  context: { readonly sender: Chat | undefined; readonly caller: Chat | undefined },
): Segment {
  const key = `${entry.chat.id}-${String(entry.index)}`;
  const message = { kind: 'message', key, to: entry.chat, event } as const;
  const part = parts[entry.part];
  const { parent } = entry.chat;
  const asker = [context.caller, ...parts.map((one) => one.chat)].find((one) => one?.id === parent);
  const from = context.sender ?? asker;
  const opening = part?.events.findIndex((one) => one.type === 'user') === entry.index;
  if (from && (entry.part > 0 || context.sender || opening)) return { ...message, from };
  return { kind: 'person', key, chat: entry.chat, event };
}

/** Se só houve comandos de outros desde o trecho, ao qual um comando ainda se junta. */
function quietSince(segments: readonly Segment[], position: number): boolean {
  return segments
    .slice(position + 1)
    .every((segment) => segment.kind === 'turn' && segment.events.every(isCommand));
}

function isCommand(event: ChatEvent): boolean {
  return event.type === 'tool' || event.type === 'result';
}

/**
 * Junta o evento ao trecho de quem o fez, se ele é o último ou se, com vários trabalhando ao mesmo
 * tempo, só comandos vieram depois: os comandos de cada um ficam juntos. `false`: começa um trecho.
 */
function joined(segments: readonly Segment[], chat: string, event: ChatEvent): boolean {
  const position = segments.findLastIndex(
    (segment) => segment.kind === 'turn' && segment.chat.id === chat,
  );
  const segment = segments[position];
  if (segment?.kind !== 'turn') return false;
  const last = position === segments.length - 1;
  if (!last && !(isCommand(event) && quietSince(segments, position))) return false;
  segment.events.push(event);
  return true;
}

/**
 * Várias conversas numa só, na ordem em que tudo aconteceu: a primeira é a de quem conduz; as outras
 * são as dos agentes que trabalham para ele. `caller` é a conversa que pediu a tarefa a quem conduz,
 * que não aparece. O que um faz em seguida fica junto, num trecho só.
 */
export function useTimeline(parts: readonly Part[], caller?: Part): readonly Segment[] {
  const entries = [
    ...parts.flatMap(entriesOf),
    ...(caller ? entriesOf(caller, OUTSIDE) : []),
  ].toSorted(byTime);
  const { senders, hidden } = sendsOf(entries);
  const segments: Segment[] = [];
  for (const entry of entries) {
    if (!shown(entry, hidden)) continue;
    const { event, chat } = entry;
    if (event.type === 'user') {
      const part = parts[entry.part];
      if (part && !senders.has(entry) && judged(part, entry.index)) continue;
      const context = { sender: senders.get(entry), caller: caller?.chat };
      segments.push(messageOf(entry, event, parts, context));
      continue;
    }
    if (joined(segments, chat.id, event)) continue;
    segments.push({
      kind: 'turn',
      key: `${chat.id}-${String(entry.index)}`,
      chat,
      events: [event],
    });
  }
  return segments;
}
