import { transcriptionContract } from '../../../../shared/contracts/transcription.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { ListService } from '../services/list.service';

type Operation = typeof transcriptionContract.list;

/** `transcription:list`: as gravações guardadas. */
export class ListHandler implements Handler {
  readonly contract = transcriptionContract.list;

  constructor(private readonly service: ListService) {}

  handle(_input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    const listed = this.service.execute();
    return Promise.resolve(listed.ok ? ok({ recordings: [...listed.value] }) : listed);
  }
}
