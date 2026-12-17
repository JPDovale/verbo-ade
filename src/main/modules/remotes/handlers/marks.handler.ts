import { remotesContract } from '../../../../shared/contracts/remotes.contract';
import type { OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { MarksService } from '../services/marks.service';

type Operation = typeof remotesContract.marks;

/**
 * `remotes:marks`: o que espera a pessoa em cada máquina conectada, como o processo principal já
 * sabe agora (a máquina que nunca foi lida passa a ser, e a resposta não espera por ela).
 */
export class MarksHandler implements Handler {
  readonly contract = remotesContract.marks;

  constructor(private readonly service: MarksService) {}

  handle(): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute({ kind: 'read' }));
  }
}
