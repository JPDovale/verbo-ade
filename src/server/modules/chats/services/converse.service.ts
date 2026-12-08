import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { Turn, TurnEvent, TurnOutcome } from '../../../../shared/schemas/chat.schema';
import type { AccountEnvironment, Provider } from '../../../../shared/schemas/connection.schema';
import type { GatePort } from '../../commands/public.port';
import type { RuntimePort } from '../../connections/public.port';
import type { ReachPort } from '../../sandboxes/public.port';

/** Um turno a levar ao harness: o provedor, o projeto do chat, a conta e o turno. */
interface Run {
  readonly provider: Provider;
  readonly project: string | undefined;
  readonly account: AccountEnvironment;
  readonly turn: Turn;
  readonly emit: (event: TurnEvent) => void;
}

/** As outras pastas do contexto, para o agente saber que pode ler e editar nelas. */
function foldersInstructions(folders: readonly { name: string; path: string }[]): string {
  return [
    '## As pastas do contexto',
    'Este projeto agrupa outros repositórios, que você também pode ler e editar (cada um com o git dele):',
    ...folders.map((folder) => `- ${folder.name}: \`${folder.path}\``),
  ].join('\n');
}

/**
 * Um turno no harness da conta, com a fila de comandos do projeto do chat (cada comando de shell do
 * agente passa por ela, e o que o turno ainda segura nela sai quando ele acaba) e as outras pastas do
 * contexto do projeto, liberadas e descritas ao agente. Numa cópia de trabalho (a pasta do turno não
 * é a do projeto), as pastas são as worktrees de cada uma na mesma branch, nunca os clones da pessoa.
 * Sem projeto, sem a fila e sem contexto, o turno roda como veio.
 */
export class ConverseService {
  constructor(
    private readonly runtimes: RuntimePort,
    private readonly gates?: GatePort,
    private readonly context?: ReachPort,
  ) {}

  async execute(run: Run): Promise<Result<TurnOutcome, AppError>> {
    const harness = this.runtimes.execute(run.provider);
    if (!harness)
      return fail({
        code: 'unknown-harness',
        message: `Nenhum harness registrado tem o id ${run.provider}.`,
      });
    const placed = await this.around(run);
    if (!placed.ok) return placed;
    const commands = this.gates?.execute(run.project);
    if (commands === undefined) return harness.converse(run.account, placed.value, run.emit);
    try {
      return await harness.converse(
        run.account,
        { ...placed.value, commands: commands.gate },
        run.emit,
      );
    } finally {
      commands.close();
    }
  }

  /** O turno com as outras pastas do contexto que ele alcança (as que estão nesta máquina). */
  private async around({ project, turn }: Run): Promise<Result<Turn, AppError>> {
    if (this.context === undefined || project === undefined) return ok(turn);
    const nearby = await this.context.execute(project, turn.cwd);
    if (!nearby.ok) return nearby;
    if (nearby.value.length === 0) return ok(turn);
    const instructions = [turn.instructions, foldersInstructions(nearby.value)]
      .filter((part) => part !== undefined && part !== '')
      .join('\n\n');
    return ok({ ...turn, instructions, folders: nearby.value.map((folder) => folder.path) });
  }
}
