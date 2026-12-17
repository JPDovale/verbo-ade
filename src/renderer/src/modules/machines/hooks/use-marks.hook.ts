import {
  remotesEvents,
  type remotesContract,
} from '../../../../../shared/contracts/remotes.contract';
import type { OutputOf } from '../../../../../shared/kernel/contract';
import type { ChatAttention } from '../../../../../shared/schemas/chat.schema';
import { useResources, type Resource } from '../../../shared/hooks/use-resources.hook';

type Marked = OutputOf<typeof remotesContract.marks>['machines'];

const KEY = 'remotes/marks';

/**
 * As marcas de todas as máquinas, relidas a cada `remotes:marked` (as de alguma mudaram) e a cada
 * `remotes:changed` (o foco ou a conexão mudou): uma leitura que falha fica sem marcas, nunca com as
 * de antes.
 */
const RESOURCE: Resource<Marked> = {
  load: () => window.verbo.remotes.marks({}).then((read) => (read.ok ? read.value.machines : [])),
  watch: [{ channel: remotesEvents.marked.channel }, { channel: remotesEvents.changed.channel }],
};

export interface Marks {
  /** O que mais espera a pessoa numa máquina, pelo id dela (`undefined`, sem marca). */
  readonly machine: (machine: string) => ChatAttention | undefined;
  /** O que mais espera a pessoa num contexto de uma máquina, pela chave (`undefined`, sem marca). */
  readonly context: (machine: string, key: string) => ChatAttention | undefined;
}

/**
 * O que espera a pessoa em cada máquina conectada (a em foco também) e em cada contexto dela, como o
 * processo principal apura dos chats de cada uma: a marca é sempre a que o servidor da máquina diz,
 * nunca guardada aqui.
 */
export function useMarks(): Marks {
  const machines = useResources([KEY], () => RESOURCE).values.get(KEY) ?? [];
  const of = (machine: string) => machines.find((one) => one.machine === machine);
  return {
    machine: (machine) => of(machine)?.status,
    context: (machine, key) => of(machine)?.contexts.find((one) => one.key === key)?.status,
  };
}
