import { useCallback, useEffect, useState } from 'react';
import type { serversContract } from '../../../../../shared/contracts/servers.contract';
import type { OutputOf } from '../../../../../shared/kernel/contract';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Result } from '../../../../../shared/kernel/result';

/** Os servidores conhecidos e o ativo, como o processo principal os lista. */
type ServerList = OutputOf<typeof serversContract.list>;

/** Um servidor conhecido, com o estado da conexão quando é o ativo. */
export type KnownServer = ServerList['servers'][number];

type ServersState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly list: ServerList }
  | { readonly status: 'failed'; readonly error: AppError };

/** Os campos de um servidor remoto como a pessoa os digitou. */
export interface RemoteForm {
  readonly name: string;
  readonly address: string;
  readonly code: string;
}

export interface Servers {
  readonly state: ServersState;
  /** Pareia esta máquina com um servidor remoto: o erro, se não deu. */
  readonly add: (form: RemoteForm) => Promise<AppError | undefined>;
  readonly remove: (id: string) => Promise<AppError | undefined>;
  /** Troca o servidor ativo e, dando certo, recarrega a interface (tudo passa a vir dele). */
  readonly select: (id: string) => Promise<AppError | undefined>;
}

export interface ServersOptions {
  /** Recarrega a interface inteira depois de trocar de servidor. */
  readonly reload?: () => void;
  /** De quanto em quanto tempo (ms) a lista é lida de novo enquanto o ativo está conectando. */
  readonly every?: number;
}

/** O estado da conexão com o servidor ativo da lista. */
function linkOf(state: ServersState): KnownServer['state'] {
  if (state.status !== 'ready') return null;
  return state.list.servers.find((server) => server.id === state.list.active)?.state ?? null;
}

/**
 * Os servidores que esta interface conhece (o desta máquina e os remotos): listar, parear um
 * remoto, remover e trocar o ativo. Enquanto o ativo está conectando, a lista é relida sozinha.
 */
export function useServers({
  reload = () => window.location.reload(),
  every = 2000,
}: ServersOptions = {}): Servers {
  const [state, setState] = useState<ServersState>({ status: 'loading' });
  const list = useCallback(
    () =>
      window.verbo.servers
        .list({})
        .then((result) =>
          setState(
            result.ok
              ? { status: 'ready', list: result.value }
              : { status: 'failed', error: result.error },
          ),
        ),
    [],
  );
  useEffect(() => {
    void list();
  }, [list]);
  const connecting = linkOf(state) === 'connecting';
  useEffect(() => {
    if (!connecting) return;
    const timer = setInterval(() => void list(), every);
    return () => clearInterval(timer);
  }, [connecting, every, list]);
  const settle = (result: Result<ServerList, AppError>): AppError | undefined => {
    if (!result.ok) return result.error;
    setState({ status: 'ready', list: result.value });
    return;
  };
  return {
    state,
    add: (form) => window.verbo.servers.add(form).then(settle),
    remove: (id) => window.verbo.servers.remove({ id }).then(settle),
    select: (id) =>
      window.verbo.servers.select({ id }).then((result) => {
        const error = settle(result);
        if (!error) reload();
        return error;
      }),
  };
}
