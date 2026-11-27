import type { AppError } from '../../../../shared/kernel/error';
import { describeIssues } from '../../../../shared/kernel/issues';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { chatLinksFileSchema } from '../../../../shared/schemas/chat.schema';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';

/** Qual conta cada chat usa nesta máquina, na pasta privada. */
const FILE = 'chats.yaml';

export type Links = Readonly<Record<string, string>>;

/** `chats.yaml`: chat → conta (sem arquivo, nenhuma ligação). */
export class LinksRepository {
  constructor(private readonly documents: DocumentsProvider) {}

  all(): Result<Links, AppError> {
    const data = this.documents.readData(FILE);
    if (!data.ok) return data.error.code === 'not-found' ? ok({}) : data;
    const file = chatLinksFileSchema.safeParse(data.value);
    if (!file.success)
      return fail({ code: 'invalid-links', message: `${FILE}: ${describeIssues(file.error)}` });
    return ok(file.data.chats);
  }

  /** A conta do chat, ou nenhuma. */
  find(chat: string): Result<string | null, AppError> {
    const links = this.all();
    return links.ok ? ok(links.value[chat] ?? null) : links;
  }

  /** Liga o chat à conta, ou desfaz a ligação (`null`). */
  link(chat: string, connection: string | null): Result<Links, AppError> {
    const current = this.all();
    if (!current.ok) return current;
    const others = Object.entries(current.value).filter(([id]) => id !== chat);
    const chats = Object.fromEntries(
      connection === null ? others : [...others, [chat, connection]],
    );
    const written = this.documents.writeData(FILE, { version: 1, chats });
    return written.ok ? ok(chats) : written;
  }
}
