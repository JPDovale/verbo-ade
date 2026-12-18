import type { BackgroundCommand } from '../../../../shared/schemas/command.schema';
import type { BackgroundRepository } from '../repositories/background.repository';

/** Os comandos em background de um chat, dos mais novos aos mais antigos (nenhum: lista vazia). */
export class BackgroundService {
  constructor(private readonly background: BackgroundRepository) {}

  execute(chat: string): BackgroundCommand[] {
    return this.background.list(chat);
  }
}
