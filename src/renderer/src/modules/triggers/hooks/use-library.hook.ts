import { useCallback } from 'react';
import { triggersEvents } from '../../../../../shared/contracts/triggers.contract';
import type { AppError } from '../../../../../shared/kernel/error';
import type {
  ArmScope,
  BrokenTrigger,
  Trigger,
  TriggerFile,
} from '../../../../../shared/schemas/trigger.schema';
import { useResources, type Resource } from '../../../shared/hooks/use-resources.hook';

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
  /**
   * Liga o gatilho (para a pessoa e nesta máquina) ou o desliga só nesta máquina (`machine`) ou para
   * a pessoa, em todas (`person`). Sem `scope` (contra um servidor de versão anterior, que não o
   * conhece), a chamada vai sem ele: ligar liga e desligar desliga para a pessoa.
   */
  readonly arm: (
    project: string,
    slug: string,
    on: boolean,
    scope?: ArmScope,
  ) => Promise<AppError | undefined>;
  /** Dispara o gatilho agora, fora do horário. */
  readonly fire: (project: string, slug: string) => Promise<AppError | undefined>;
}

/** Os gatilhos de um projeto (ou de todos), relidos a cada `triggers:changed` que vale para eles. */
function resourceOf(project: string | undefined): Resource<TriggersState> {
  return {
    load: () =>
      window.verbo.triggers
        .list(project === undefined ? {} : { project })
        .then((listed) =>
          listed.ok
            ? { status: 'ready', triggers: listed.value.triggers, invalid: listed.value.invalid }
            : { status: 'failed', error: listed.error },
        ),
    watch: [
      {
        channel: triggersEvents.changed.channel,
        when: (data) => project === undefined || data.project === project,
      },
    ],
  };
}

/**
 * Os gatilhos de um projeto (sem ele, os de todos os abertos), relidos quando o servidor avisa que um
 * mudou (gravado, apagado, ligado, disparado): gravar, apagar, ligar, desligar e disparar agora (cada
 * um relê a lista na hora).
 */
export function useLibrary(project?: string): Library {
  const key = `triggers/list/${project ?? ''}`;
  const { values, reload: again } = useResources([key], () => resourceOf(project));
  const state = values.get(key) ?? { status: 'loading' };
  const reload = useCallback(() => again(key), [again, key]);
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
    arm: (path, slug, on, scope) =>
      act(() =>
        window.verbo.triggers.arm({
          project: path,
          slug,
          on,
          ...(scope === undefined ? {} : { scope }),
        }),
      ),
    fire: (path, slug) => act(() => window.verbo.triggers.fire({ project: path, slug })),
  };
}
