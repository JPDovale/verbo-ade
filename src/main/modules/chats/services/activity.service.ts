import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Activity, TurnsRepository } from '../repositories/turns.repository';

/** O que os chats estão fazendo agora: respondendo, esperando a pessoa, ou terminados sem ela ver. */
export class ActivityService {
  constructor(private readonly turns: TurnsRepository) {}

  execute(): Result<Activity, AppError> {
    return ok(this.turns.activity());
  }
}
