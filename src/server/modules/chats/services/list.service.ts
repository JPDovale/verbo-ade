import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Chat } from '../../../../shared/schemas/chat.schema';
import type { Finding } from '../../../../shared/schemas/settings.schema';
import type { TranscriptsRepository } from '../repositories/transcripts.repository';

/** Os chats de `~/.verbo-ade/chats`, do mais novo para o mais antigo, e o que lá não é um chat válido. */
export class ListService {
  constructor(private readonly transcripts: TranscriptsRepository) {}

  execute(): Result<{ chats: Chat[]; invalid: Finding[] }, AppError> {
    const archive = this.transcripts.list();
    if (!archive.ok) return archive;
    return ok({ chats: [...archive.value.chats], invalid: [...archive.value.invalid] });
  }
}
