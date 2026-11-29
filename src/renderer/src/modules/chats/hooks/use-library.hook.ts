import { useCallback, useEffect, useState } from 'react';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import type { Runtime } from '../../../../../shared/schemas/agent.schema';
import type { Chat, Subject, WorktreeChoice } from '../../../../../shared/schemas/chat.schema';
import type { Activity } from './use-activity.hook';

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
  /** Apaga um chat (a pasta inteira) e relê a lista. */
  readonly remove: (id: string) => Promise<void>;
}

/**
 * Os chats da pasta de configuração (`~/.verbo-ade/chats`): listar, criar e apagar. Com a atividade
 * dos chats, a lista é relida quando ela muda: um agente que recebeu uma tarefa delegada aparece na
 * barra assim que começa, e o título dele, quando o turno termina.
 */
export function useLibrary(activity?: Activity): Library {
  const [state, setState] = useState<ChatsState>({ status: 'loading' });
  const reload = useCallback(
    () =>
      window.verbo.chats
        .list({})
        .then((listed) =>
          setState(
            listed.ok
              ? { status: 'ready', chats: listed.value.chats }
              : { status: 'failed', error: listed.error },
          ),
        ),
    [],
  );
  useEffect(() => {
    void reload();
  }, [reload]);
  useEffect(() => {
    if (activity !== undefined) void reload();
  }, [reload, activity]);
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
  };
}
