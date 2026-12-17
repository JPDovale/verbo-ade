import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { StateRepository } from '../repositories/state.repository';

/**
 * Esquece o estado desta máquina dos gatilhos de uma pasta: o flag da máquina e as execuções de cada
 * um cuja pasta é exatamente a dada. A interface chama ao trocar a pasta principal (a antiga e a nova
 * raiz): os gatilhos que saíram de lá não deixam flag órfão, e um flag de uma vida anterior da pasta
 * não volta a ligar os que chegaram. Devolve quantos esqueceu.
 */
export class ForgetService {
  constructor(private readonly state: StateRepository) {}

  execute(project: string): Result<number, AppError> {
    return this.state.forget(project);
  }
}
