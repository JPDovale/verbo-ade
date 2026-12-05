import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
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

describe('BindHandler', () => {
  test('[CNBINH-BUS-U01] answers the binding the service saves', async () => {
    const { handler, bindings } = machine();
    expect(await handler.handle({ agent: 'autor', connection: 'codex-trabalho' })).toStrictEqual({
      ok: true,
      value: { agent: 'autor', connection: 'codex-trabalho' },
    });
    expect(bindings.all()).toStrictEqual({ ok: true, value: { autor: 'codex-trabalho' } });
  });

  test('[CNBINH-BUS-U02] null undoes the binding', async () => {
    const { handler, bindings } = machine();
    await handler.handle({ agent: 'autor', connection: 'codex-trabalho' });
    expect(await handler.handle({ agent: 'autor', connection: null })).toStrictEqual({
      ok: true,
      value: { agent: 'autor', connection: null },
    });
    expect(bindings.all()).toStrictEqual({ ok: true, value: {} });
  });

  test('[CNBINH-BUS-U03] a failure of the service is the answer', async () => {
    const { handler } = machine();
    expect(await handler.handle({ agent: 'autor', connection: 'claude-code-casa' })).toStrictEqual({
      ok: false,
      error: {
        code: 'provider-mismatch',
        message: 'O agente autor roda no codex, e a conta claude-code-casa é do claude-code.',
      },
    });
  });
});
