import type { AppError } from '../../../../shared/kernel/error';
import { describeIssues } from '../../../../shared/kernel/issues';
import { verboFolderOf } from '../../../../shared/kernel/place';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { slugSchema } from '../../../../shared/schemas/agent.schema';
import {
  triggerFileSchema,
  type BrokenTrigger,
  type TriggerFile,
} from '../../../../shared/schemas/trigger.schema';
import { triggersEvents } from '../../../../shared/contracts/triggers.contract';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';
import type { TransportProvider } from '../../../shared/providers/transport/transport.provider';
import type { HomeProvider } from '../../../shared/providers/home/home.provider';

/** Na `.verbo` de um projeto: um arquivo por gatilho, versionado com o projeto. */
const FOLDER = 'triggers';
const EXTENSION = '.yaml';

/** Um gatilho lido da pasta: o slug (o nome do arquivo) e o que o arquivo diz. */
export type Found = TriggerFile & { readonly slug: string };

/** Os gatilhos de um projeto que se leem e os arquivos com problema. */
export interface Folder {
  readonly triggers: readonly Found[];
  readonly invalid: readonly BrokenTrigger[];
}

/**
 * `.verbo/triggers/<slug>.yaml`: os gatilhos de um projeto, pelo provider com raiz no disco. Um
 * arquivo que não se lê não derruba os outros: ele volta como um problema.
 */
export class FilesRepository {
  /** Com o transporte, cada gravação é avisada aos clientes (`triggers:changed`). */
  constructor(
    private readonly disk: DocumentsProvider,
    private readonly transport?: TransportProvider,
    /** Onde fica a estrutura de um projeto que é uma das pastas de um contexto (sem ele, a dele). */
    private readonly home?: HomeProvider,
  ) {}

  /** A `.verbo` que guarda os gatilhos do projeto (a do principal, numa pasta de um contexto). */
  private verboOf(project: string): string {
    return verboFolderOf(this.homeOf(project));
  }

  list(project: string): Result<Folder, AppError> {
    const entries = this.disk.list(`${this.verboOf(project)}/${FOLDER}`);
    if (!entries.ok) return entries;
    const triggers: Found[] = [];
    const invalid: BrokenTrigger[] = [];
    const files = entries.value.filter(
      (entry) => entry.kind === 'file' && entry.name.endsWith(EXTENSION),
    );
    for (const { name } of files.toSorted((a, b) => a.name.localeCompare(b.name))) {
      const slug = name.slice(0, -EXTENSION.length);
      const read = this.read(project, slug);
      if (read.ok) triggers.push({ slug, ...read.value });
      else invalid.push({ project, path: `.verbo/${FOLDER}/${name}`, message: read.error.message });
    }
    return ok({ triggers, invalid });
  }

  /** O gatilho (`not-found` quando o arquivo não existe). */
  read(project: string, slug: string): Result<TriggerFile, AppError> {
    const path = this.pathOf(slug);
    if (!path.ok) return path;
    const data = this.disk.readData(`${this.verboOf(project)}/${path.value}`);
    if (!data.ok) return data;
    const file = triggerFileSchema.safeParse(data.value);
    if (!file.success)
      return fail({
        code: 'invalid-trigger',
        message: `.verbo/${path.value}: ${describeIssues(file.error)}`,
      });
    return ok(file.data);
  }

  write(project: string, slug: string, file: TriggerFile): Result<TriggerFile, AppError> {
    const path = this.pathOf(slug);
    if (!path.ok) return path;
    const written = this.disk.writeData(`${this.verboOf(project)}/${path.value}`, file);
    if (!written.ok) return written;
    this.transport?.publish(triggersEvents.changed, { project }, project);
    return ok(file);
  }

  remove(project: string, slug: string): Result<string, AppError> {
    const path = this.pathOf(slug);
    if (!path.ok) return path;
    const removed = this.disk.remove(`${this.verboOf(project)}/${path.value}`);
    if (removed.ok) this.transport?.publish(triggersEvents.changed, { project }, project);
    return removed;
  }

  /** O arquivo do gatilho, conferido antes de tocar no disco (nada de `../` saindo de `triggers/`). */
  private pathOf(slug: string): Result<string, AppError> {
    const checked = slugSchema.safeParse(slug);
    return checked.success
      ? ok(`${FOLDER}/${checked.data}${EXTENSION}`)
      : fail({ code: 'invalid-trigger', message: describeIssues(checked.error) });
  }

  /** A raiz cuja `.verbo` guarda a estrutura do projeto: a dele ou, numa pasta de um contexto, a do principal. */
  private homeOf(project: string): string {
    const home = this.home?.home(project);
    return home?.ok === true ? home.value : project;
  }
}
