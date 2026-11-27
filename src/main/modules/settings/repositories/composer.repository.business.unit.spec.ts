import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { AppError } from '../../../../shared/kernel/error';
import { fail, type Result } from '../../../../shared/kernel/result';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ComposerRepository } from './composer.repository';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'imago-composer-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** As duas pastas vazias: a de configuração e a privada. */
function empty(): { config: string; secret: string } {
  return { config: root(), secret: root() };
}

/** As duas pastas: a de configuração, com o `config/composer.yaml` dado, e a privada, com o `composer.yaml` dado. */
function folders(choices: string, account = 'version: 1\n'): { config: string; secret: string } {
  const dirs = empty();
  mkdirSync(join(dirs.config, 'config'));
  writeFileSync(join(dirs.config, 'config/composer.yaml'), choices);
  writeFileSync(join(dirs.secret, 'composer.yaml'), account);
  return dirs;
}

function repository(dirs: { config: string; secret: string }): ComposerRepository {
  return new ComposerRepository(new FsAdapter(dirs.config), new FsAdapter(dirs.secret));
}

const locked: AppError = { code: 'unwritable', message: 'Sem permissão para gravar.' };

/** Uma pasta que se deixa ler, mas não aceita escrita. */
class ReadOnlyAdapter extends FsAdapter {
  override writeData(_path: string, _data: unknown): Result<string, AppError> {
    return fail(locked);
  }
}

describe('ComposerRepository', () => {
  test('[STCMPR-BUS-U01] without either file, nothing is chosen', () => {
    expect(repository(empty()).composer()).toStrictEqual({ ok: true, value: {} });
  });

  test('[STCMPR-BUS-U02] joins the choices of the config folder with the account of the private one, without the versions', () => {
    const dirs = folders(
      'version: 1\nmodel: gpt-6.2-sol\neffort: minimal\napprovalPolicy: never\nsandbox: read-only\n',
      'version: 1\naccount: codex-trabalho\n',
    );
    expect(repository(dirs).composer()).toStrictEqual({
      ok: true,
      value: {
        model: 'gpt-6.2-sol',
        effort: 'minimal',
        approvalPolicy: 'never',
        sandbox: 'read-only',
        account: 'codex-trabalho',
      },
    });
  });

  test('[STCMPR-BUS-U03] an invalid file fails, naming it', () => {
    expect(repository(folders('version: 1\neffort: turbo\n')).composer()).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-settings',
        message:
          'config/composer.yaml: effort: Invalid option: expected one of "minimal"|"low"|"medium"|"high"|"xhigh"|"max"',
      },
    });
    expect(
      repository(folders('version: 1\n', 'version: 1\naccount: Conta\n')).composer(),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-settings',
        message: 'composer.yaml: account: Use kebab-case: letras minúsculas, dígitos e hífens.',
      },
    });
  });

  test('[STCMPR-BUS-U04] the account in the config folder is refused: it belongs to the private one', () => {
    expect(
      repository(folders('version: 1\naccount: claude-code-pessoal\n')).composer(),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-settings',
        message: 'config/composer.yaml: (raiz): Unrecognized key: "account"',
      },
    });
  });

  test('[STCMPR-BUS-U05] saves the account in the private folder and the rest in config/composer.yaml', () => {
    const dirs = empty();
    expect(
      repository(dirs).save({
        model: 'claude-opus-5-5',
        effort: 'high',
        account: 'claude-code-pessoal',
        permissionMode: 'plan',
      }),
    ).toStrictEqual({
      ok: true,
      value: {
        model: 'claude-opus-5-5',
        effort: 'high',
        account: 'claude-code-pessoal',
        permissionMode: 'plan',
      },
    });
    expect(readFileSync(join(dirs.config, 'config/composer.yaml'), 'utf8')).toBe(
      'version: 1\nmodel: claude-opus-5-5\neffort: high\npermissionMode: plan\n',
    );
    expect(readFileSync(join(dirs.secret, 'composer.yaml'), 'utf8')).toBe(
      'version: 1\naccount: claude-code-pessoal\n',
    );
  });

  test('[STCMPR-BUS-U06] without an account, the private file keeps only the version; a folder that cannot be written is the failure', () => {
    const dirs = folders('version: 1\n', 'version: 1\naccount: velha\n');
    expect(repository(dirs).save({ effort: 'low' })).toStrictEqual({
      ok: true,
      value: { effort: 'low' },
    });
    expect(readFileSync(join(dirs.secret, 'composer.yaml'), 'utf8')).toBe('version: 1\n');
    const locked1 = new ComposerRepository(
      new ReadOnlyAdapter(dirs.config),
      new FsAdapter(dirs.secret),
    );
    expect(locked1.save({ effort: 'max' })).toStrictEqual({ ok: false, error: locked });
    const locked2 = new ComposerRepository(
      new FsAdapter(dirs.config),
      new ReadOnlyAdapter(dirs.secret),
    );
    expect(locked2.save({ effort: 'max', account: 'nova' })).toStrictEqual({
      ok: false,
      error: locked,
    });
    expect(readFileSync(join(dirs.secret, 'composer.yaml'), 'utf8')).toBe('version: 1\n');
  });
});
