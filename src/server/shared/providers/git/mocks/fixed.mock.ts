import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { GitProvider } from '../git.provider';

/**
 * Um git que conhece os repositórios dados (a pasta é a raiz, ou fica dentro dela) e diz sempre o
 * mesmo autor; uma pasta fora deles não é um repositório.
 */
export class FixedMock extends GitProvider {
  constructor(
    private readonly repositories: readonly string[],
    private readonly name: string | null = 'Ana Souza',
  ) {
    super();
  }

  override root(folder: string): Result<string, AppError> {
    const found = this.repositories.find(
      (repository) => folder === repository || folder.startsWith(`${repository}/`),
    );
    return found === undefined
      ? fail({ code: 'not-a-repository', message: `${folder} não está num repositório git.` })
      : ok(found);
  }

  override author(): Result<string | null, AppError> {
    return ok(this.name);
  }
}
