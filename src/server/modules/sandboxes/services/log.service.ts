import type { AppError } from '../../../../shared/kernel/error';
import type { Piece } from '../../../../shared/kernel/cursor';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { RecordsRepository } from '../repositories/records.repository';
import type { RunsRepository } from '../repositories/runs.repository';

/**
 * O que a aplicação de um sandbox escreveu desde que o servidor subiu (só o fim, se for muito):
 * limpo, ou `colored`, como um terminal a mostra; com `from`, só o que veio depois dali.
 */
export class LogService {
  constructor(
    private readonly records: RecordsRepository,
    private readonly runs: RunsRepository,
  ) {}

  execute(id: string, colored = false, from?: number): Result<Piece, AppError> {
    const record = this.records.get(id);
    if (!record.ok) return record;
    // Ler a saída (a janela do sandbox aberta) conta como uso.
    this.runs.touch(id);
    return ok(this.runs.piece(id, colored, from));
  }
}
