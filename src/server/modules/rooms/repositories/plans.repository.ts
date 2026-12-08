import type { AppError } from '../../../../shared/kernel/error';
import { describeIssues } from '../../../../shared/kernel/issues';
import { placeOf, type Place } from '../../../../shared/kernel/place';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { slugSchema } from '../../../../shared/schemas/agent.schema';
import { roomFrontmatterSchema, type Room } from '../../../../shared/schemas/room.schema';
import type { Finding } from '../../../../shared/schemas/settings.schema';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';
import type { HomeProvider } from '../../../shared/providers/home/home.provider';

/** As salas, na pasta de configuração (`~/.verbo-ade`) ou na `.verbo` de um projeto: uma pasta por sala. */
const ROOT = 'rooms';
const PLAN = 'room.md';

export interface Plans {
  readonly rooms: readonly Room[];
  /** As entradas da pasta que não são uma sala válida. */
  readonly invalid: readonly Finding[];
}

/** Um lugar com o provider que o lê. */
interface Shelf extends Place {
  readonly documents: DocumentsProvider;
}

/**
 * As salas como pastas `rooms/<slug>/`, com o `room.md`: o frontmatter (o líder, os agentes e as
 * ligações entre eles), validado, e a missão no corpo. Sem projeto, as da pasta de configuração; com
 * um projeto (o caminho da raiz dele), as da `.verbo` dele, pelo provider com raiz no disco.
 */
export class PlansRepository {
  constructor(
    private readonly documents: DocumentsProvider,
    private readonly disk: DocumentsProvider,
    /** Onde fica a estrutura de um projeto que é uma das pastas de um contexto (sem ele, a dele). */
    private readonly home?: HomeProvider,
  ) {}

  read(slug: string, project?: string): Result<Room, AppError> {
    const plan = this.planOf(slug);
    if (!plan.ok) return plan;
    const shelf = this.shelfOf(project);
    const document = shelf.documents.readMarkdown(`${shelf.base}${plan.value}`);
    if (!document.ok) return document;
    const parsed = roomFrontmatterSchema.safeParse(document.value.data);
    if (!parsed.success)
      return fail({
        code: 'invalid-room',
        message: `${shelf.shown}${plan.value}: ${describeIssues(parsed.error)}`,
      });
    return ok({ ...parsed.data, slug, brief: document.value.body });
  }

  /** A revisão do `room.md` de cada sala da pasta (o que muda quando o arquivo muda). */
  revisions(project?: string): Result<Record<string, string>, AppError> {
    const shelf = this.shelfOf(project);
    const entries = shelf.documents.list(`${shelf.base}${ROOT}`);
    if (!entries.ok) return entries;
    const revisions: Record<string, string> = {};
    for (const entry of entries.value.filter((one) => one.kind === 'folder')) {
      const revision = shelf.documents.revision(`${shelf.base}${ROOT}/${entry.name}/${PLAN}`);
      if (!revision.ok) return revision;
      if (revision.value !== null) revisions[entry.name] = revision.value;
    }
    return ok(revisions);
  }

  list(project?: string): Result<Plans, AppError> {
    const shelf = this.shelfOf(project);
    const entries = shelf.documents.list(`${shelf.base}${ROOT}`);
    if (!entries.ok) return entries;
    const rooms: Room[] = [];
    const invalid: Finding[] = [];
    for (const entry of entries.value) {
      const where =
        entry.kind === 'folder'
          ? `${shelf.shown}${ROOT}/${entry.name}/${PLAN}`
          : `${shelf.shown}${ROOT}/${entry.name}`;
      const room: Result<Room, AppError> =
        entry.kind === 'folder'
          ? this.read(entry.name, project)
          : fail({
              code: 'stray',
              message: `${where}: a pasta rooms só guarda uma pasta por sala.`,
            });
      if (room.ok) rooms.push(room.value);
      else invalid.push({ scope: shelf.scope, path: where, message: room.error.message });
    }
    return ok({ rooms, invalid });
  }

  /**
   * Grava o `room.md`. Com a `revision` de quando a sala foi lida, recusa (`stale-room`) gravar por
   * cima de uma mudança feita depois por outro.
   */
  write(room: Room, project?: string, revision?: string): Result<Room, AppError> {
    const { slug, brief, ...frontmatter } = room;
    const plan = this.planOf(slug);
    if (!plan.ok) return plan;
    const shelf = this.shelfOf(project);
    const path = `${shelf.base}${plan.value}`;
    const current = shelf.documents.revision(path);
    if (!current.ok) return current;
    if (revision !== undefined && current.value !== revision)
      return fail({
        code: 'stale-room',
        message: `${shelf.shown}${plan.value} mudou depois de aberta: abra de novo antes de salvar.`,
      });
    const written = shelf.documents.writeMarkdown(path, { data: frontmatter, body: brief });
    return written.ok ? ok(room) : written;
  }

  remove(slug: string, project?: string): Result<string, AppError> {
    const existing = this.read(slug, project);
    if (!existing.ok) return existing;
    const shelf = this.shelfOf(project);
    const removed = shelf.documents.remove(`${shelf.base}${ROOT}/${slug}`);
    return removed.ok ? ok(slug) : removed;
  }

  /** O caminho do `room.md`, conferido antes de tocar no disco (nada de `../` saindo de `rooms/`). */
  private planOf(slug: string): Result<string, AppError> {
    const checked = slugSchema.safeParse(slug);
    return checked.success
      ? ok(`${ROOT}/${checked.data}/${PLAN}`)
      : fail({ code: 'invalid-slug', message: describeIssues(checked.error) });
  }

  /** Onde ficam as salas do projeto (as de uma pasta de um contexto ficam no principal). */
  private shelfOf(project: string | undefined): Shelf {
    const home = project === undefined ? undefined : this.home?.home(project);
    const place = placeOf(home?.ok === true ? home.value : project);
    return { ...place, documents: place.disk ? this.disk : this.documents };
  }
}
