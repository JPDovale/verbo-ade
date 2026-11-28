import { useCallback, useEffect, useState } from 'react';
import type { AppError } from '../../../../../shared/kernel/error';

type RecipeState =
  | { readonly status: 'loading' }
  | {
      readonly status: 'ready';
      /** O texto do `.verbo/sandbox.yaml` (`null` sem ele). */
      readonly text: string | null;
      /** A receita mapeada do repositório, para começar. */
      readonly suggested: string;
    }
  | { readonly status: 'failed'; readonly error: AppError };

export interface RecipeEditor {
  readonly state: RecipeState;
  /** Grava a receita (só se for válida): o erro, se não deu. */
  readonly save: (text: string) => Promise<AppError | undefined>;
}

/** Como a aplicação de um projeto sobe num sandbox: a receita escrita e a sugerida. */
export function useRecipe(project: string): RecipeEditor {
  const [state, setState] = useState<RecipeState>({ status: 'loading' });
  const reload = useCallback(
    () =>
      window.verbo.sandboxes
        .recipe({ project })
        .then((recipe) =>
          setState(
            recipe.ok
              ? { status: 'ready', ...recipe.value }
              : { status: 'failed', error: recipe.error },
          ),
        ),
    [project],
  );
  useEffect(() => {
    void reload();
  }, [reload]);
  return {
    state,
    save: async (text) => {
      const saved = await window.verbo.sandboxes.save({ project, text });
      if (saved.ok) await reload();
      return saved.ok ? undefined : saved.error;
    },
  };
}
