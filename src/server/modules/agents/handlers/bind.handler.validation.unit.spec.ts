import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { DefinitionsRepository } from '../repositories/definitions.repository';
import { BindingsRepository } from '../../connections/repositories/bindings.repository';
import { RegistryRepository } from '../../connections/repositories/registry.repository';
import { BindService } from '../services/bind.service';
import { BindHandler } from './bind.handler';

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-handler-'));
  dirs.push(dir);
  return dir;
}

/** O agente `autor` (Codex) e as contas `codex-trabalho` e `claude-code-casa`. */
function machine(): { handler: BindHandler; bindings: BindingsRepository } {
  const dir = tempDir();
  const definitions = new DefinitionsRepository(
    new FsAdapter(join(dir, 'config')),
    new FsAdapter('/'),
  );
  definitions.write({
    slug: 'autor',
    name: 'Autor',
    description: 'Escreve.',
    runtime: {
      provider: 'codex',
      model: 'gpt-5',
      reasoningEffort: 'medium',
      approvalPolicy: 'never',
      sandbox: 'read-only',
    },
    systemPrompt: 'Escreva.',
  });
  const documents = new FsAdapter(join(dir, 'private'));
  const registry = new RegistryRepository(documents);
  registry.add({ id: 'codex-trabalho', provider: 'codex', label: 'Trabalho', auth: 'api-key' });
  registry.add({
    id: 'claude-code-casa',
    provider: 'claude-code',
    label: 'Casa',
    auth: 'subscription',
  });
  const bindings = new BindingsRepository(documents);
  return { handler: new BindHandler(new BindService(definitions, registry, bindings)), bindings };
}

describe('BindHandler (validation)', () => {
  test('[CNBINH-VAL-U01] refuses an input without the connection (null unbinds, absence does not)', async () => {
    expect(await dispatch(machine().handler, { agent: 'autor' })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'connection: Invalid input: expected string, received undefined',
      },
    });
  });

  test('[CNBINH-VAL-U02] refuses an agent that is not kebab-case', async () => {
    expect(await dispatch(machine().handler, { agent: 'Autor', connection: null })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'agent: Use kebab-case: letras minúsculas, dígitos e hífens.',
      },
    });
  });

  test('[CNBINH-VAL-U03] refuses a connection that is not kebab-case', async () => {
    expect(
      await dispatch(machine().handler, { agent: 'autor', connection: 'codex trabalho' }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'connection: Use kebab-case: letras minúsculas, dígitos e hífens.',
      },
    });
  });

  test('[CNBINH-VAL-U04] refuses an input with fields the contract does not know', async () => {
    expect(
      await dispatch(machine().handler, { agent: 'autor', connection: null, provider: 'codex' }),
    ).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "provider"' },
    });
  });
});
