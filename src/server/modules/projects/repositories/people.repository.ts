import type { AppError } from '../../../../shared/kernel/error';
import { describeIssues } from '../../../../shared/kernel/issues';
import { verboFolderOf } from '../../../../shared/kernel/place';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { slugSchema, type Runtime } from '../../../../shared/schemas/agent.schema';
import { personFileStored } from '../../../../shared/schemas/project.schema';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';
import type { HomeProvider } from '../../../shared/providers/home/home.provider';

/** Na `.verbo` de um projeto: um arquivo por pessoa, versionado com o projeto. */
const FOLDER = 'people';

export type Runtimes = Readonly<Record<string, Runtime>>;

/** Qual conta cada agente usa (o id dela), quando a pessoa tem mais de uma do provedor. */
export type Accounts = Readonly<Record<string, string>>;

/** O arquivo de uma pessoa: os runtimes e as contas que ela escolheu, por agente, e os gatilhos ligados. */
interface Person {
  readonly runtimes: Runtimes;
  readonly accounts: Accounts;
  readonly triggers: readonly string[];
}

/** Tira o agente das escolhas, ou troca a escolha dele (`null` só tira). */
function replaced<T>(
  choices: Readonly<Record<string, T>>,
  agent: string,
  choice: T | null,
): Readonly<Record<string, T>> {
  const others = Object.entries(choices).filter(([slug]) => slug !== agent);
  return Object.fromEntries(choice === null ? others : [...others, [agent, choice]]);
}

/**
 * `.verbo/people/<pessoa>.yaml`: como cada agente do projeto roda para a pessoa e com que conta. Mexe
 * só no arquivo dela, nunca no `agent.md` nem no arquivo de outra pessoa.
 */
export class PeopleRepository {
  constructor(
    private readonly disk: DocumentsProvider,
    /** Onde fica a estrutura de um projeto que é uma das pastas de um contexto (sem ele, a dele). */
    private readonly home?: HomeProvider,
  ) {}

  /** A `.verbo` que guarda o arquivo da pessoa (a do principal, numa pasta de um contexto). */
  private verboOf(project: string): string {
    return verboFolderOf(this.homeOf(project));
  }

  /** Os runtimes da pessoa, por agente (sem arquivo, nenhum). */
  read(project: string, person: string): Result<Runtimes, AppError> {
    const file = this.load(project, person);
    return file.ok ? ok(file.value.runtimes) : file;
  }

  /** As contas que a pessoa escolheu, por agente (sem arquivo, nenhuma). */
  accounts(project: string, person: string): Result<Accounts, AppError> {
    const file = this.load(project, person);
    return file.ok ? ok(file.value.accounts) : file;
  }

  /** Grava como o agente roda para a pessoa, ou volta ao padrão do agente (`null`). */
  choose(
    project: string,
    person: string,
    agent: string,
    runtime: Runtime | null,
  ): Result<Runtimes, AppError> {
    const current = this.load(project, person);
    if (!current.ok) return current;
    const runtimes = replaced(current.value.runtimes, agent, runtime);
    const saved = this.save(project, person, { ...current.value, runtimes });
    return saved.ok ? ok(runtimes) : saved;
  }

  /** Grava a conta que o agente usa para a pessoa, ou desfaz a escolha (`null`). */
  pick(
    project: string,
    person: string,
    agent: string,
    connection: string | null,
  ): Result<Accounts, AppError> {
    const current = this.load(project, person);
    if (!current.ok) return current;
    const accounts = replaced(current.value.accounts, agent, connection);
    const saved = this.save(project, person, { ...current.value, accounts });
    return saved.ok ? ok(accounts) : saved;
  }

  /** Os gatilhos do projeto que disparam na máquina da pessoa (sem arquivo, nenhum). */
  armed(project: string, person: string): Result<readonly string[], AppError> {
    const file = this.load(project, person);
    return file.ok ? ok(file.value.triggers) : file;
  }

  /** Liga (ou desliga) um gatilho do projeto para a pessoa. */
  arm(
    project: string,
    person: string,
    trigger: string,
    on: boolean,
  ): Result<readonly string[], AppError> {
    const current = this.load(project, person);
    if (!current.ok) return current;
    const others = current.value.triggers.filter((slug) => slug !== trigger);
    const triggers = on ? [...others, trigger].toSorted() : others;
    const saved = this.save(project, person, { ...current.value, triggers });
    return saved.ok ? ok(triggers) : saved;
  }

  private load(project: string, person: string): Result<Person, AppError> {
    const path = this.pathOf(person);
    if (!path.ok) return path;
    const data = this.disk.readData(`${this.verboOf(project)}/${path.value}`);
    if (!data.ok)
      return data.error.code === 'not-found'
        ? ok({ runtimes: {}, accounts: {}, triggers: [] })
        : data;
    const file = personFileStored.safeParse(data.value);
    if (!file.success)
      return fail({
        code: 'invalid-person',
        message: `.verbo/${path.value}: ${describeIssues(file.error)}`,
      });
    const { runtimes, accounts = {}, triggers = [] } = file.data;
    return ok({ runtimes, accounts, triggers });
  }

  /** As contas e os gatilhos só entram no arquivo quando há algum. */
  private save(project: string, person: string, file: Person): Result<Person, AppError> {
    const path = this.pathOf(person);
    if (!path.ok) return path;
    const { runtimes, accounts, triggers } = file;
    const written = this.disk.writeData(`${this.verboOf(project)}/${path.value}`, {
      version: 1,
      runtimes,
      ...(Object.keys(accounts).length > 0 && { accounts }),
      ...(triggers.length > 0 && { triggers }),
    });
    return written.ok ? ok(file) : written;
  }

  /** O arquivo da pessoa, conferido antes de tocar no disco (nada de `../` saindo de `people/`). */
  private pathOf(person: string): Result<string, AppError> {
    const checked = slugSchema.safeParse(person);
    return checked.success
      ? ok(`${FOLDER}/${checked.data}.yaml`)
      : fail({ code: 'invalid-person', message: describeIssues(checked.error) });
  }

  /** A raiz cuja `.verbo` guarda a estrutura do projeto: a dele ou, numa pasta de um contexto, a do principal. */
  private homeOf(project: string): string {
    const home = this.home?.home(project);
    return home?.ok === true ? home.value : project;
  }
}
