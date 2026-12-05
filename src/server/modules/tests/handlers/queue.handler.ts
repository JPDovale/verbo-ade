import { testsContract } from '../../../../shared/contracts/tests.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { QueueService } from '../services/queue.service';

type Operation = typeof testsContract.queue;

/** `tests:queue`: o que falta testar no projeto, em ordem e com as baterias contadas. */
export class QueueHandler implements Handler {
  readonly contract = testsContract.queue;

  constructor(private readonly service: QueueService) {}

  handle({ project }: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(project));
  }
}
