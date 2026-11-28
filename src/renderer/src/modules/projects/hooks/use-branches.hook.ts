import { useCallback, useEffect, useState } from 'react';
import type { AppError } from '../../../../../shared/kernel/error';

type BranchesState =
  | { readonly status: 'loading' }
  | {
      readonly status: 'ready';
      /** As branches locais e as `origin/…`. */
      readonly branches: readonly string[];
      /** A branch em que a pasta do projeto está (`null` com o HEAD solto). */
      readonly current: string | null;
      /** A base escolhida para o projeto (`null` enquanto ninguém escolheu). */
      readonly base: string | null;
    }
  | { readonly status: 'failed'; readonly error: AppError };

export interface Branches {
  readonly state: BranchesState;
  /** A base de fato: a escolhida, senão a branch atual (`undefined` sem nenhuma). */
  readonly base: string | undefined;
  /** Escolhe a branch base do projeto (`null` tira a escolha): o erro, se não deu. */
  readonly choose: (branch: string | null) => Promise<AppError | undefined>;
}

/** A base de fato de um estado: a escolhida, senão a branch em que o projeto está. */
function baseOf(state: BranchesState): string | undefined {
  return state.status === 'ready' ? (state.base ?? state.current ?? undefined) : undefined;
}

/** As branches de um projeto e a base dele (gravada no `.verbo/verbo.yaml`, versionada). */
export function useBranches(project: string): Branches {
  const [state, setState] = useState<BranchesState>({ status: 'loading' });
  const reload = useCallback(
    () =>
      window.verbo.projects
        .branches({ path: project })
        .then((found) =>
          setState(
            found.ok
              ? { status: 'ready', ...found.value }
              : { status: 'failed', error: found.error },
          ),
        ),
    [project],
  );
  useEffect(() => {
    void reload();
  }, [reload]);
  return {
    state,
    base: baseOf(state),
    choose: async (branch) => {
      const chosen = await window.verbo.projects.base({ path: project, branch });
      if (chosen.ok) await reload();
      return chosen.ok ? undefined : chosen.error;
    },
  };
}
