import type { AppError } from '../../../../shared/kernel/error';
import { describeIssues } from '../../../../shared/kernel/issues';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { slugSchema } from '../../../../shared/schemas/agent.schema';
import { roomFrontmatterSchema, type Room } from '../../../../shared/schemas/room.schema';
import type { Finding } from '../../../../shared/schemas/settings.schema';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';

/** As salas, na pasta de configuração (`~/.verbo-ade`): uma pasta por sala, com o `room.md`. */
const ROOT = 'rooms';
const PLAN = 'room.md';

export interface Plans {
  readonly rooms: readonly Room[];
  /** As entradas da pasta que não são uma sala válida. */
  readonly invalid: readonly Finding[];
}

/**
 * As salas como pastas `rooms/<slug>/`, com o `room.md`: o frontmatter (o líder, os agentes e as
 * ligações entre eles), validado, e a missão no corpo.
 */
export class PlansRepository {
  constructor(private readonly documents: DocumentsProvider) {}

  read(slug: string): Result<Room, AppError> {
    const plan = this.planOf(slug);
    if (!plan.ok) return plan;
    const document = this.documents.readMarkdown(plan.value);
    if (!document.ok) return document;
    const parsed = roomFrontmatterSchema.safeParse(document.value.data);
    return parsed.success
      ? ok({ ...parsed.data, slug, brief: document.value.body })
      : fail({ code: 'invalid-room', message: `${plan.value}: ${describeIssues(parsed.error)}` });
  }

  list(): Result<Plans, AppError> {
    const entries = this.documents.list(ROOT);
    if (!entries.ok) return entries;
    const rooms: Room[] = [];
    const invalid: Finding[] = [];
    for (const entry of entries.value) {
      const where =
        entry.kind === 'folder' ? `${ROOT}/${entry.name}/${PLAN}` : `${ROOT}/${entry.name}`;
      const room: Result<Room, AppError> =
        entry.kind === 'folder'
          ? this.read(entry.name)
          : fail({
              code: 'stray',
              message: `${where}: a pasta rooms só guarda uma pasta por sala.`,
            });
      if (room.ok) rooms.push(room.value);
      else invalid.push({ scope: 'config', path: where, message: room.error.message });
    }
    return ok({ rooms, invalid });
  }

  write(room: Room): Result<Room, AppError> {
    const { slug, brief, ...frontmatter } = room;
    const plan = this.planOf(slug);
    if (!plan.ok) return plan;
    const written = this.documents.writeMarkdown(plan.value, { data: frontmatter, body: brief });
    return written.ok ? ok(room) : written;
  }

  remove(slug: string): Result<string, AppError> {
    const existing = this.read(slug);
    if (!existing.ok) return existing;
    const removed = this.documents.remove(`${ROOT}/${slug}`);
    return removed.ok ? ok(slug) : removed;
  }

  /** O caminho do `room.md`, conferido antes de tocar no disco (nada de `../` saindo de `rooms/`). */
  private planOf(slug: string): Result<string, AppError> {
    const checked = slugSchema.safeParse(slug);
    return checked.success
      ? ok(`${ROOT}/${checked.data}/${PLAN}`)
      : fail({ code: 'invalid-slug', message: describeIssues(checked.error) });
  }
}
