import type { AppError } from '../../../../shared/kernel/error';
import { describeIssues } from '../../../../shared/kernel/issues';
import { verboFolderOf } from '../../../../shared/kernel/place';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { slugSchema, type Runtime } from '../../../../shared/schemas/agent.schema';
import { personFileSchema } from '../../../../shared/schemas/project.schema';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';

/** Na `.verbo` de um projeto: um arquivo por pessoa, versionado com o projeto. */
const FOLDER = 'people';

export type Runtimes = Readonly<Record<string, Runtime>>;

/**
 * `.verbo/people/<pessoa>.yaml`: como cada agente do projeto roda para a pessoa. Mexe só no arquivo
 * dela, nunca no `agent.md` nem no arquivo de outra pessoa.
 */
export class PeopleRepository {
  constructor(private readonly disk: DocumentsProvider) {}

  /** Os runtimes da pessoa, por agente (sem arquivo, nenhum). */
  read(project: string, person: string): Result<Runtimes, AppError> {
    const path = this.pathOf(person);
    if (!path.ok) return path;
    const data = this.disk.readData(`${verboFolderOf(project)}/${path.value}`);
    if (!data.ok) return data.error.code === 'not-found' ? ok({}) : data;
    const file = personFileSchema.safeParse(data.value);
    if (!file.success)
      return fail({
        code: 'invalid-person',
        message: `.verbo/${path.value}: ${describeIssues(file.error)}`,
      });
    return ok(file.data.runtimes);
  }

  /** Grava como o agente roda para a pessoa, ou volta ao padrão do agente (`null`). */
  choose(
    project: string,
    person: string,
    agent: string,
    runtime: Runtime | null,
  ): Result<Runtimes, AppError> {
    const current = this.read(project, person);
    if (!current.ok) return current;
    const others = Object.entries(current.value).filter(([slug]) => slug !== agent);
    const runtimes: Runtimes = Object.fromEntries(
      runtime === null ? others : [...others, [agent, runtime]],
    );
    const path = this.pathOf(person);
    if (!path.ok) return path;
    const written = this.disk.writeData(`${verboFolderOf(project)}/${path.value}`, {
      version: 1,
      runtimes,
    });
    return written.ok ? ok(runtimes) : written;
  }

  /** O arquivo da pessoa, conferido antes de tocar no disco (nada de `../` saindo de `people/`). */
  private pathOf(person: string): Result<string, AppError> {
    const checked = slugSchema.safeParse(person);
    return checked.success
      ? ok(`${FOLDER}/${checked.data}.yaml`)
      : fail({ code: 'invalid-person', message: describeIssues(checked.error) });
  }
}
