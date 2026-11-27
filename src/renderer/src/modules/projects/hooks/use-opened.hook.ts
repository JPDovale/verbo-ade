import { useCallback, useEffect, useState } from 'react';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Project } from '../../../../../shared/schemas/project.schema';

type ProjectsState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly projects: readonly Project[] }
  | { readonly status: 'failed'; readonly error: AppError };

export interface Opened {
  readonly state: ProjectsState;
  /** Abre o repositório git que contém a pasta e relê a lista: o projeto, ou o erro. */
  readonly add: (path: string) => Promise<{ project?: Project; error?: AppError }>;
  /** Fecha o projeto nesta máquina (os arquivos dele ficam) e relê a lista. */
  readonly remove: (path: string) => Promise<void>;
}

/** Os projetos abertos nesta máquina: listar, abrir e fechar. */
export function useOpened(): Opened {
  const [state, setState] = useState<ProjectsState>({ status: 'loading' });
  const reload = useCallback(
    () =>
      window.verbo.projects
        .list({})
        .then((listed) =>
          setState(
            listed.ok
              ? { status: 'ready', projects: listed.value.projects }
              : { status: 'failed', error: listed.error },
          ),
        ),
    [],
  );
  useEffect(() => {
    void reload();
  }, [reload]);
  return {
    state,
    add: async (path) => {
      const added = await window.verbo.projects.add({ path });
      if (!added.ok) return { error: added.error };
      await reload();
      return { project: added.value };
    },
    remove: (path) => window.verbo.projects.remove({ path }).then(reload),
  };
}
