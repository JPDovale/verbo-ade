import { useCallback, useEffect, useState } from 'react';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Result } from '../../../../../shared/kernel/result';
import type { ContextFolder } from '../../../../../shared/schemas/project.schema';

/** O aviso de que as pastas de um contexto mudaram: quem as lê em outro lugar relê. */
const CHANGED = 'verbo-ade:context-folders';

type FoldersState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly folders: readonly ContextFolder[] }
  | { readonly status: 'failed'; readonly error: AppError };

export interface Folders {
  readonly state: FoldersState;
  /** Onde estão, nesta máquina, as pastas do contexto que se sabe onde estão. */
  readonly here: readonly string[];
  /**
   * Pede uma pasta no diálogo do sistema (com o título dado) e junta o repositório dela ao contexto
   * ou, se ele já está no contexto, diz que o clone dele aqui é este: o erro, se não deu.
   */
  readonly attach: (title: string) => Promise<AppError | undefined>;
  /** Tira do contexto o repositório desse `origin`: o erro, se não deu. */
  readonly detach: (remote: string) => Promise<AppError | undefined>;
}

const NONE: FoldersState = { status: 'ready', folders: [] };

/** Avisa quem lê as pastas que elas mudaram, quando deu: o erro, se não deu. */
function settled<T>(result: Result<T, AppError>): AppError | undefined {
  if (!result.ok) return result.error;
  window.dispatchEvent(new Event(CHANGED));
  return;
}

/**
 * As outras pastas do contexto de um projeto (as do `verbo.yaml` dele) e onde cada uma está nesta
 * máquina; sem projeto (a pasta pessoal), nenhuma. Juntar ou tirar uma avisa os outros lugares que
 * as leem (a barra lateral, as configurações do projeto).
 */
export function useFolders(project?: string): Folders {
  const [loaded, setLoaded] = useState<FoldersState>({ status: 'loading' });
  const state = project === undefined ? NONE : loaded;
  const reload = useCallback(
    () =>
      project === undefined
        ? Promise.resolve()
        : window.verbo.projects
            .folders({ path: project })
            .then((found) =>
              setLoaded(
                found.ok
                  ? { status: 'ready', folders: found.value.folders }
                  : { status: 'failed', error: found.error },
              ),
            ),
    [project],
  );
  useEffect(() => {
    void reload();
    const listen = (): void => void reload();
    window.addEventListener(CHANGED, listen);
    return () => window.removeEventListener(CHANGED, listen);
  }, [reload]);
  return {
    state,
    here:
      state.status === 'ready'
        ? state.folders.flatMap((folder) => (folder.path === null ? [] : [folder.path]))
        : [],
    attach: async (title) => {
      if (project === undefined) return;
      const chosen = await window.verbo.window.folder({ title });
      if (!chosen.ok) return chosen.error;
      if (chosen.value.path === null) return;
      return settled(
        await window.verbo.projects.attach({ path: project, folder: chosen.value.path }),
      );
    },
    detach: async (remote) => {
      if (project === undefined) return;
      return settled(await window.verbo.projects.detach({ path: project, remote }));
    },
  };
}
