import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { DefinitionsRepository } from '../repositories/definitions.repository';
import { SaveService } from '../services/save.service';
import { SaveHandler } from './save.handler';
import { ScriptedMock } from '../../../shared/providers/harness/mocks/scripted.mock';
import { RuntimeService } from '../../connections/services/runtime.service';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-agents-save-validation-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function handler(dir: string): SaveHandler {
  return new SaveHandler(
    new SaveService(
      new DefinitionsRepository(new FsAdapter(dir), new FsAdapter('/')),
      new RuntimeService(new ScriptedMock(), new ScriptedMock({ harness: 'codex' })),
    ),
  );
}

const writer = {
  name: 'Escritor',
  runtime: {
    provider: 'codex',
    model: 'gpt-5',
    reasoningEffort: 'low',
    approvalPolicy: 'never',
    sandbox: 'read-only',
  },
  slug: 'writer',
  systemPrompt: 'Escreva.',
};

describe('SaveHandler (validation)', () => {
  test('[AGSAVH-VAL-U01] refuses fields the agent does not know, and writes nothing', async () => {
    const dir = root();
    expect(await dispatch(handler(dir), { ...writer, color: 'red' })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "color"' },
    });
    expect(existsSync(join(dir, 'agents'))).toBe(false);
  });

  test('[AGSAVH-VAL-U02] refuses fields of another provider in the runtime', async () => {
    expect(
      await dispatch(handler(root()), {
        ...writer,
        runtime: { ...writer.runtime, permissionMode: 'plan' },
      }),
    ).toStrictEqual({
      ok: false,
      error: { code: 'runtime-invalid', message: 'permissionMode não é uma escolha do Codex.' },
    });
  });

  test('[AGSAVH-VAL-U03] refuses a provider no registered harness declares, and a runtime without a model', async () => {
    expect(
      await dispatch(handler(root()), { ...writer, runtime: { provider: 'gemini', model: 'g' } }),
    ).toStrictEqual({
      ok: false,
      error: { code: 'runtime-invalid', message: 'Nenhum harness registrado tem o id gemini.' },
    });
    expect(
      await dispatch(handler(root()), { ...writer, runtime: { provider: 'gemini' } }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'runtime.model: Invalid input: expected string, received undefined',
      },
    });
  });

  test('[AGSAVH-VAL-U04] refuses a slug that is not kebab-case', async () => {
    const dir = root();
    expect(await dispatch(handler(dir), { ...writer, slug: '../../escape' })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'slug: Use kebab-case: letras minúsculas, dígitos e hífens.',
      },
    });
    expect(existsSync(join(dir, 'agents'))).toBe(false);
  });

  test('[AGSAVH-VAL-U05] refuses an agent without a name or a system prompt', async () => {
    expect(
      await dispatch(handler(root()), { runtime: writer.runtime, slug: 'writer', name: '' }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message:
          'name: Too small: expected string to have >=1 characters; systemPrompt: Invalid input: expected string, received undefined',
      },
    });
  });

  test('[AGSAVH-VAL-U06] refuses a codename outside the star catalogue, and an unknown star shape', async () => {
    const dir = root();
    expect(await dispatch(handler(dir), { ...writer, codename: 'Krypton' })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: 'codename: Use um nome do catálogo de estrelas.' },
    });
    expect(
      await dispatch(handler(dir), {
        ...writer,
        codename: 'Vega',
        avatar: { shape: 'moon', color: 'amber' },
      }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message:
          'avatar.shape: Invalid option: expected one of "classic"|"chubby"|"pointy"|"sparkle"|"twinkle"|"hexa"|"hepta"|"burst"|"sun"|"flower"',
      },
    });
    expect(existsSync(join(dir, 'agents'))).toBe(false);
  });
});
