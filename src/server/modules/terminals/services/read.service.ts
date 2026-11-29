import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { Chunk, SessionsRepository } from '../repositories/sessions.repository';

/** Quanto a leitura espera por saída nova antes de responder vazio (abaixo de qualquer proxy). */
const WAIT_MS = 20_000;

/** A saída de uma sessão a partir de onde quem lê parou, esperando por mais quando não há. */
export class ReadService {
  constructor(private readonly sessions: SessionsRepository) {}

  async execute(id: string, from: number): Promise<Result<Chunk, AppError>> {
    const chunk = await this.sessions.read(id, from, WAIT_MS);
    if (chunk === undefined)
      return fail({ code: 'not-found', message: 'Esse terminal não existe mais.' });
    return ok(chunk);
  }
}
