import type { AppError } from '../../../../shared/kernel/error';
import { describeIssues } from '../../../../shared/kernel/issues';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { slugify } from '../../../../shared/kernel/slug';
import {
  type Approval,
  type ApprovalsFile,
  approvalsFileStored,
  approvalsViewStored,
} from '../../../../shared/schemas/approval.schema';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';

/** Na pasta privada: as aprovações das pessoas desta máquina (fora do git). */
const FILE = 'approvals.json';
/** Na pasta privada: a cópia que os evals de cada branch leem (refeita a cada leitura). */
const VIEWS = 'approvals';

type Branches = ApprovalsFile['branches'];

/** A chave de uma branch no arquivo: a branch e a pasta do projeto. */
function keyOf(project: string, branch: string): string {
  return `${branch}@${project}`;
}

/** Os itens aprovados, sem repetição, na ordem em que foram aprovados. */
function itemsOf(approvals: readonly Approval[]): string[] {
  return [...new Set(approvals.flatMap((approval) => approval.items))];
}

/**
 * `approvals.json` da pasta privada: as aprovações que as pessoas deram, por branch de projeto. Só o
 * servidor escreve aqui, quando a pessoa confirma um pedido no chat; o que os evals leem é uma cópia
 * (`approvals/<projeto>-<branch>.json`), refeita antes de cada um rodar: mexer nela não aprova nada.
 */
export class GrantsRepository {
  constructor(private readonly documents: DocumentsProvider) {}

  /** As aprovações da branch, a mais antiga primeiro (nenhuma, se ninguém aprovou nada nela). */
  list(project: string, branch: string): Result<readonly Approval[], AppError> {
    const branches = this.load();
    return branches.ok ? ok(branches.value[keyOf(project, branch)] ?? []) : branches;
  }

  /** Guarda uma aprovação da branch, depois das que ela já tem: devolve todas. */
  add(project: string, branch: string, approval: Approval): Result<readonly Approval[], AppError> {
    const branches = this.load();
    if (!branches.ok) return branches;
    const key = keyOf(project, branch);
    const approvals = [...(branches.value[key] ?? []), approval];
    const saved = this.documents.writeData(FILE, {
      version: 1,
      branches: { ...branches.value, [key]: approvals },
    });
    return saved.ok ? ok(approvals) : saved;
  }

  /**
   * Refaz a cópia que os evals da branch leem e devolve o caminho absoluto dela; `null` quando a branch
   * não tem aprovações (não há o que ler).
   */
  publish(project: string, branch: string): Result<string | null, AppError> {
    const approvals = this.list(project, branch);
    if (!approvals.ok) return approvals;
    if (approvals.value.length === 0) return ok(null);
    // A cópia segue o schema da versão que os evals leem: uma que não valesse nem é gravada.
    const view = approvalsViewStored.schema.safeParse({
      version: approvalsViewStored.version,
      project,
      branch,
      items: itemsOf(approvals.value),
      approvals: [...approvals.value],
    });
    if (!view.success)
      return fail({
        code: 'invalid-approvals',
        message: `${VIEWS}: ${describeIssues(view.error)}`,
      });
    const name = slugify(`${project}-${branch}`) || 'branch';
    const folder = this.documents.prepare(VIEWS);
    if (!folder.ok) return folder;
    const written = this.documents.writeData(`${VIEWS}/${name}.json`, view.data);
    return written.ok ? ok(`${folder.value}/${name}.json`) : written;
  }

  private load(): Result<Branches, AppError> {
    const data = this.documents.readData(FILE);
    if (!data.ok) return data.error.code === 'not-found' ? ok({}) : data;
    const file = approvalsFileStored.safeParse(data.value);
    if (!file.success)
      return fail({ code: 'invalid-approvals', message: `${FILE}: ${describeIssues(file.error)}` });
    return ok(file.data.branches);
  }
}
