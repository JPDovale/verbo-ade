import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { SupervisorProvider, type Supervised } from '../supervisor.provider';

/** Um comando que o dublê rodou: o que, onde, com que ambiente, e como terminá-lo de fora. */
export interface Spawned {
  /** A linha do shell ou, pelo `script`, o arquivo. */
  readonly script: string;
  readonly cwd: string;
  readonly env: Readonly<Record<string, string>>;
  /** Faz o comando escrever um pedaço de saída. */
  readonly say: (text: string) => void;
  /** Faz o comando terminar com o código dado. */
  readonly finish: (code: number | null) => void;
  /** Se alguém pediu para parar. */
  stopped: boolean;
  /** O limite de tempo pedido (em segundos), se algum. */
  readonly limit: number | undefined;
  /** Faz o comando passar do limite: ele é parado e conta como vencido. */
  readonly expire: () => void;
  expired: boolean;
}

/**
 * Comandos de mentira (linhas e arquivos de script do mesmo jeito): cada um fica anotado em `spawned`. Os de `setup` (os que estão em `quick`)
 * terminam sozinhos com o código dado; os outros rodam até alguém os parar ou terminar
 * (`finish`). Um comando em `broken` nem começa.
 */
export class ScriptedMock extends SupervisorProvider {
  readonly spawned: Spawned[] = [];

  constructor(
    private readonly quick: Readonly<Record<string, number>> = {},
    private readonly broken: readonly string[] = [],
  ) {
    super();
  }

  override spawn(
    script: string,
    cwd: string,
    env: Readonly<Record<string, string>>,
    limit?: number,
  ): Result<Supervised, AppError> {
    return this.record(script, cwd, env, limit);
  }

  override script(
    file: string,
    cwd: string,
    env: Readonly<Record<string, string>>,
    limit?: number,
  ): Result<Supervised, AppError> {
    return this.record(file, cwd, env, limit);
  }

  private record(
    script: string,
    cwd: string,
    env: Readonly<Record<string, string>>,
    limit: number | undefined,
  ): Result<Supervised, AppError> {
    if (this.broken.includes(script))
      return fail({ code: 'spawn-failed', message: `Não deu para rodar: ${script}` });
    const listeners: ((text: string) => void)[] = [];
    const { promise: exit, resolve: finish } = Promise.withResolvers<number | null>();
    const spawned: Spawned = {
      script,
      cwd,
      env,
      say: (text) => listeners.forEach((listener) => listener(text)),
      finish: (code) => finish(code),
      stopped: false,
      limit,
      expire: () => {
        spawned.expired = true;
        finish(null);
      },
      expired: false,
    };
    this.spawned.push(spawned);
    const code = this.quick[script];
    if (code !== undefined) void Promise.resolve().then(() => finish(code));
    return ok({
      onOutput: (listener) => listeners.push(listener),
      expired: () => spawned.expired,
      stop: async () => {
        spawned.stopped = true;
        finish(null);
        await exit;
      },
      exit,
      // Um processo de mentira por comando, na ordem (o primeiro é o 1001).
      pid: 1000 + this.spawned.length,
    });
  }

  /** As colheitas pedidas (o dublê não tem órfãos: cada uma colhe 0). */
  reaps = 0;

  override reap(): Promise<Result<number, AppError>> {
    this.reaps += 1;
    return Promise.resolve(ok(0));
  }
}
