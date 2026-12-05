import {
  sandboxesEvents,
  type sandboxesContract,
} from '../../../../../shared/contracts/sandboxes.contract';
import type { OutputOf } from '../../../../../shared/kernel/contract';
import { useResources, type Resource } from '../../../shared/hooks/use-resources.hook';

/** Quantos sandboxes do projeto rodam, estão a caminho e ocupam uma vaga do limite. */
export type Tally = OutputOf<typeof sandboxesContract.tally>;

/** Nenhum: enquanto a contagem não veio, ou quando não deu para ler. */
const NONE: Tally = { running: 0, moving: 0, up: 0 };

/** A contagem do projeto, relida a cada `sandboxes:changed` (o estado muda enquanto sobem). */
function resourceOf(project: string): Resource<Tally> {
  return {
    load: () =>
      window.verbo.sandboxes.tally({ project }).then((answer) => (answer.ok ? answer.value : NONE)),
    watch: [{ channel: sandboxesEvents.changed.channel }],
  };
}

/**
 * As contagens dos sandboxes de um projeto (a raiz dele), como o servidor as faz: quantos rodam,
 * quantos estão a caminho e quantos ocupam uma vaga do limite. Relidas quando um sandbox muda.
 */
export function useTally(project: string): Tally {
  const key = `sandboxes/tally/${project}`;
  return useResources([key], () => resourceOf(project)).values.get(key) ?? NONE;
}
