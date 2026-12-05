import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ComposerRepository } from '../repositories/composer.repository';
import { RememberService } from '../services/remember.service';
import { RememberHandler } from './remember.handler';
import { ScriptedMock as HarnessMock } from '../../../shared/providers/harness/mocks/scripted.mock';
import { RuntimeService } from '../../connections/services/runtime.service';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-remember-validation-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Uma pasta de configuração com o `config/composer.yaml` dado (sem texto, um só com a versão). */
function configured(text = 'version: 1\n'): string {
  const dir = root();
  mkdirSync(join(dir, 'config'));
  writeFileSync(join(dir, 'config/composer.yaml'), text);
  return dir;
}

function repository(config: string): ComposerRepository {
  return new ComposerRepository(new FsAdapter(config), new FsAdapter(root()));
}

function handler(config: string): RememberHandler {
  return new RememberHandler(
    new RememberService(
      repository(config),
      new RuntimeService(new HarnessMock(), new HarnessMock({ harness: 'codex' })),
    ),
  );
}

describe('RememberHandler (validation)', () => {
  test('[STREMH-VAL-U01] refuses an effort no provider knows', async () => {
    expect(await dispatch(handler(configured()), { composer: { effort: 'turbo' } })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-composer',
        message: 'O esforço turbo não é de nenhum harness registrado.',
      },
    });
  });

  test('[STREMH-VAL-U02] refuses an input without the choices', async () => {
    expect(await dispatch(handler(configured()), {})).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'composer: Invalid input: expected object, received undefined',
      },
    });
  });

  test('[STREMH-VAL-U03] refuses choices the contract does not know', async () => {
    expect(await dispatch(handler(configured()), { composer: { theme: 'escuro' } })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-composer',
        message: 'theme não é uma escolha de nenhum harness registrado.',
      },
    });
  });
});
