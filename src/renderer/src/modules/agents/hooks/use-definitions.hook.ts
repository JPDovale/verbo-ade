import { useEffect, useState } from 'react';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { Finding } from '../../../../../shared/schemas/settings.schema';

export type AgentsState =
  | { readonly status: 'loading' }
  | {
      readonly status: 'ready';
      readonly agents: readonly Agent[];
      readonly invalid: readonly Finding[];
    }
  | { readonly status: 'failed'; readonly error: AppError };

/** Os agentes da pasta de configuração (~/.imago/agents), e os arquivos que não são um agente. */
export function useDefinitions(): AgentsState {
  const [state, setState] = useState<AgentsState>({ status: 'loading' });
  useEffect(() => {
    void window.imago.agents
      .list({})
      .then((result) =>
        setState(
          result.ok
            ? { status: 'ready', agents: result.value.agents, invalid: result.value.invalid }
            : { status: 'failed', error: result.error },
        ),
      );
  }, []);
  return state;
}
