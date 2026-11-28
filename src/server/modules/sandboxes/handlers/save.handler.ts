import { sandboxesContract } from '../../../../shared/contracts/sandboxes.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { SaveService } from '../services/save.service';

type Operation = typeof sandboxesContract.save;

/** `sandboxes:save`: grava a receita do projeto, se for válida. */
export class SaveHandler implements Handler {
  readonly contract = sandboxesContract.save;

  constructor(private readonly service: SaveService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    const saved = this.service.execute(input.project, input.text);
    return Promise.resolve(saved.ok ? ok({ text: saved.value }) : saved);
  }
}
