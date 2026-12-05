import { useCallback, useMemo } from 'react';
import { chatsEvents, type chatsContract } from '../../../../../shared/contracts/chats.contract';
import type { OutputOf } from '../../../../../shared/kernel/contract';
import type { AppError } from '../../../../../shared/kernel/error';
import { useResources, type Resource } from '../../../shared/hooks/use-resources.hook';

/** O histórico de um chat como o servidor o devolve (inteiro: `from` 0). */
export type History = OutputOf<typeof chatsContract.history>;

/** O que a leitura do histórico de um chat deu. */
export type Loaded =
  | { readonly status: 'ready'; readonly history: History }
  | { readonly status: 'failed'; readonly error: AppError };

/** A chave do histórico de um chat no store. */
function keyOf(id: string): string {
  return `chats/history/${id}`;
}

/**
 * Junta o que chegou ao que já se tinha: com o cursor no fim do que se tinha, os eventos novos vão no
 * fim; senão (o histórico não continua o que se tinha), o que chegou vale inteiro.
 */
function merged(current: Loaded | undefined, history: History): History {
  if (current?.status !== 'ready' || history.from === 0) return history;
  const known = current.history.events;
  if (history.from !== known.length) return history;
  return { ...history, from: 0, events: [...known, ...history.events] };
}

/** Sem evento novo e com o resto igual, é o mesmo histórico (ninguém redesenha). */
function same(one: Loaded, other: Loaded): boolean {
  if (one.status !== 'ready' || other.status !== 'ready')
    return JSON.stringify(one) === JSON.stringify(other);
  const { events: before, ...rest } = one.history;
  const { events: after, ...next } = other.history;
  return (
    before.length === after.length &&
    JSON.stringify(before.at(-1)) === JSON.stringify(after.at(-1)) &&
    JSON.stringify(rest) === JSON.stringify(next)
  );
}

function resourceOf(id: string): Resource<Loaded> {
  return {
    load: async (current) => {
      const after = current?.status === 'ready' ? current.history.events.length : undefined;
      const result = await window.verbo.chats.history(after === undefined ? { id } : { id, after });
      return result.ok
        ? { status: 'ready', history: merged(current, result.value) }
        : { status: 'failed', error: result.error };
    },
    watch: [
      { channel: chatsEvents.recorded.channel, when: (data) => data.id === id },
      { channel: chatsEvents.changed.channel, when: (data) => data.id === id },
    ],
    same,
  };
}

/**
 * Os históricos dos chats `ids`, divididos por todos que os mostram (a conversa aberta, a thread dos
 * delegados): lidos inteiros na primeira vez e, a cada evento gravado (`chats:recorded`) ou mudança do
 * turno (`chats:changed`) de um deles, só o que veio depois do que já se tem. `reload` relê um chat na
 * hora (depois de uma ação dele).
 */
export function useHistories(ids: readonly string[]): {
  readonly loaded: ReadonlyMap<string, Loaded>;
  readonly reload: (id: string) => Promise<void>;
} {
  const { values, reload: again } = useResources(ids.map(keyOf), (key) =>
    resourceOf(key.slice(keyOf('').length)),
  );
  const joined = ids.join('\n');
  const loaded = useMemo(
    () =>
      new Map(
        (joined === '' ? [] : joined.split('\n')).flatMap((id) => {
          const value = values.get(keyOf(id));
          return value ? [[id, value] as const] : [];
        }),
      ),
    [values, joined],
  );
  const reload = useCallback((id: string) => again(keyOf(id)), [again]);
  return { loaded, reload };
}
