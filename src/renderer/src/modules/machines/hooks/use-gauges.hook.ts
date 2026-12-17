import { useSyncExternalStore } from 'react';
import type { MachineUsage } from '../../../../../shared/schemas/machine.schema';
import type { Gauges } from './use-fleet.hook';

/**
 * O uso de cada máquina agora (pelo id; `null`, sem leitura), dos medidores do `useFleet`: quem
 * chama redesenha a cada leitura que muda, sem o resto do app ir junto.
 */
export function useGauges(gauges: Gauges): ReadonlyMap<string, MachineUsage | null> {
  return useSyncExternalStore(gauges.subscribe, gauges.read);
}
