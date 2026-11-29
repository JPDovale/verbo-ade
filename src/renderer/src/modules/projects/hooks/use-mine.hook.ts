import { useCallback, useEffect, useState } from 'react';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Runtime } from '../../../../../shared/schemas/agent.schema';
import type { Revision } from './use-revision.hook';

type MineState =
  | { readonly status: 'loading' }
  | {
      readonly status: 'ready';
      /** Quem é a pessoa no projeto (`null` sem `user.name` no git). */
      readonly person: string | null;
      /** Como cada agente roda para ela (só os que ela trocou). */
      readonly runtimes: Readonly<Record<string, Runtime>>;
      /** Qual conta cada agente usa (só os em que ela escolheu uma). */
      readonly accounts: Readonly<Record<string, string>>;
    }
  | { readonly status: 'failed'; readonly error: AppError };

export interface Mine {
  readonly state: MineState;
  /** Como o agente passa a rodar para a pessoa, ou de volta ao padrão (`null`): o erro, se não deu. */
  readonly choose: (agent: string, runtime: Runtime | null) => Promise<AppError | undefined>;
  /** A conta que o agente passa a usar, ou nenhuma escolhida (`null`): o erro, se não deu. */
  readonly pick: (agent: string, connection: string | null) => Promise<AppError | undefined>;
}

/** Fora de um projeto: ninguém, nenhum runtime trocado e nenhuma conta escolhida. */
const NOWHERE: MineState = { status: 'ready', person: null, runtimes: {}, accounts: {} };

/**
 * Como os agentes de um projeto rodam para a pessoa e com que conta: o arquivo dela em
 * `.verbo/people/`, versionado com o projeto. Fora de um projeto, nada a ler.
 */
export function useMine(project?: string, revision?: Revision): Mine {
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
  const changes = revision?.count ?? 0;
  useEffect(() => {
    if (changes > 0) void reload();
  }, [reload, changes]);
  const written = async (): Promise<void> => {
    await reload();
    revision?.changed();
  };
  return {
    state: project === undefined ? NOWHERE : state,
    choose: async (agent, runtime) => {
      if (project === undefined) return;
      const chosen = await window.verbo.projects.choose({ path: project, agent, runtime });
      if (chosen.ok) await written();
      return chosen.ok ? undefined : chosen.error;
    },
    pick: async (agent, connection) => {
      if (project === undefined) return;
      const picked = await window.verbo.projects.pick({ path: project, agent, connection });
      if (picked.ok) await written();
      return picked.ok ? undefined : picked.error;
    },
  };
}
