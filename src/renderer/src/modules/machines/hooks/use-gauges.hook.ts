import { useSyncExternalStore } from 'react';
import type { Gauges, Reading } from './use-fleet.hook';

/**
 * O que os medidores do `useFleet` dizem de cada máquina agora (pelo id): o uso (`null`, sem
 * leitura) e, quando vieram, os limites e as contas. Quem chama redesenha a cada leitura que muda,
 * sem o resto do app ir junto.
 */
export function useGauges(gauges: Gauges): ReadonlyMap<string, Reading> {
  return useSyncExternalStore(gauges.subscribe, gauges.read);
}
