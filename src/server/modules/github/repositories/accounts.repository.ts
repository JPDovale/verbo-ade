import type { AppError } from '../../../../shared/kernel/error';
import { describeIssues } from '../../../../shared/kernel/issues';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { githubFileSchema, type GithubAccount } from '../../../../shared/schemas/github.schema';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';

/** Na pasta privada: as contas do GitHub desta máquina. */
const FILE = 'github.yaml';

/** A pasta de cada conta, onde o `gh` guarda o login dela (o `GH_CONFIG_DIR`). */
const HOMES = 'github';

/**
 * As contas do GitHub desta máquina, na pasta privada: o `github.yaml`, já validado, e a pasta de
 * cada conta (`github/<id>/`), que só o `gh` dela lê.
 */
export class AccountsRepository {
  constructor(private readonly documents: DocumentsProvider) {}

  all(): Result<readonly GithubAccount[], AppError> {
    const data = this.documents.readData(FILE);
    if (!data.ok) return data.error.code === 'not-found' ? ok([]) : data;
    const file = githubFileSchema.safeParse(data.value);
    if (!file.success)
      return fail({ code: 'invalid-github', message: `${FILE}: ${describeIssues(file.error)}` });
    return ok(file.data.accounts);
  }

  /** A conta, se ela já está registrada (`null`: uma conta nova, ainda sem login). */
  find(id: string): Result<GithubAccount | null, AppError> {
    const all = this.all();
    if (!all.ok) return all;
    return ok(all.value.find((account) => account.id === id) ?? null);
  }

  /** Grava a conta (no lugar da de mesmo id, ou no fim). */
  put(account: GithubAccount): Result<GithubAccount, AppError> {
    const all = this.all();
    if (!all.ok) return all;
    const known = all.value.some((other) => other.id === account.id);
    const accounts = known
      ? all.value.map((other) => (other.id === account.id ? account : other))
      : [...all.value, account];
    const written = this.documents.writeData(FILE, { version: 1, accounts });
    return written.ok ? ok(account) : written;
  }

  remove(id: string): Result<string, AppError> {
    const all = this.all();
    if (!all.ok) return all;
    const accounts = all.value.filter((account) => account.id !== id);
    const written = this.documents.writeData(FILE, { version: 1, accounts });
    return written.ok ? ok(id) : written;
  }

  /** A pasta da conta (criada, se ainda não existe). */
  home(id: string): Result<string, AppError> {
    return this.documents.prepare(`${HOMES}/${id}`);
  }

  /** Apaga a pasta da conta, com o login que o `gh` guardou nela. */
  discard(id: string): Result<string, AppError> {
    return this.documents.remove(`${HOMES}/${id}`);
  }
}
