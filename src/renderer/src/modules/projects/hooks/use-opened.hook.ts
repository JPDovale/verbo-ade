import { useCallback } from 'react';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Project } from '../../../../../shared/schemas/project.schema';
import { useResources, type Resource } from '../../../shared/hooks/use-resources.hook';
import { useMoved } from './use-moved.hook';
import { usePicker } from './use-picker.hook';

type ProjectsState =
  | { readonly status: 'loading' }
  | {
      readonly status: 'ready';
      readonly projects: readonly Project[];
      /** Os caminhos dos projetos abertos que não se descreveram agora (sumiram, ou não se leram). */
      readonly invalid: readonly string[];
    }
  | { readonly status: 'failed'; readonly error: AppError };

export interface Opened {
  readonly state: ProjectsState;
  /**
   * Pede a pasta (com o título dado; no diálogo do sistema ou, numa máquina remota, no seletor do
   * app) e abre o repositório git que a contém, relendo a lista: o projeto, o erro, ou nada quando a
   * pessoa cancela.
   */
  readonly open: (title: string) => Promise<{ project?: Project; error?: AppError }>;
  /** Fecha o projeto nesta máquina (os arquivos dele ficam) e relê a lista. */
  readonly remove: (path: string) => Promise<void>;
}

/** A chave do recurso no store. */
const KEY = 'projects/opened';

const LOADING: ProjectsState = { status: 'loading' };

/**
 * A lista dos projetos abertos. Sem o servidor (ainda subindo, ou voltando de um reinício), fica o
 * que já se tinha, ou o esboço: a lista é relida quando a conexão volta.
 */
const RESOURCE: Resource<ProjectsState> = {
  load: async (current) => {
    const listed = await window.verbo.projects.list({});
    if (listed.ok)
      return {
        status: 'ready',
        projects: listed.value.projects,
        invalid: listed.value.invalid.map((finding) => finding.path),
      };
    if (listed.error.code === 'server-offline') return current ?? LOADING;
    return { status: 'failed', error: listed.error };
  },
  watch: [],
};

/**
 * Os projetos abertos nesta máquina: listar, abrir (pela pasta que a pessoa escolhe: no diálogo do
 * sistema ou, com uma máquina remota em foco, no seletor do app) e fechar. Quando o principal de um
 * contexto troca, ou a conexão com o servidor volta, a lista é relida.
 */
export function useOpened(): Opened {
  const { values, reload: again } = useResources([KEY], () => RESOURCE);
  const state = values.get(KEY) ?? LOADING;
  const reload = useCallback(() => again(KEY), [again]);
  const picker = usePicker();
  useMoved(reload);
  return {
    state,
    open: async (title) => {
      const chosen = await picker.pick(title);
      if (!chosen.ok) return { error: chosen.error };
      if (chosen.value.path === null) return {};
      const added = await window.verbo.projects.add({ path: chosen.value.path });
      if (!added.ok) return { error: added.error };
      await reload();
      return { project: added.value };
    },
    remove: (path) => window.verbo.projects.remove({ path }).then(reload),
  };
}
