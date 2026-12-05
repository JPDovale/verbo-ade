import { useCallback } from 'react';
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
  | {
      readonly status: 'ready';
      readonly chats: readonly Chat[];
      /** As conversas da pessoa que iteram numa worktree: a tarefa delas a pessoa conclui. */
      readonly iterating: readonly string[];
    }
  | { readonly status: 'failed'; readonly error: AppError };

export interface Library {
  readonly state: ChatsState;
  /** Relê a lista (um chat ganhou título, terminou um turno). */
  readonly reload: () => Promise<void>;
  /** Cria um chat (como ele roda e em que conta, ou com quem conversa) e relê a lista: o chat novo, ou o erro. */
  readonly create: (opening: Opening) => Promise<Result<Chat, AppError>>;
  /** Apaga um chat (a pasta inteira) e relê a lista. */
  readonly remove: (id: string) => Promise<void>;
  /** Arquiva ou desarquiva o chat e os que ele delegou, e relê a lista: o erro, se não deu. */
  readonly archive: (id: string, archived: boolean) => Promise<AppError | undefined>;
  /** Abandona ou retoma a tarefa do chat, e relê a lista: o erro, se não deu. */
  readonly abandon: (id: string, abandoned: boolean) => Promise<AppError | undefined>;
  /** Marca (ou desmarca) a tarefa de iteração do chat como concluída, e relê a lista: o erro, se não deu. */
  readonly conclude: (id: string, concluded: boolean) => Promise<AppError | undefined>;
}

/** A chave do recurso no store. */
const KEY = 'chats/list';

/** A lista dos chats, relida a cada `chats:changed` (um título, uma branch, um arquivamento). */
const RESOURCE: Resource<ChatsState> = {
  load: () =>
    window.verbo.chats
      .list({})
      .then((listed) =>
        listed.ok
          ? { status: 'ready', chats: listed.value.chats, iterating: listed.value.iterating }
          : { status: 'failed', error: listed.error },
      ),
  watch: [{ channel: chatsEvents.changed.channel }],
};

/**
 * Os chats da pasta de configuração (`~/.verbo-ade/chats`): listar, criar e apagar. A lista é
 * dividida por quem a mostra e relida quando o servidor avisa que um chat mudou: o que muda no
 * meio de um turno (o agente delegado, a cópia de trabalho e a branch da tarefa, o título) aparece
 * na barra na hora.
 */
export function useLibrary(): Library {
  const { values, reload: again } = useResources([KEY], () => RESOURCE);
  const state = values.get(KEY) ?? { status: 'loading' };
  const reload = useCallback(() => again(KEY), [again]);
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
    remove: (id) => window.verbo.chats.remove({ id }).then(reload),
    archive: async (id, archived) => {
      const done = await window.verbo.chats.archive({ id, archived });
      await reload();
      return done.ok ? undefined : done.error;
    },
    abandon: async (id, abandoned) => {
      const done = await window.verbo.chats.abandon({ id, abandoned });
      await reload();
      return done.ok ? undefined : done.error;
    },
    conclude: async (id, concluded) => {
      const done = await window.verbo.chats.conclude({ id, concluded });
      await reload();
      return done.ok ? undefined : done.error;
    },
  };
}
