import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';

/**
 * O que abre um endereço fora do app, no programa que o sistema tem para ele (o navegador da
 * pessoa). Quem decide se um endereço pode sair do app é o service que chama: aqui ele só é entregue.
 */
export abstract class OpenerProvider {
  /** Entrega o endereço ao sistema. */
  abstract open(url: string): Promise<Result<true, AppError>>;
}
