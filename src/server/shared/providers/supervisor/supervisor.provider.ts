import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';

/** Um comando rodando sob supervisão: a saída chega aos poucos, e parar leva junto tudo o que ele abriu. */
export interface Supervised {
  /** Cada pedaço da saída (stdout e stderr juntos), na ordem em que chega. */
  onOutput(listener: (text: string) => void): void;
  /** Para o comando e os filhos dele (pede com educação, e força se não sair a tempo). */
  stop(): Promise<void>;
  /** Termina quando o comando termina: o código de saída (`null` quando foi morto por um sinal). */
  readonly exit: Promise<number | null>;
  /** Se ele foi parado por passar do limite de tempo. */
  expired(): boolean;
  /** O processo do comando, que lidera o grupo dele (o que ele abriu fica no mesmo grupo). */
  readonly pid: number;
}

/**
 * Comandos longos (a aplicação de um sandbox, os passos que preparam a cópia, os scripts dos evals):
 * uma linha do shell ou um arquivo de script, rodados numa pasta, com um ambiente exato, no próprio
 * grupo de processos.
 */
export abstract class SupervisorProvider {
  /** Roda a linha; com `limit` (em segundos), ela é parada se passar disso. */
  abstract spawn(
    script: string,
    cwd: string,
    env: Readonly<Record<string, string>>,
    limit?: number,
  ): Result<Supervised, AppError>;

  /**
   * Roda o arquivo de script pelo interpretador do shebang dele (o programa e os argumentos, sem um
   * shell no meio); sem shebang, pelo interpretador padrão da máquina. Com `limit` (em segundos), ele
   * é parado se passar disso.
   */
  abstract script(
    file: string,
    cwd: string,
    env: Readonly<Record<string, string>>,
    limit?: number,
  ): Result<Supervised, AppError>;

  /**
   * Colhe os órfãos de uma vida anterior do servidor: os grupos que ele abriu e que seguiram rodando
   * depois de ele cair (sem o SIGTERM que os pararia) são parados à força. Só os que ainda são os
   * mesmos processos (não um pid reaproveitado); devolve quantos foram parados. Roda ao subir, antes
   * de qualquer comando novo.
   */
  abstract reap(): Promise<Result<number, AppError>>;
}
