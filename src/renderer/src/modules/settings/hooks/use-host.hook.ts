import { useEffect, useState } from 'react';
import type { AppError } from '../../../../../shared/kernel/error';
import type { HostStatus, Network } from '../../../../../shared/schemas/host.schema';

type HostState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly host: HostStatus }
  | { readonly status: 'failed'; readonly error: AppError };

export interface Host {
  readonly state: HostState;
  /** Aplica o acesso pela rede na hora: o erro, se não deu. */
  readonly network: (network: Network) => Promise<AppError | undefined>;
}

/** O servidor em uso: quem é, se tem turno rodando e o acesso pela rede dele. */
export function useHost(): Host {
  const [state, setState] = useState<HostState>({ status: 'loading' });
  useEffect(() => {
    void window.verbo.host
      .status({})
      .then((result) =>
        setState(
          result.ok
            ? { status: 'ready', host: result.value }
            : { status: 'failed', error: result.error },
        ),
      );
  }, []);
  return {
    state,
    network: (network) =>
      window.verbo.host.network(network).then((result) => {
        if (!result.ok) return result.error;
        setState({ status: 'ready', host: result.value });
        return;
      }),
  };
}
