import { COLORS } from '../../../../shared/kernel/terminal';
import type { Recipe, SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import type { RecordsRepository } from '../repositories/records.repository';
import type { RunsRepository } from '../repositories/runs.repository';
import type { Plan } from './plan.service';
import type { RunService } from './run.service';
import type { StageService } from './stage.service';

/** Se a parte da aplicação nesta porta sobe: a do `run` (sem comando próprio) ou a marcada. */
function rises(recipe: Recipe, record: SandboxRecord, env: string): boolean {
  const port = recipe.ports.find((one) => one.env === env);
  if (port?.run === undefined) return recipe.run !== undefined;
  return record.apps === undefined || record.apps.includes(env);
}

/**
 * O comando que sobe a aplicação: o `run` e o de cada porta marcada, juntos numa linha do shell
 * (cada um no fundo, e ela espera todos); nada para subir, `null`.
 */
function commandOf(recipe: Recipe, record: SandboxRecord): string | null {
  const own = recipe.ports.flatMap((port) =>
    port.run !== undefined && rises(recipe, record, port.env) ? [port.run] : [],
  );
  const parts = recipe.run === undefined ? own : [recipe.run, ...own];
  if (parts.length <= 1) return parts[0] ?? null;
  return `${parts.map((part) => `(${part}) &`).join(' ')} wait`;
}

/** A porta que diz que a aplicação subiu: a open, se a parte dela sobe; senão, a primeira marcada. */
function watchOf(recipe: Recipe, record: SandboxRecord): number | undefined {
  const env =
    record.open !== null && rises(recipe, record, record.open)
      ? record.open
      : recipe.ports.find((port) => port.run !== undefined && rises(recipe, record, port.env))?.env;
  return env === undefined ? undefined : record.ports[env];
}

/**
 * Sobe a aplicação de um sandbox que já tem as portas: prepara a cópia (os arquivos de fora do git
 * e os composes, com as portas dele), roda o `setup` e o `seed` na primeira vez, sobe o `run` (com o
 * comando de cada porta marcada) e acompanha até ele sair. Um pedido de
 * parar no meio (o estado `stopping`) é atendido entre um passo e outro; a aplicação que sai sem
 * ninguém pedir deixa o sandbox caído, com o código de saída (ou parado, se ela saiu bem).
 */
export class LaunchService {
  constructor(
    private readonly records: RecordsRepository,
    private readonly runs: RunsRepository,
    private readonly stage: StageService,
    private readonly run: RunService,
  ) {}

  async execute(record: SandboxRecord, plan: Plan): Promise<void> {
    const { recipe } = plan;
    if (this.halted(record.id)) return;
    const staged = this.stage.execute(record, plan);
    if (!staged.ok) return this.runs.set(record.id, 'failed', staged.error.message);
    const env = { ...COLORS, ...staged.value };
    // O seed (os dados do sandbox) vem depois do setup, na mesma primeira subida.
    const steps = [...recipe.setup, ...recipe.seed];
    if (!record.prepared && !(await this.setup(record, steps, env))) return;
    if (this.halted(record.id)) return;
    const command = commandOf(recipe, record);
    if (command === null)
      return this.runs.set(
        record.id,
        'failed',
        'Nenhuma parte da aplicação está marcada para subir.',
      );
    const code = await this.run.execute(record, command, env, watchOf(recipe, record));
    if (!code.ok || this.halted(record.id)) return;
    this.runs.append(record.id, `▸ a aplicação saiu (código ${String(code.value)})\n`);
    if (code.value === 0) return this.runs.set(record.id, 'stopped');
    this.runs.set(record.id, 'failed', `A aplicação saiu com o código ${String(code.value)}.`);
  }

  /** Os passos do `setup`, na ordem: `true` quando todos terminaram bem (e a cópia fica preparada). */
  private async setup(
    record: SandboxRecord,
    steps: readonly string[],
    env: Readonly<Record<string, string>>,
  ): Promise<boolean> {
    for (const script of steps) {
      const code = await this.run.execute(record, script, env);
      if (!code.ok) return false;
      // Um passo que terminou bem conta, mesmo com o pedido de parar (que é atendido logo depois).
      if (code.value !== 0) {
        if (this.halted(record.id)) return false;
        const message = `O passo "${script}" saiu com o código ${String(code.value)}.`;
        this.runs.set(record.id, 'failed', message);
        return false;
      }
    }
    const prepared = this.records.put({ ...record, prepared: true });
    if (!prepared.ok) this.runs.set(record.id, 'failed', prepared.error.message);
    return prepared.ok;
  }

  /** Se pediram para parar: o sandbox fica parado e nada mais roda. */
  private halted(id: string): boolean {
    if (this.runs.status(id) !== 'stopping') return false;
    this.runs.set(id, 'stopped');
    this.runs.append(id, '▸ parado\n');
    return true;
  }
}
