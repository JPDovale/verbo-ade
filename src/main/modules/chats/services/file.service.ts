import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { MediaType } from '../../../../shared/schemas/chat.schema';
import type { TranscriptsRepository } from '../repositories/transcripts.repository';

export type ChatFile =
  { kind: 'image'; mediaType: MediaType; data: string } | { kind: 'text'; text: string };

const MEDIA_TYPES: Readonly<Record<string, MediaType>> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
};

/** Um arquivo do chat: uma imagem de `attachments/` (em base64) ou a saída de um comando. */
export class FileService {
  constructor(private readonly transcripts: TranscriptsRepository) {}

  execute(input: { id: string; path: string }): Result<ChatFile, AppError> {
    const chat = this.transcripts.read(input.id);
    if (!chat.ok) return chat;
    if (input.path.startsWith('outputs/')) {
      const text = this.transcripts.readText(input.id, input.path);
      return text.ok ? ok({ kind: 'text', text: text.value }) : text;
    }
    const mediaType = MEDIA_TYPES[input.path.split('.').at(-1)?.toLowerCase() ?? ''];
    if (mediaType === undefined)
      return fail({ code: 'not-an-image', message: `${input.path} não é uma imagem.` });
    const data = this.transcripts.readBytes(input.id, input.path);
    return data.ok ? ok({ kind: 'image', mediaType, data: data.value }) : data;
  }
}
