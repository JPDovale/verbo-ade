import { useCallback, useEffect, useState } from 'react';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Project } from '../../../../../shared/schemas/project.schema';
import { useMoved } from './use-moved.hook';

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
   * Pede a pasta no diálogo do sistema (com o título dado) e abre o repositório git que a contém,
   * relendo a lista: o projeto, o erro, ou nada quando a pessoa cancela.
   */
  readonly open: (title: string) => Promise<{ project?: Project; error?: AppError }>;
  /** Fecha o projeto nesta máquina (os arquivos dele ficam) e relê a lista. */
  readonly remove: (path: string) => Promise<void>;
}

/**
 * Os projetos abertos nesta máquina: listar, abrir (pelo diálogo de pasta do sistema) e fechar. Quando
 * o principal de um contexto troca, a lista é relida.
 */
export function useOpened(): Opened {
  const [state, setState] = useState<ProjectsState>({ status: 'loading' });
  const reload = useCallback(
    () =>
      window.verbo.projects.list({}).then((listed) =>
        setState(
          listed.ok
            ? {
                status: 'ready',
                projects: listed.value.projects,
                invalid: listed.value.invalid.map((finding) => finding.path),
              }
            : { status: 'failed', error: listed.error },
        ),
      ),
    [],
  );
  useEffect(() => {
    void reload();
  }, [reload]);
  useMoved(reload);
  return {
    state,
    open: async (title) => {
      const chosen = await window.verbo.window.folder({ title });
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
