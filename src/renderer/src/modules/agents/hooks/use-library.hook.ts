import { useCallback, useEffect, useState } from 'react';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { Revision } from '../../projects/hooks/use-revision.hook';

type AgentsState =
  | { readonly status: 'loading' }
  | {
      readonly status: 'ready';
      readonly agents: readonly Agent[];
      /** A revisão do arquivo de cada agente na lista: o salvar a devolve. */
      readonly revisions: Readonly<Record<string, string>>;
    }
  | { readonly status: 'failed'; readonly error: AppError };

export interface Library {
  readonly state: AgentsState;
  /** Grava um agente novo e relê a lista: o erro, se não deu. */
  readonly create: (agent: Agent) => Promise<AppError | undefined>;
  /** Grava um agente que já existe, com os scripts dos evals dele, e relê a lista: o erro, se não deu. */
  readonly save: (agent: Agent, scripts: Record<string, string>) => Promise<AppError | undefined>;
}

/**
 * Os agentes da pasta de configuração (`~/.verbo-ade/agents`) ou, com um projeto (a raiz dele), os da
 * `.verbo/agents` dele: listar, criar e gravar (com os scripts dos evals). Trocar de projeto relê a
 * lista, e uma mudança anunciada pela revisão também.
 */
export function useLibrary(project?: string, revision?: Revision): Library {
  const [state, setState] = useState<AgentsState>({ status: 'loading' });
  const reload = useCallback(
    () =>
      window.verbo.agents
        .list(project === undefined ? {} : { project })
        .then((result) =>
          setState(
            result.ok
              ? { status: 'ready', agents: result.value.agents, revisions: result.value.revisions }
              : { status: 'failed', error: result.error },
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
  const write = async (
    agent: Agent,
    scripts?: Record<string, string>,
  ): Promise<AppError | undefined> => {
    // A revisão da lista: se outro mudou o arquivo depois dela, o salvar recusa em vez de apagar.
    const known = state.status === 'ready' ? state.revisions[agent.slug] : undefined;
    const extra = {
      ...(project === undefined ? {} : { project }),
      ...(scripts && { scripts }),
      ...(known === undefined ? {} : { revision: known }),
    };
    const saved = await window.verbo.agents.save({ ...agent, ...extra });
    if (saved.ok) {
      await reload();
      revision?.changed();
    }
    return saved.ok ? undefined : saved.error;
  };
  return {
    state,
    create: (agent) => write(agent),
    save: (agent, scripts) => write(agent, scripts),
  };
}
