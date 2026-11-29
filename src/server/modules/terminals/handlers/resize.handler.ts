import { terminalsContract } from '../../../../shared/contracts/terminals.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { ResizeService } from '../services/resize.service';

type Operation = typeof terminalsContract.resize;

/** `terminals:resize`: o novo tamanho da tela. */
export class ResizeHandler implements Handler {
  readonly contract = terminalsContract.resize;

  constructor(private readonly service: ResizeService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    const { id, cols, rows } = input;
    const resized = this.service.execute(id, { cols, rows });
    return Promise.resolve(resized.ok ? ok({ id: resized.value }) : resized);
  }
}
