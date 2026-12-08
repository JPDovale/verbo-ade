import { useState } from 'react';
import { tokensEvents } from '../../../../../shared/contracts/tokens.contract';
import type { AppError } from '../../../../../shared/kernel/error';
import type { TokensSummary } from '../../../../../shared/schemas/tokens.schema';
import { useResources, type Resource } from '../../../shared/hooks/use-resources.hook';

type TokensState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly summary: TokensSummary }
  | { readonly status: 'failed'; readonly error: AppError };

const UNAVAILABLE: AppError = { code: 'tokens-unavailable', message: 'Token usage unavailable.' };
const LOADING: TokensState = { status: 'loading' };

/** O fuso desta máquina: os dias do uso são os dela. */
function zone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

function resourceOf(days: number): Resource<TokensState> {
  return {
    load: async () => {
      const result = await window.verbo.tokens
        .summary({ days, timeZone: zone() })
        .catch(() => null);
      return result?.ok
        ? { status: 'ready', summary: result.value }
        : { status: 'failed', error: result?.error ?? UNAVAILABLE };
    },
    watch: [{ channel: tokensEvents.changed.channel }],
  };
}

/**
 * O uso de tokens desta máquina nos últimos `days` dias (no fuso dela), relido quando o servidor
 * avisa que um turno gravou o consumo dele (`tokens:changed`). Trocando o período, o de antes fica
 * até o novo chegar (os gráficos não somem).
 */
export function useTokens(days: number): TokensState {
  const key = `tokens/summary/${String(days)}`;
  const state = useResources([key], () => resourceOf(days)).values.get(key);
  const [kept, keep] = useState<TokensState>();
  if (state !== undefined && kept !== state) keep(state);
  return state ?? kept ?? LOADING;
}
