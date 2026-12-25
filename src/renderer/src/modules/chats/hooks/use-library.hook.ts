import { useCallback, useRef } from 'react';
import { chatsEvents } from '../../../../../shared/contracts/chats.contract';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import type { Runtime } from '../../../../../shared/schemas/agent.schema';
import type { Chat, Subject, WorktreeChoice } from '../../../../../shared/schemas/chat.schema';
import { useResources, type Resource } from '../../../shared/hooks/use-resources.hook';

/**
 * O chat novo: como ele roda e em que conta (e, num projeto, em que worktree), ou com quem ele
 * conversa (um agente, uma sala); nos dois, o projeto em que ele trabalha (a raiz dele), quando há um.
 */
export type Opening = (
  | {
      readonly connection: string;
      readonly runtime: Runtime;
      readonly worktree?: WorktreeChoice;
    }
  | { readonly subject: Subject }
) & { readonly project?: string };

type ChatsState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly chats: readonly Chat[] }
  | { readonly status: 'failed'; readonly error: AppError };

export interface Library {
  readonly state: ChatsState;
  /** Relê a lista (um chat ganhou título, terminou um turno). */
  readonly reload: () => Promise<void>;
  /** Cria um chat (como ele roda e em que conta, ou com quem conversa) e relê a lista: o chat novo, ou o erro. */
  readonly create: (opening: Opening) => Promise<Result<Chat, AppError>>;
  /**
   * Apaga um chat (a pasta inteira): ele sai da lista na hora, antes da resposta. Os pedidos seguidos
   * vão ao servidor um depois do outro, na ordem em que foram feitos; cada um relê a lista no fim (o
   * que não se apagou volta nela).
   */
  readonly remove: (id: string) => Promise<void>;
  /**
   * Arquiva ou desarquiva o chat e os que ele delegou: a lista muda na hora, antes da resposta, e a
   * recusa do servidor a desfaz (só nesses chats). Relê a lista no fim, para conferir: o erro, se não
   * deu.
   */
  readonly archive: (id: string, archived: boolean) => Promise<AppError | undefined>;
}

/** A chave do recurso no store. */
const KEY = 'chats/list';

const LOADING: ChatsState = { status: 'loading' };

/** Uma mudança pedida que o servidor ainda não respondeu: arquivar (ou desarquivar) a tarefa de um chat, ou apagar um chat. */
type Change =
  | { readonly kind: 'archive'; readonly id: string; readonly archived: boolean }
  | { readonly kind: 'remove'; readonly id: string };

/** A ponte das mudanças: a de `window.verbo` (a de cada spec começa sem nenhuma). */
type Bridge = typeof window.verbo;

/**
 * As mudanças sem resposta, por ponte, na ordem em que foram pedidas: a lista as mostra desde o
 * pedido, e toda leitura que chega antes da resposta também (uma que começou antes dele, a de um
 * `chats:changed` no meio), para o chat não voltar à barra e sair de novo.
 */
const pendings = new WeakMap<Bridge, Set<Change>>();

/**
 * A lista que o recurso tem agora, por ponte: a última que uma leitura devolveu ou que uma mudança
 * pôs. Uma mudança (e a recusa dela) parte desta, não da do último render de quem a pediu: a janela
 * que pediu pode ter fechado, e uma leitura pode ter chegado antes do render.
 */
const shown = new WeakMap<Bridge, ChatsState>();

function pendingOf(bridge: Bridge): Set<Change> {
  const known = pendings.get(bridge);
  if (known) return known;
  const pending = new Set<Change>();
  pendings.set(bridge, pending);
  return pending;
}

/** O chat e os que ele delegou, em qualquer nível (pelo `parent`): a tarefa que o servidor arquiva junta. */
function treeOf(chats: readonly Chat[], id: string): ReadonlySet<string> {
  const tree = new Set(chats.some((chat) => chat.id === id) ? [id] : []);
  for (const member of tree)
    for (const chat of chats) if (chat.parent === member) tree.add(chat.id);
  return tree;
}

/** O chat com o `archivedAt` dado; sem ele, desarquivado. */
function stamped(chat: Chat, archivedAt?: string): Chat {
  const { archivedAt: _before, ...rest } = chat;
  return archivedAt === undefined ? rest : { ...rest, archivedAt };
}

/**
 * Os chats com a mudança: arquivada, a tarefa inteira ganha o `archivedAt` (até a resposta, o da
 * última mensagem de cada chat: o instante é o servidor que grava, e a leitura seguinte o traz);
 * desarquivada, o perde; apagado, o chat sai.
 */
function changed(chats: readonly Chat[], change: Change): readonly Chat[] {
  if (change.kind === 'remove') return chats.filter((chat) => chat.id !== change.id);
  const tree = treeOf(chats, change.id);
  return chats.map((chat) => {
    if (!tree.has(chat.id)) return chat;
    if (!change.archived) return stamped(chat);
    return chat.archivedAt === undefined ? stamped(chat, chat.lastAt ?? chat.createdAt) : chat;
  });
}

/** A lista com as mudanças sem resposta, na ordem em que foram pedidas. */
function applied(state: ChatsState, pending: ReadonlySet<Change>): ChatsState {
  if (state.status !== 'ready') return state;
  let chats = state.chats;
  for (const change of pending) chats = changed(chats, change);
  return { status: 'ready', chats };
}

/** O `archivedAt` de cada chat da tarefa antes da mudança: o que uma recusa devolve. */
function archivedBefore(state: ChatsState, id: string): ReadonlyMap<string, string | undefined> {
  if (state.status !== 'ready') return new Map();
  const tree = treeOf(state.chats, id);
  return new Map(
    state.chats.filter((chat) => tree.has(chat.id)).map((chat) => [chat.id, chat.archivedAt]),
  );
}

/** A lista como está agora, com o `archivedAt` de antes devolvido só aos chats da tarefa recusada. */
function restored(state: ChatsState, before: ReadonlyMap<string, string | undefined>): ChatsState {
  if (state.status !== 'ready') return state;
  return {
    status: 'ready',
    chats: state.chats.map((chat) =>
      before.has(chat.id) ? stamped(chat, before.get(chat.id)) : chat,
    ),
  };
}

/** A resposta de uma leitura da lista. */
type Listed = Awaited<ReturnType<Bridge['chats']['list']>>;

/** A lista lida, com as mudanças sem resposta; sem o servidor, a que já se tinha (ou o esboço). */
function listed(bridge: Bridge, answer: Listed, current: ChatsState | undefined): ChatsState {
  if (answer.ok) return applied({ status: 'ready', chats: answer.value.chats }, pendingOf(bridge));
  if (answer.error.code === 'server-offline') return current ?? LOADING;
  return { status: 'failed', error: answer.error };
}

/**
 * A lista dos chats, relida a cada `chats:changed` (um título, uma branch, um arquivamento), com as
 * mudanças que ainda esperam resposta. Sem o servidor, fica o que já se tinha, ou o esboço: relida
 * quando a conexão volta.
 */
const RESOURCE: Resource<ChatsState> = {
  load: async (current) => {
    const bridge = window.verbo;
    const next = listed(bridge, await bridge.chats.list({}), current);
    shown.set(bridge, next);
    return next;
  },
  watch: [{ channel: chatsEvents.changed.channel }],
};

/**
 * Os chats da pasta de configuração (`~/.verbo-ade/chats`): listar, criar, arquivar e apagar. A
 * lista é dividida por quem a mostra e relida quando o servidor avisa que um chat mudou: o que muda
 * no meio de um turno (o agente delegado, a cópia de trabalho e a branch da tarefa, o título)
 * aparece na barra na hora. Arquivar e apagar mudam a lista já no pedido, para todos que a mostram;
 * a releitura depois da resposta só confere.
 */
export function useLibrary(): Library {
  const { values, reload: again, put } = useResources([KEY], () => RESOURCE);
  const state = values.get(KEY) ?? LOADING;
  const reload = useCallback(() => again(KEY), [again]);
  // O último apagar pedido: o seguinte vai ao servidor depois da resposta dele.
  const removing = useRef<Promise<unknown>>(Promise.resolve());
  const bridge = window.verbo;
  const pending = pendingOf(bridge);
  const now = (): ChatsState => shown.get(bridge) ?? state;
  const show = (next: ChatsState): void => {
    shown.set(bridge, next);
    put(KEY, next);
  };
  const begin = (change: Change): void => {
    pending.add(change);
    show(applied(now(), pending));
  };
  return {
    state,
    reload,
    create: async (opening) => {
      const created = await ('subject' in opening
        ? window.verbo.chats.call(opening)
        : window.verbo.chats.create(opening));
      if (!created.ok) return fail(created.error);
      await reload();
      return ok(created.value);
    },
    remove: (id) => {
      const change: Change = { kind: 'remove', id };
      begin(change);
      const ask = (): ReturnType<Bridge['chats']['remove']> => bridge.chats.remove({ id });
      const asked = removing.current.then(ask, ask);
      removing.current = asked;
      return asked.then(async (done) => {
        // Recusado, o chat volta na releitura; apagado, a releitura ainda o esconde até acabar.
        if (!done.ok) pending.delete(change);
        await reload();
        pending.delete(change);
      });
    },
    archive: async (id, archived) => {
      const change: Change = { kind: 'archive', id, archived };
      const before = archivedBefore(now(), id);
      begin(change);
      const done = await bridge.chats.archive({ id, archived });
      if (!done.ok) {
        // Recusado: os chats da tarefa voltam a ser como eram, já; o resto da lista fica.
        pending.delete(change);
        show(applied(restored(now(), before), pending));
      }
      // Feito, a releitura ainda o mantém até acabar (uma leitura antiga não o desfaz no meio).
      await reload();
      pending.delete(change);
      return done.ok ? undefined : done.error;
    },
  };
}
