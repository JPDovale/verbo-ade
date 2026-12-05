import type { AppError } from '../../../../shared/kernel/error';
import { describeIssues } from '../../../../shared/kernel/issues';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import {
  type CodeHostAccount,
  codeHostFileStored,
} from '../../../../shared/schemas/code-host.schema';
import type { CodeHostProvider } from '../../../shared/providers/code-host/code-host.provider';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';

/**
 * As contas da hospedagem do código desta máquina, na pasta privada, pelo id que o adapter dela
 * declara: o `<hospedagem>.yaml`, já validado, e a pasta de cada conta (`<hospedagem>/<id>/`), onde
 * só a ferramenta da hospedagem guarda o login dela.
 */
export class AccountsRepository {
  /** O id da hospedagem: o nome do arquivo das contas e da pasta delas. */
  private readonly host: string;
  /** Na pasta privada: as contas da hospedagem desta máquina. */
  private readonly file: string;

  constructor(
    private readonly documents: DocumentsProvider,
    code: CodeHostProvider,
  ) {
    this.host = code.descriptor.id;
    this.file = `${this.host}.yaml`;
  }

  all(): Result<readonly CodeHostAccount[], AppError> {
    const data = this.documents.readData(this.file);
    if (!data.ok) return data.error.code === 'not-found' ? ok([]) : data;
    const file = codeHostFileStored.safeParse(data.value);
    if (!file.success)
      return fail({
        code: 'invalid-code-host',
        message: `${this.file}: ${describeIssues(file.error)}`,
      });
    return ok(file.data.accounts);
  }

  /** A conta, se ela já está registrada (`null`: uma conta nova, ainda sem login). */
  find(id: string): Result<CodeHostAccount | null, AppError> {
    const all = this.all();
    if (!all.ok) return all;
    return ok(all.value.find((account) => account.id === id) ?? null);
  }

  /** Grava a conta (no lugar da de mesmo id, ou no fim). */
  put(account: CodeHostAccount): Result<CodeHostAccount, AppError> {
    const all = this.all();
    if (!all.ok) return all;
    const known = all.value.some((other) => other.id === account.id);
    const accounts = known
      ? all.value.map((other) => (other.id === account.id ? account : other))
      : [...all.value, account];
    const written = this.documents.writeData(this.file, { version: 1, accounts });
    return written.ok ? ok(account) : written;
  }

  remove(id: string): Result<string, AppError> {
    const all = this.all();
    if (!all.ok) return all;
    const accounts = all.value.filter((account) => account.id !== id);
    const written = this.documents.writeData(this.file, { version: 1, accounts });
    return written.ok ? ok(id) : written;
  }

  /** A pasta da conta (criada, se ainda não existe). */
  home(id: string): Result<string, AppError> {
    return this.documents.prepare(`${this.host}/${id}`);
  }

  /** Apaga a pasta da conta, com o login que a ferramenta da hospedagem guardou nela. */
  discard(id: string): Result<string, AppError> {
    return this.documents.remove(`${this.host}/${id}`);
  }
}
