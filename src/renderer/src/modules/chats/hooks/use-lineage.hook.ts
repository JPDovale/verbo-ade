import type { Chat, ChatContext, ChatEvent } from '../../../../../shared/schemas/chat.schema';

type Usage = Extract<ChatEvent, { type: 'usage' }>;

/** A janela de contexto de um chat, como a seção lateral a mostra (sem leitura, nenhuma). */
export interface Reading {
  readonly chat: string;
  readonly context?: ChatContext | undefined;
}

/** Os chats que nasceram de um chat aberto, e o que a janela dele mostra a partir deles. */
export interface Lineage {
  /** O chat e todos os que nasceram dele, em qualquer nível. */
  readonly lineageOf: (chat: Chat, list: readonly Chat[]) => Chat[];
  /** De quem é o que a seção lateral mostra. */
  readonly benchedWith: (chat: Chat, list: readonly Chat[]) => Chat[];
  /** As janelas de contexto que a seção lateral mostra. */
  readonly contextsOf: (
    chat: Chat,
    list: readonly Chat[],
    events: readonly ChatEvent[],
  ) => Reading[];
  /** Se o chat é de uma sala: um agente que recebeu uma tarefa ou que tem outros trabalhando para ele. */
  readonly isRoom: (chat: Chat, members: readonly Chat[]) => boolean;
}

function lineageOf(chat: Chat, list: readonly Chat[]): Chat[] {
  const all = [chat];
  const seen = new Set([chat.id]);
  for (const one of all) {
    for (const child of list) {
      const born = child.parent === one.id || child.subagent?.caller === one.id;
      if (!born || seen.has(child.id)) continue;
      seen.add(child.id);
      all.push(child);
    }
  }
  return all;
}

/**
 * Um chat de agente ou de sala conduz a tarefa, então soma os que nasceram dele. Um chat comum conta
 * só o dele: o que os agentes que ele chamou rodaram fica nos chats deles.
 */
function benchedWith(chat: Chat, list: readonly Chat[]): Chat[] {
  return chat.subject ? lineageOf(chat, list) : [chat];
}

/**
 * A janela do chat aberto: a do `chat.md` ou, se o histórico já tem uma mais nova (a lista é relida
 * de tempos em tempos), a do histórico, com o tamanho da janela que o `chat.md` sabe.
 */
function latest(saved: ChatContext | undefined, usage: Usage | undefined): ChatContext | undefined {
  if (!usage || (saved && saved.at >= usage.at)) return saved;
  const { type: _type, ...context } = usage;
  const limit = context.limit ?? saved?.limit;
  return limit === undefined ? context : { ...context, limit };
}

/**
 * Como o `chat.md` de cada chat a guarda (o chat aberto, de antes de ela ir para o `chat.md`, pelo
 * último uso do histórico). Um chat de agente ou de sala conduz a tarefa: mostra a dele e a de cada
 * agente que nasceu dele, na ordem em que nasceram, mesmo os que ainda não terminaram o primeiro
 * turno (sem leitura). Um chat comum mostra só a dele: os agentes que ele chamou mostram as suas nos
 * chats deles.
 */
function contextsOf(chat: Chat, list: readonly Chat[], events: readonly ChatEvent[]): Reading[] {
  const usage = events.findLast((event): event is Usage => event.type === 'usage');
  const own = latest((list.find((other) => other.id === chat.id) ?? chat).context, usage);
  if (!chat.subject) return own ? [{ chat: chat.id, context: own }] : [];
  return lineageOf(chat, list).map((one) => ({
    chat: one.id,
    context: one.id === chat.id ? own : one.context,
  }));
}

function isRoom(chat: Chat, members: readonly Chat[]): boolean {
  return chat.parent !== undefined || members.length > 0;
}

const LINEAGE: Lineage = { lineageOf, benchedWith, contextsOf, isRoom };

/** Os chats que nasceram do chat aberto (os delegados e os subagentes) e o que deles a janela mostra. */
export function useLineage(): Lineage {
  return LINEAGE;
}
