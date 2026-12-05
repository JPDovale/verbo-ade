import type { ContainersProvider } from '../../../shared/providers/containers/containers.provider';
import type { ProcessesProvider } from '../../../shared/providers/processes/processes.provider';

/** O comando que o launcher repassou: a pasta dos containers do sandbox e o que foi pedido. */
export interface Asked {
  readonly folder: string;
  readonly args: readonly string[];
  readonly cwd: string;
  readonly env: Readonly<Record<string, string>>;
}

/** O código de saída de um comando que nem chegou a rodar (como o de um shell sem o programa). */
const NOT_RUN = 127;

/**
 * Um comando de container pedido dentro de um sandbox (pelo launcher que a aplicação acha no PATH):
 * levado pelo provider de containers às cópias e aos projetos do sandbox, e rodado com a entrada e
 * as saídas de quem pediu. Os avisos (serviços desligados que ficaram de fora, um erro) vão a
 * `warn`; devolve o código de saída do comando.
 */
export class RelayService {
  constructor(
    private readonly containers: ContainersProvider,
    private readonly processes: ProcessesProvider,
  ) {}

  async execute({ folder, args, cwd, env }: Asked, warn: (text: string) => void): Promise<number> {
    const relayed = this.containers.relay(folder, args, cwd, env);
    if (!relayed.ok) {
      warn(relayed.error.message);
      return NOT_RUN;
    }
    const { run, notice } = relayed.value;
    if (notice !== null) warn(notice);
    if (run === null) return 0;
    const done = await this.processes.attach(run.command, run.args, relayed.value.env, cwd);
    if (done.ok) return done.value;
    warn(done.error.message);
    return NOT_RUN;
  }
}
