import { useEffect, useRef } from 'react';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import { useResources, type Resource } from '../../../shared/hooks/use-resources.hook';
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

const LOADING: AgentsState = { status: 'loading' };

/**
 * A lista dos agentes de um lugar, no store dos recursos: lida uma vez para todos que a mostram (a
 * barra, a galeria, cada janela), e de novo quando alguém grava ou a revisão anuncia uma mudança.
 * Sem o servidor, fica o que já se tinha, ou o esboço: relida quando a conexão volta.
 */
function resourceOf(project: string | undefined): Resource<AgentsState> {
  return {
    load: async (current) => {
      const result = await window.verbo.agents.list(project === undefined ? {} : { project });
      if (result.ok)
        return { status: 'ready', agents: result.value.agents, revisions: result.value.revisions };
      if (result.error.code === 'server-offline') return current ?? LOADING;
      return { status: 'failed', error: result.error };
    },
    watch: [],
  };
}

/**
 * Os agentes da pasta de configuração (`~/.verbo-ade/agents`) ou, com um projeto (a raiz dele), os da
 * `.verbo/agents` dele: listar, criar e gravar (com os scripts dos evals). Trocar de projeto relê a
 * lista, e uma mudança anunciada pela revisão também. A lista é dividida no store dos recursos: quem
 * a mostra ao mesmo tempo faz uma leitura só.
 */
export function useLibrary(project?: string, revision?: Revision): Library {
  const key = `agents/list/${project ?? ''}`;
  const { values, reload: reloadKey } = useResources([key], () => resourceOf(project));
  const state = values.get(key) ?? LOADING;
  const reload = (): Promise<void> => reloadKey(key);
  // Uma mudança anunciada pela revisão depois de montar relê a lista (a de antes já está no store).
  const changes = revision?.count ?? 0;
  const seen = useRef(changes);
  useEffect(() => {
    if (seen.current === changes) return;
    seen.current = changes;
    void reloadKey(key);
  }, [reloadKey, key, changes]);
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
