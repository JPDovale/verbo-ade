import type { AppError } from '../../../../shared/kernel/error';
import { fail, type Result } from '../../../../shared/kernel/result';
import type { SignInStatus } from '../../../../shared/schemas/connection.schema';
import type { LoginsRepository } from '../repositories/logins.repository';
import type { StatusService } from './status.service';

/** Espera o login da conta terminar e devolve como ela ficou. */
export class FinishService {
  constructor(
    private readonly logins: LoginsRepository,
    private readonly status: StatusService,
  ) {}

  async execute(id: string): Promise<Result<SignInStatus & { id: string }, AppError>> {
    const flow = this.logins.find(id);
    if (!flow) return fail({ code: 'no-login', message: 'Nenhum login em andamento nesta conta.' });
    const done = await flow.done;
    this.logins.forget(id, flow);
    return done.ok ? this.status.execute(id) : done;
  }
}
