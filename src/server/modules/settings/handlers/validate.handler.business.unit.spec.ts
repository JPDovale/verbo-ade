import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import { BindingsRepository } from '../../connections/repositories/bindings.repository';
import { RegistryRepository } from '../../connections/repositories/registry.repository';
import { LayoutRepository } from '../repositories/layout.repository';
import { ValidateService } from '../services/validate.service';
import { ValidateHandler } from './validate.handler';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-validate-handler-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function handler(config: string, secret: string): ValidateHandler {
  return new ValidateHandler(
    new ValidateService(
      new LayoutRepository(new FsAdapter(config)),
      new DefinitionsRepository(new FsAdapter(config), new FsAdapter('/')),
      new RegistryRepository(new FsAdapter(secret)),
      new BindingsRepository(new FsAdapter(secret)),
    ),
  );
}

describe('ValidateHandler', () => {
  test('[STVALH-BUS-U01] answers the findings of both folders', async () => {
    const config = root();
    const secret = root();
    mkdirSync(join(config, 'agents'));
    writeFileSync(join(config, 'agents/notes.txt'), '');
    writeFileSync(join(config, 'todo.md'), '');
    writeFileSync(join(secret, 'bindings.yaml'), 'version: 1\nagents:\n  ghost: work\n');
    expect(await handler(config, secret).handle({})).toStrictEqual({
      ok: true,
      value: {
        findings: [
          {
            scope: 'config',
            path: 'todo.md',
            message: 'Não pertence à pasta de configuração (só config/, agents/, rooms/ e chats/).',
          },
          {
            scope: 'config',
            path: 'agents/notes.txt',
            message: 'agents/notes.txt: a pasta agents só guarda uma pasta por agente.',
          },
          {
            scope: 'private',
            path: 'bindings.yaml',
            message: 'O agente ghost não existe (ou não é válido).',
          },
        ],
      },
    });
  });

  test('[STVALH-BUS-U02] empty folders have no findings', async () => {
    expect(await handler(root(), root()).handle({})).toStrictEqual({
      ok: true,
      value: { findings: [] },
    });
  });

  test('[STVALH-BUS-U03] serves the settings:validate operation', () => {
    expect(handler(root(), root()).contract.channel).toBe('settings:validate');
  });
});
