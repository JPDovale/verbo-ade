import { useCallback } from 'react';
import { machineEvents } from '../../../../../shared/contracts/machine.contract';
import type { MachineLimits } from '../../../../../shared/schemas/machine.schema';
import { useResources, type Resource } from '../../../shared/hooks/use-resources.hook';

type LimitsState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly limits: MachineLimits }
  | { readonly status: 'failed'; readonly message: string };

export interface Limits {
  readonly state: LimitsState;
  /** Grava os limites: o erro, se não deu (`null`, se deu). */
  readonly save: (limits: MachineLimits) => Promise<string | null>;
}

/** A chave dos limites da máquina no store dos recursos. */
const KEY = 'machine/limits';

/** Os limites lidos (ou por que não deu), relidos a cada `machine:changed`. */
const resource: Resource<LimitsState> = {
  load: () =>
    window.verbo.machine
      .limits({})
      .then((read): LimitsState =>
        read.ok
          ? { status: 'ready', limits: read.value }
          : { status: 'failed', message: read.error.message },
      ),
  watch: [{ channel: machineEvents.changed.channel }],
};

/**
 * Os limites desta máquina (quantas execuções de testes, sandboxes no ar e comandos da fila ao mesmo
 * tempo, somando todos os projetos), relidos quando o servidor avisa que mudaram, e gravá-los.
 */
export function useLimits(): Limits {
  const { values, put } = useResources([KEY], () => resource);
  const save = useCallback(
    async (limits: MachineLimits): Promise<string | null> => {
      const saved = await window.verbo.machine.limit(limits);
      if (!saved.ok) return saved.error.message;
      put(KEY, { status: 'ready', limits: saved.value });
      return null;
    },
    [put],
  );
  return { state: values.get(KEY) ?? { status: 'loading' }, save };
}
