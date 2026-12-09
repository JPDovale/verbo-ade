import type { CommandQueue, TurnCommands } from '../../../../shared/schemas/command.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { LimitsPort } from '../../machine/public.port';
import type { LanesRepository } from '../repositories/lanes.repository';
import type { SettingsRepository } from '../repositories/settings.repository';

/** Um padrão da fila como expressão: o trecho literal, com `*` valendo qualquer coisa. */
function patternOf(queued: string): RegExp {
  const literal = queued.replaceAll(/[.+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(literal.replaceAll('*', '.*'));
}

/** Se o comando espera a vez: casa com algum padrão da fila. */
function queues(queue: CommandQueue, command: string): boolean {
  return queue.queued.some((queued) => patternOf(queued).test(command));
}

/**
 * A fila de comandos de um turno num projeto: cada comando de shell do agente que casa com os
 * padrões do projeto espera a vez antes de rodar (a vaga da fila do projeto e a do limite de
 * comandos da máquina, somando todos os projetos), e sai da fila quando termina (ou quando o turno
 * acaba). A configuração e o limite da máquina são relidos a cada comando: o que a pessoa muda vale
 * no próximo. Sem projeto, não há fila; um comando que não casa não espera nem ocupa vaga.
 */
export class GateService {
  constructor(
    private readonly settings: SettingsRepository,
    private readonly lanes: LanesRepository,
    private readonly clock: ClockProvider,
    /** Os limites da máquina (sem eles, nenhum: só os dos projetos). */
    private readonly limits?: LimitsPort,
  ) {}

  execute(project?: string): TurnCommands | undefined {
    if (project === undefined) return undefined;
    const turn = this.lanes.open();
    const held = new Set<string>();
    const keyOf = (id: string): string => `${turn}/${id}`;
    const queueOf = (): CommandQueue | undefined => {
      const read = this.settings.read(project);
      return read.ok ? read.value : undefined;
    };
    const leave = (id: string): void => {
      if (!held.delete(id)) return;
      this.lanes.limit(this.limits?.limit('commands') ?? null);
      this.lanes.leave(project, keyOf(id), queueOf()?.concurrency ?? 1);
    };
    return {
      gate: {
        before: async (command) => {
          const queue = queueOf();
          if (queue === undefined || !queues(queue, command.command)) return;
          const now = this.clock.now();
          held.add(command.id);
          const since = now.ok ? now.value : '';
          this.lanes.limit(this.limits?.limit('commands') ?? null);
          await this.lanes.enter(
            project,
            keyOf(command.id),
            { ...command, since },
            queue.concurrency,
          );
        },
        after: leave,
      },
      close: () => [...held].forEach(leave),
    };
  }
}
