import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ComposerRepository } from '../repositories/composer.repository';
import { RememberService } from '../services/remember.service';
import { RememberHandler } from './remember.handler';
import { ScriptedMock as HarnessMock } from '../../../shared/providers/harness/mocks/scripted.mock';
import { RuntimeService } from '../../connections/services/runtime.service';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-remember-handler-'));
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

describe('RememberHandler', () => {
  test('[STREMH-BUS-U01] saves the choices through the service and answers them', async () => {
    const config = configured();
    expect(
      await handler(config).handle({ composer: { model: 'claude-sonnet-5-5', effort: 'low' } }),
    ).toStrictEqual({ ok: true, value: { model: 'claude-sonnet-5-5', effort: 'low' } });
    expect(readFileSync(join(config, 'config/composer.yaml'), 'utf8')).toBe(
      'version: 1\nmodel: claude-sonnet-5-5\neffort: low\n',
    );
  });

  test('[STREMH-BUS-U02] a failure of the service is the answer', async () => {
    const config = root();
    writeFileSync(join(config, 'config'), 'um arquivo no lugar da pasta');
    const answer = await handler(config).handle({ composer: { effort: 'low' } });
    expect(answer.ok).toBe(false);
    expect(readFileSync(join(config, 'config'), 'utf8')).toBe('um arquivo no lugar da pasta');
  });
});
