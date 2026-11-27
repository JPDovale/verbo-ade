import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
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
  const dir = mkdtempSync(join(tmpdir(), 'verbo-validate-validation-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function handler(): ValidateHandler {
  const config = root();
  const secret = root();
  return new ValidateHandler(
    new ValidateService(
      new LayoutRepository(new FsAdapter(config)),
      new DefinitionsRepository(new FsAdapter(config), new FsAdapter('/')),
      new RegistryRepository(new FsAdapter(secret)),
      new BindingsRepository(new FsAdapter(secret)),
    ),
  );
}

describe('ValidateHandler (validation)', () => {
  test('[STVALH-VAL-U01] refuses an input with fields the contract does not know', async () => {
    expect(await dispatch(handler(), { fix: true })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "fix"' },
    });
  });

  test('[STVALH-VAL-U02] refuses a missing input', async () => {
    expect(await dispatch(handler(), null)).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: '(raiz): Invalid input: expected object, received null',
      },
    });
  });

  test('[STVALH-VAL-U03] refuses an input that is not an object', async () => {
    expect(await dispatch(handler(), 'all')).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: '(raiz): Invalid input: expected object, received string',
      },
    });
  });
});
