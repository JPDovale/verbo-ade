import type { Runtime } from '../../../../../shared/schemas/agent.schema';
import {
  harnessEffortOf,
  type HarnessDescriptor,
} from '../../../../../shared/schemas/harness.schema';
import { useText } from '../../language/hooks/use-text.hook';
import { useHarnesses } from '../../settings/hooks/use-harnesses.hook';

export interface RuntimeLabel {
  /** Os harnesses do servidor, como cada adapter se declara. */
  readonly harnesses: readonly HarnessDescriptor[];
  /** O nome de um harness pelo id (o próprio id, enquanto os harnesses não chegam). */
  readonly nameOf: (provider: string) => string;
  /** O nome de um modelo pelo id, entre os de todos os harnesses (o próprio id, sem ele). */
  readonly modelOf: (model: string) => string;
  /** Um runtime numa linha: o modelo e, quando o harness dele é conhecido, o esforço. */
  readonly summaryOf: (runtime: Runtime) => string;
}

/**
 * Como mostrar um runtime e o harness dele pelo que cada adapter declara: o nome do harness, o do
 * modelo e o esforço (na chave que o harness diz), sem a interface saber de nenhum harness.
 */
export function useRuntimeLabel(): RuntimeLabel {
  const harnesses = useHarnesses();
  const text = useText();
  const find = (provider: string): HarnessDescriptor | undefined =>
    harnesses.find((harness) => harness.id === provider);
  return {
    harnesses,
    nameOf: (provider) => find(provider)?.label ?? provider,
    modelOf: (model) =>
      harnesses.flatMap((harness) => harness.models).find(({ id }) => id === model)?.name ?? model,
    summaryOf: (runtime) => {
      const harness = find(runtime.provider);
      if (!harness) return runtime.model;
      const effort = harnessEffortOf(harness, runtime);
      return `${runtime.model} · ${text.efforts[effort] ?? effort}`;
    },
  };
}
