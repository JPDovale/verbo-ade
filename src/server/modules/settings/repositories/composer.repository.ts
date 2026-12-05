import type { AppError } from '../../../../shared/kernel/error';
import { describeIssues } from '../../../../shared/kernel/issues';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { StoredFile } from '../../../../shared/kernel/stored';
import {
  accountFileStored,
  composerFileStored,
  type Composer,
} from '../../../../shared/schemas/settings.schema';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';

/** As escolhas portáteis, na pasta de configuração. */
const CHOICES = 'config/composer.yaml';

/** A conta escolhida, na pasta privada (cada máquina tem as suas contas). */
const ACCOUNT = 'composer.yaml';

/** Os dados de um arquivo, migrados e validados (sem arquivo, um vazio, só com a versão). */
function readFile<T>(
  documents: DocumentsProvider,
  path: string,
  stored: StoredFile<T>,
): Result<T, AppError> {
  const data = documents.readData(path);
  if (!data.ok && data.error.code !== 'not-found') return data;
  const file = stored.safeParse(data.ok ? data.value : { version: stored.version });
  if (!file.success)
    return fail({ code: 'invalid-settings', message: `${path}: ${describeIssues(file.error)}` });
  return ok(file.data);
}

/**
 * As últimas escolhas da caixa de mensagem de um chat: o modelo, o esforço e as aprovações em
 * `config/composer.yaml` (versionável), e a conta em `composer.yaml`, na pasta privada.
 */
export class ComposerRepository {
  constructor(
    private readonly config: DocumentsProvider,
    private readonly secret: DocumentsProvider,
  ) {}

  /** As escolhas guardadas (sem nenhum arquivo, nenhuma). */
  composer(): Result<Composer, AppError> {
    const choices = readFile(this.config, CHOICES, composerFileStored);
    if (!choices.ok) return choices;
    const account = readFile(this.secret, ACCOUNT, accountFileStored);
    if (!account.ok) return account;
    const { version: _choices, ...chosen } = choices.value;
    const { version: _account, ...linked } = account.value;
    return ok({ ...chosen, ...linked });
  }

  /** Grava as escolhas inteiras: a conta na pasta privada, o resto na de configuração. */
  save(composer: Composer): Result<Composer, AppError> {
    const { account, ...choices } = composer;
    const written = this.config.writeData(CHOICES, { version: 1, ...choices });
    if (!written.ok) return written;
    const linked = this.secret.writeData(ACCOUNT, {
      version: 1,
      ...(account === undefined ? {} : { account }),
    });
    return linked.ok ? ok(composer) : linked;
  }
}
