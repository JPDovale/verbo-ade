import { testsContract } from '../../../../shared/contracts/tests.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { ListService } from '../services/list.service';

type Operation = typeof testsContract.list;

/** `tests:list`: as vagas, as baterias e a fila de testes do projeto. */
export class ListHandler implements Handler {
  readonly contract = testsContract.list;

  constructor(private readonly service: ListService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    const { project, limit, ...asked } = input;
    const board = this.service.execute(project, limit, asked);
    return Promise.resolve(
      board.ok
        ? ok({
            parallel: board.value.parallel,
            suites: [...board.value.suites],
            runs: [...board.value.runs],
            total: board.value.total,
          })
        : board,
    );
  }
}
