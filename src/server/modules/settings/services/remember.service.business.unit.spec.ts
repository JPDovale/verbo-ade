import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { AppError } from '../../../../shared/kernel/error';
import { fail, type Result } from '../../../../shared/kernel/result';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ComposerRepository } from '../repositories/composer.repository';
import { RememberService } from './remember.service';
import { ScriptedMock as HarnessMock } from '../../../shared/providers/harness/mocks/scripted.mock';
import { RuntimeService } from '../../connections/services/runtime.service';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-remember-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const locked: AppError = { code: 'unwritable', message: 'Sem permissão para gravar.' };

/** Uma pasta que se deixa ler, mas não aceita escrita. */
class ReadOnlyAdapter extends FsAdapter {
  override writeData(_path: string, _data: unknown): Result<string, AppError> {
    return fail(locked);
  }
}

describe('RememberService', () => {
  test('[STREMS-BUS-U01] replaces the saved choices with the given ones, whole', () => {
    const config = root();
    mkdirSync(join(config, 'config'));
    writeFileSync(
      join(config, 'config/composer.yaml'),
      'version: 1\nmodel: velho\nsandbox: read-only\n',
    );
    const remember = new RememberService(
      new ComposerRepository(new FsAdapter(config), new FsAdapter(root())),
      new RuntimeService(new HarnessMock(), new HarnessMock({ harness: 'codex' })),
    );
    expect(remember.execute({ model: 'gpt-6-luna', effort: 'xhigh' })).toStrictEqual({
      ok: true,
      value: { model: 'gpt-6-luna', effort: 'xhigh' },
    });
    expect(readFileSync(join(config, 'config/composer.yaml'), 'utf8')).toBe(
      'version: 1\nmodel: gpt-6-luna\neffort: xhigh\n',
    );
  });

  test('[STREMS-BUS-U02] a folder that cannot be written is the failure', () => {
    const remember = new RememberService(
      new ComposerRepository(new ReadOnlyAdapter(root()), new FsAdapter(root())),
      new RuntimeService(new HarnessMock(), new HarnessMock({ harness: 'codex' })),
    );
    expect(remember.execute({ effort: 'low' })).toStrictEqual({ ok: false, error: locked });
  });

  test('[STREMS-BUS-U03] an effort or an approval no registered harness has is refused, and nothing is written', () => {
    const config = root();
    const remember = new RememberService(
      new ComposerRepository(new FsAdapter(config), new FsAdapter(root())),
      new RuntimeService(new HarnessMock(), new HarnessMock({ harness: 'codex' })),
    );
    expect(remember.execute({ sandbox: 'everything' })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-composer', message: 'everything não é uma opção de sandbox.' },
    });
    expect(remember.execute({ networkAccess: 'on' })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-composer',
        message: 'networkAccess não é uma escolha de nenhum harness registrado.',
      },
    });
    const file = join(config, 'config/composer.yaml');
    expect(() => readFileSync(file, 'utf8')).toThrow(
      `ENOENT: no such file or directory, open '${file}'`,
    );
  });
});
