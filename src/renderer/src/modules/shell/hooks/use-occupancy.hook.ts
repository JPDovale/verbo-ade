import { commandsEvents } from '../../../../../shared/contracts/commands.contract';
import { sandboxesEvents } from '../../../../../shared/contracts/sandboxes.contract';
import { testsEvents } from '../../../../../shared/contracts/tests.contract';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Result } from '../../../../../shared/kernel/result';
import type { MachineOccupancy } from '../../../../../shared/schemas/machine.schema';
import { useResources, type Resource } from '../../../shared/hooks/use-resources.hook';
import { useLimits } from '../../settings/hooks/use-limits.hook';

/** Os três limites da máquina: as execuções de testes, os sandboxes no ar e os comandos da fila. */
export type LimitKind = 'tests' | 'sandboxes' | 'commands';

/**
 * Um limite: o número (`null`, sem limite; sem ele, não lido, o de uma remota) e quanto ele está
 * ocupado (`null`, não deu para ler).
 */
export interface Limit {
  readonly limit?: number | null | undefined;
  readonly occupancy: MachineOccupancy | null;
}

/** Cada limite da máquina, com a ocupação dele, somando todos os projetos. */
export type Occupancy = Readonly<Record<LimitKind, Limit>>;

/** A ocupação lida, ou `null` quando não deu. */
function readOf(answer: Result<MachineOccupancy, AppError>): MachineOccupancy | null {
  return answer.ok ? answer.value : null;
}

/** Como ler a ocupação de cada limite: pelo módulo dono da fila, relida a cada aviso dele. */
const RESOURCES: Readonly<Record<LimitKind, Resource<MachineOccupancy | null>>> = {
  tests: {
    load: () => window.verbo.tests.occupancy({}).then(readOf),
    watch: [{ channel: testsEvents.changed.channel }],
  },
  sandboxes: {
    load: () => window.verbo.sandboxes.occupancy({}).then(readOf),
    watch: [{ channel: sandboxesEvents.changed.channel }],
  },
  commands: {
    load: () => window.verbo.commands.occupancy({}).then(readOf),
    watch: [{ channel: commandsEvents.changed.channel }],
  },
};

/** A ocupação de um limite (de qualquer projeto: o aviso de cada um relê); `null` enquanto não veio. */
function useRead(kind: LimitKind): MachineOccupancy | null {
  const key = `machine/occupancy/${kind}`;
  return useResources([key], () => RESOURCES[kind]).values.get(key) ?? null;
}

/**
 * Os limites da máquina (os de Configurações → Máquina, relidos a cada `machine:changed`) e, para
 * cada um, quantos rodam e quantos esperam na fila, somando todos os projetos, como o servidor os
 * conta (relidos a cada `tests:changed`, `sandboxes:changed` e `commands:changed`). Nada enquanto os
 * limites não chegam; uma ocupação que não deu para ler fica sem contagem.
 */
export function useOccupancy(): Occupancy | null {
  const { state } = useLimits();
  const tests = useRead('tests');
  const sandboxes = useRead('sandboxes');
  const commands = useRead('commands');
  if (state.status !== 'ready') return null;
  const { limits } = state;
  return {
    tests: { limit: limits.tests, occupancy: tests },
    sandboxes: { limit: limits.sandboxes, occupancy: sandboxes },
    commands: { limit: limits.commands, occupancy: commands },
  };
}
