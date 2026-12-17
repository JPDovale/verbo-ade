import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';

/** O quanto alguma coisa gasta agora: CPU em porcentagem de um núcleo e memória em bytes. */
export interface Reading {
  readonly cpu: number;
  readonly memory: number;
}

/** O tamanho da máquina: quantos núcleos (threads) ela tem e quanta memória, em bytes. */
export interface Machine {
  readonly cores: number;
  readonly memory: number;
}

/**
 * O sistema de arquivos de uma pasta, em bytes: o dispositivo dele (duas pastas no mesmo dispositivo
 * estão no mesmo sistema de arquivos), o ocupado (os blocos menos os livres), o livre para quem usa e
 * o tamanho.
 */
export interface Volume {
  readonly device: number;
  readonly used: number;
  readonly free: number;
  readonly total: number;
}

/** O que os processos desta máquina gastam, lido na hora (nada fica gravado). */
export abstract class MeterProvider {
  /**
   * O grupo de processos liderado por `leader` (o comando e tudo o que ele abriu): a CPU desde a
   * leitura anterior desse grupo (0 na primeira) e a memória de agora. Sem o processo, zero.
   */
  abstract group(leader: number): Result<Reading, AppError>;

  /** Quantos núcleos e quanta memória a máquina tem: o 100% da CPU e da memória. */
  abstract machine(): Result<Machine, AppError>;

  /**
   * O que a máquina inteira gasta: a CPU de todos os núcleos (em porcentagem de um, como a de um
   * grupo) desde a leitura anterior (na primeira, desde que ela ligou) e a memória em uso agora.
   */
  abstract load(): Result<Reading, AppError>;

  /** O sistema de arquivos onde a pasta está, como o `df` o mostra; a pasta que não existe é o erro. */
  abstract volume(path: string): Promise<Result<Volume, AppError>>;
}
