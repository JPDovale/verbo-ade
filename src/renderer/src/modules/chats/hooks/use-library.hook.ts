import { useCallback, useEffect, useState } from 'react';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import type { Runtime } from '../../../../../shared/schemas/agent.schema';
import type { Chat } from '../../../../../shared/schemas/chat.schema';

type ChatsState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly chats: readonly Chat[] }
  | { readonly status: 'failed'; readonly error: AppError };

export interface Library {
  readonly state: ChatsState;
  /** Relê a lista (um chat ganhou título, terminou um turno). */
  readonly reload: () => Promise<void>;
  /** Cria um chat (como ele roda e em que conta) e relê a lista: o chat novo, ou o erro. */
  readonly create: (connection: string, runtime: Runtime) => Promise<Result<Chat, AppError>>;
  /** Apaga um chat (a pasta inteira) e relê a lista. */
  readonly remove: (id: string) => Promise<void>;
}

/** Os chats da pasta de configuração (`~/.imago/chats`): listar, criar e apagar. */
export function useLibrary(): Library {
  const [state, setState] = useState<ChatsState>({ status: 'loading' });
  const reload = useCallback(
    () =>
      window.imago.chats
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
  return {
    state,
    reload,
    create: async (connection, runtime) => {
      const created = await window.imago.chats.create({ connection, runtime });
      if (!created.ok) return fail(created.error);
      await reload();
      return ok(created.value);
    },
    remove: (id) => window.imago.chats.remove({ id }).then(reload),
  };
}
