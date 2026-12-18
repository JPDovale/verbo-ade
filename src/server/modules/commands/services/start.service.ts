import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { BackgroundCommand } from '../../../../shared/schemas/command.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { GitProvider } from '../../../shared/providers/git/git.provider';
import type { SupervisorProvider } from '../../../shared/providers/supervisor/supervisor.provider';
import type { LimitsPort } from '../../machine/public.port';
import type { BackgroundRepository } from '../repositories/background.repository';

/** O que iniciar: o chat, o comando, a pasta do chat (nenhuma, num chat sem pasta) e a pedida. */
export interface Order {
  readonly chat: string;
  readonly command: string;
  /** A pasta em que o chat trabalha: a da cópia da tarefa, senão a do projeto. */
  readonly home: string | undefined;
  /** Outra pasta, do mesmo projeto; sem ela, a do chat. */
  readonly path?: string | undefined;
}

/** A máquina: o limite de comandos em background dela e o relógio (as horas e os ids). */
export interface MachinePort {
  readonly limits: LimitsPort;
  readonly clock: ClockProvider;
}

/**
 * Inicia um comando em background de um agente: na hora, fora da fila de comandos (um comando que
 * casa com o `commands.yaml` não espera nem ocupa vaga), na pasta do chat ou noutra do mesmo projeto,
 * com o ambiente do servidor e sem prazo, no grupo de processos dele. Barra no limite da máquina
 * (`background` no `machine.yaml`, somando todos os chats e projetos). A saída e o fim vão para o
 * registro, que avisa os clientes no início e no fim.
 */
export class StartService {
  constructor(
    private readonly background: BackgroundRepository,
    private readonly supervisor: SupervisorProvider,
    private readonly git: GitProvider,
    private readonly machine: MachinePort,
  ) {}

  async execute(order: Order): Promise<Result<BackgroundCommand, AppError>> {
    const command = order.command.trim();
    if (command === '')
      return fail({ code: 'invalid-command', message: 'Diga o comando a rodar em background.' });
    const cwd = await this.folder(order);
    if (!cwd.ok) return cwd;
    const running = this.background.count();
    if (running >= this.machine.limits.limit('background'))
      return fail({
        code: 'background-limit',
        message: `Esta máquina já tem ${String(running)} comando(s) em background rodando, o limite dela (Configurações → Máquina). Pare um com background_stop ou espere um terminar.`,
      });
    const token = this.machine.clock.token();
    if (!token.ok) return token;
    const now = this.machine.clock.now();
    if (!now.ok) return now;
    const spawned = this.supervisor.spawn(command, cwd.value, {});
    if (!spawned.ok) return spawned;
    const started: BackgroundCommand = {
      id: `bg-${token.value}`,
      chat: order.chat,
      command,
      cwd: cwd.value,
      startedAt: now.value,
      status: 'running',
      code: null,
    };
    const { id } = started;
    this.background.add(started, spawned.value);
    spawned.value.onOutput((text) => this.background.append(id, text));
    void spawned.value.exit.then(
      (code) => this.ended(id, code, now.value),
      () => this.ended(id, null, now.value),
    );
    return ok(started);
  }

  /** O comando terminou: o fim vai para o registro, com a hora de agora (sem ela, a do começo). */
  private ended(id: string, code: number | null, fallback: string): void {
    const now = this.machine.clock.now();
    this.background.finish(id, code, now.ok ? now.value : fallback);
  }

  /** A pasta do comando: a pedida, se é do mesmo projeto do chat; senão, a do chat. */
  private async folder(order: Order): Promise<Result<string, AppError>> {
    const { home, path } = order;
    if (path === undefined || path === home)
      return home === undefined
        ? fail({
            code: 'no-folder',
            message: 'Esta conversa não tem uma pasta: diga em path onde rodar o comando.',
          })
        : ok(home);
    if (home === undefined) return ok(path);
    const [own, wanted] = await Promise.all([this.project(home), this.project(path)]);
    return own === wanted
      ? ok(path)
      : fail({ code: 'outside-project', message: `${path} não é uma pasta do projeto ${own}.` });
  }

  /** O projeto de uma pasta (a raiz do repositório principal); fora de um repositório, ela mesma. */
  private async project(folder: string): Promise<string> {
    const main = await this.git.main(folder);
    return main.ok ? main.value : folder;
  }
}
