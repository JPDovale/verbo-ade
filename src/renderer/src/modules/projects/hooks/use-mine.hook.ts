import { useCallback, useEffect, useState } from 'react';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Runtime } from '../../../../../shared/schemas/agent.schema';

type MineState =
  | { readonly status: 'loading' }
  | {
      readonly status: 'ready';
      /** Quem é a pessoa no projeto (`null` sem `user.name` no git). */
      readonly person: string | null;
      /** Como cada agente roda para ela (só os que ela trocou). */
      readonly runtimes: Readonly<Record<string, Runtime>>;
    }
  | { readonly status: 'failed'; readonly error: AppError };

export interface Mine {
  readonly state: MineState;
  /** Como o agente passa a rodar para a pessoa, ou de volta ao padrão (`null`): o erro, se não deu. */
  readonly choose: (agent: string, runtime: Runtime | null) => Promise<AppError | undefined>;
}

/** Fora de um projeto: ninguém, e nenhum runtime trocado. */
const NOWHERE: MineState = { status: 'ready', person: null, runtimes: {} };

/**
 * Como os agentes de um projeto rodam para a pessoa: o arquivo dela em `.verbo/people/`, versionado
 * com o projeto. Fora de um projeto, nada a ler.
 */
export function useMine(project?: string): Mine {
  const [state, setState] = useState<MineState>({ status: 'loading' });
  const reload = useCallback(
    () =>
      project === undefined
        ? Promise.resolve()
        : window.verbo.projects
            .mine({ path: project })
            .then((mine) =>
              setState(
                mine.ok
                  ? { status: 'ready', ...mine.value }
                  : { status: 'failed', error: mine.error },
              ),
            ),
    [project],
  );
  useEffect(() => {
    void reload();
  }, [reload]);
  return {
    state: project === undefined ? NOWHERE : state,
    choose: async (agent, runtime) => {
      if (project === undefined) return;
      const chosen = await window.verbo.projects.choose({ path: project, agent, runtime });
      if (chosen.ok) await reload();
      return chosen.ok ? undefined : chosen.error;
    },
  };
}
