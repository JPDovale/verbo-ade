import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { BackgroundRepository, Reading } from '../repositories/background.repository';

/** O id que esta máquina não conhece (terminou há muito, ou o servidor reiniciou). */
function missing(id: string): AppError {
  return { code: 'not-found', message: `Nenhum comando em background ${id} nesta máquina.` };
}

/**
 * A saída de um comando em background do chat: as linhas novas desde a última leitura dele (com
 * `all`, tudo o que está guardado). Só os comandos do próprio chat.
 */
export class OutputService {
  constructor(private readonly background: BackgroundRepository) {}

  execute(chat: string, id: string, all: boolean): Result<Reading, AppError> {
    const command = this.background.find(id);
    if (command === undefined) return fail(missing(id));
    if (command.chat !== chat)
      return fail({ code: 'foreign', message: `${id} não é um comando desta conversa.` });
    const read = this.background.read(id, all);
    return read === undefined ? fail(missing(id)) : ok(read);
  }
}
