import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';

/**
 * Uma GPU da máquina agora: o nome do aparelho (nunca vazio), o uso (0 a 100) e a memória dela em
 * uso e a total (maior que zero), em bytes.
 */
export interface Gpu {
  readonly name: string;
  readonly used: number;
  readonly memory: { readonly used: number; readonly total: number };
}

/** As GPUs desta máquina, lidas na hora (nada fica gravado). */
export abstract class GpuProvider {
  /**
   * Cada GPU e o que ela gasta agora, esperando a ferramenta até `timeout` ms. `null` é "não há GPU":
   * a ferramenta não existe nesta máquina, ou não lista nenhuma (a lista nunca vem vazia). A
   * ferramenta que falha ou passa do prazo é o erro.
   */
  abstract read(timeout: number): Promise<Result<readonly Gpu[] | null, AppError>>;
}
