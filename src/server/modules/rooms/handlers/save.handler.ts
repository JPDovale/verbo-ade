import { roomsContract } from '../../../../shared/contracts/rooms.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { SaveService } from '../services/save.service';

type Operation = typeof roomsContract.save;

/** `rooms:save`: cria ou atualiza uma sala, se os agentes e as ligações fecham. */
export class SaveHandler implements Handler {
  readonly contract = roomsContract.save;

  constructor(private readonly service: SaveService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    const { project, revision, ...room } = input;
    return Promise.resolve(this.service.execute(room, project, revision));
  }
}
