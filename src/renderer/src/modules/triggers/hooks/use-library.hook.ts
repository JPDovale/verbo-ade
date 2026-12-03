import { useCallback, useEffect, useState } from 'react';
import type { AppError } from '../../../../../shared/kernel/error';
import type {
  BrokenTrigger,
  Trigger,
  TriggerFile,
} from '../../../../../shared/schemas/trigger.schema';

/** De quanto em quanto tempo os gatilhos são relidos (as execuções e os arquivos mudam sozinhos). */
const POLL_MS = 5000;

type TriggersState =
  | { readonly status: 'loading' }
  | {
      readonly status: 'ready';
      readonly triggers: readonly Trigger[];
      readonly invalid: readonly BrokenTrigger[];
    }
  | { readonly status: 'failed'; readonly error: AppError };

export interface Library {
  readonly state: TriggersState;
  /** Os gatilhos que se leram (nenhum enquanto chegam). */
  readonly triggers: readonly Trigger[];
  /** Grava um gatilho do projeto (sem `slug`, cria um, já ligado para a pessoa): o erro, se houve. */
  readonly save: (
    project: string,
    file: TriggerFile,
    slug?: string,
  ) => Promise<AppError | undefined>;
  readonly remove: (project: string, slug: string) => Promise<AppError | undefined>;
  /** Liga ou desliga o gatilho para a pessoa, nesta máquina. */
  readonly arm: (project: string, slug: string, on: boolean) => Promise<AppError | undefined>;
  /** Dispara o gatilho agora, fora do horário. */
  readonly fire: (project: string, slug: string) => Promise<AppError | undefined>;
}

/** O mesmo estado (os mesmos gatilhos, do mesmo jeito). */
function same(one: TriggersState, other: TriggersState): boolean {
  return JSON.stringify(one) === JSON.stringify(other);
}

/**
 * Os gatilhos de um projeto (sem ele, os de todos os abertos), relidos a cada `poll` milissegundos:
 * gravar, apagar, ligar, desligar e disparar agora (cada um relê a lista na hora).
 */
export function useLibrary(project?: string, poll = POLL_MS): Library {
  const [state, setState] = useState<TriggersState>({ status: 'loading' });
  const reload = useCallback(
    () =>
      window.verbo.triggers.list(project === undefined ? {} : { project }).then((listed) => {
        const next: TriggersState = listed.ok
          ? { status: 'ready', triggers: listed.value.triggers, invalid: listed.value.invalid }
          : { status: 'failed', error: listed.error };
        setState((current) => (same(current, next) ? current : next));
      }),
    [project],
  );
  useEffect(() => {
    void reload();
    const timer = setInterval(() => void reload(), poll);
    return () => clearInterval(timer);
  }, [reload, poll]);
  const act = async (
    run: () => Promise<{ ok: true } | { ok: false; error: AppError }>,
  ): Promise<AppError | undefined> => {
    const done = await run();
    await reload();
    return done.ok ? undefined : done.error;
  };
  return {
    state,
    triggers: state.status === 'ready' ? state.triggers : [],
    save: (path, file, slug) =>
      act(() =>
        window.verbo.triggers.save({
          project: path,
          ...file,
          ...(slug === undefined ? {} : { slug }),
        }),
      ),
    remove: (path, slug) => act(() => window.verbo.triggers.remove({ project: path, slug })),
    arm: (path, slug, on) => act(() => window.verbo.triggers.arm({ project: path, slug, on })),
    fire: (path, slug) => act(() => window.verbo.triggers.fire({ project: path, slug })),
  };
}
