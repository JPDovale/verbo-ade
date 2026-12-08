import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { settingsContract } from '../../../../shared/contracts/settings.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import { BindingsRepository } from '../../connections/repositories/bindings.repository';
import { RegistryRepository } from '../../connections/repositories/registry.repository';
import { LayoutRepository } from '../repositories/layout.repository';
import { ValidateService } from '../services/validate.service';
import { ValidateHandler } from './validate.handler';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-validate-contract-'));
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

describe('ValidateHandler (contract)', () => {
  test('[STVALH-CTR-U01] serves the validate operation of the settings contract', () => {
    expect(handler(root(), root()).contract).toBe(settingsContract.validate);
  });

  test('[STVALH-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    const config = root();
    const secret = root();
    mkdirSync(join(config, 'config'));
    writeFileSync(join(config, 'config/appearance.yaml'), 'version: 1\ntheme: Não\n');
    writeFileSync(join(secret, 'connections.yaml'), 'version: 1\nconnections: {}\n');
    expect(await dispatch(handler(config, secret), {})).toStrictEqual({
      ok: true,
      value: {
        findings: [
          {
            scope: 'config',
            path: 'config/appearance.yaml',
            message:
              'config/appearance.yaml: theme: Use kebab-case: letras minúsculas, dígitos e hífens.',
          },
          {
            scope: 'private',
            path: 'connections.yaml',
            message:
              'connections.yaml: connections: Invalid input: expected array, received object',
          },
        ],
      },
    });
  });
});
