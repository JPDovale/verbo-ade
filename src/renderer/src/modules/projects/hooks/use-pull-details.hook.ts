import { useEffect, useState } from 'react';
import type { PullDetails } from '../../../../../shared/schemas/metrics.schema';

export type PullDetailsState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly details: PullDetails }
  | { readonly status: 'failed'; readonly message: string };

/**
 * O PR como a hospedagem do código o vê agora (título, tamanho da mudança, checks, revisão). Cada `ask` novo (a
 * pessoa quis ver o cartão) lê de novo; em 0, nada é lido. Até a resposta deste pedido chegar, é
 * `loading`: o cartão espera por ela em vez de mostrar a anterior e trocar. O servidor guarda a
 * resposta por um minuto, então pedir de novo logo depois volta na hora.
 */
export function usePullDetails(url: string, ask: number): PullDetailsState {
  const [loaded, setLoaded] = useState<{
    readonly url: string;
    readonly ask: number;
    readonly state: PullDetailsState;
  }>();
  useEffect(() => {
    if (ask === 0) return;
    let current = true;
    void window.verbo.metrics
      .pull({ url })
      .catch(() => null)
      .then((result) => {
        if (!current) return;
        setLoaded({
          url,
          ask,
          state: result?.ok
            ? { status: 'ready', details: result.value }
            : { status: 'failed', message: result?.error.message ?? '' },
        });
      });
    return () => {
      current = false;
    };
  }, [url, ask]);
  return loaded?.url === url && loaded.ask === ask ? loaded.state : { status: 'loading' };
}
