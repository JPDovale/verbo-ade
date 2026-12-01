import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { chatPullSchema, type ChatPull } from '../../../../shared/schemas/metrics.schema';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';

const FOLDER = 'metrics/chat-pulls';
const linksSchema = chatPullSchema.array();

/** O vínculo local com o chat aparece antes de a execução ser publicada no projeto. */
export class PullsRepository {
  constructor(private readonly documents: DocumentsProvider) {}

  add(link: ChatPull): Result<ChatPull, AppError> {
    const validated = chatPullSchema.safeParse({ ...link, url: link.url.toLowerCase() });
    if (!validated.success)
      return fail({ code: 'invalid-chat-pull', message: 'Vínculo de PR inválido.' });
    const next = validated.data;
    const path = `${FOLDER}/${next.chat}.json`;
    const previous = this.read(path);
    if (!previous.ok) return previous;
    const same = previous.value.find((one) => one.url === next.url);
    if (same?.openedByAgent || (same && !next.openedByAgent)) return ok(same);
    const kept = previous.value.filter((one) => one.url !== next.url);
    const saved = this.documents.publish(path, JSON.stringify([next, ...kept]));
    return saved.ok ? ok(next) : saved;
  }

  list(): Result<ChatPull[], AppError> {
    const entries = this.documents.list(FOLDER);
    if (!entries.ok) return entries;
    const pulls: ChatPull[] = [];
    for (const entry of entries.value) {
      if (entry.kind !== 'file' || !entry.name.endsWith('.json')) continue;
      const links = this.read(`${FOLDER}/${entry.name}`);
      if (!links.ok) return links;
      pulls.push(...links.value);
    }
    return ok(pulls);
  }

  forProject(project: string): string[] {
    const known = this.list();
    return known.ok
      ? known.value.filter((link) => link.project === project).map((link) => link.url)
      : [];
  }

  private read(path: string): Result<ChatPull[], AppError> {
    const stored = this.documents.readData(path);
    if (!stored.ok) return stored.error.code === 'not-found' ? ok([]) : stored;
    const parsed = linksSchema.safeParse(stored.value);
    return parsed.success
      ? ok(parsed.data)
      : fail({ code: 'invalid-chat-pulls', message: `Vínculos de PR inválidos em ${path}.` });
  }
}
