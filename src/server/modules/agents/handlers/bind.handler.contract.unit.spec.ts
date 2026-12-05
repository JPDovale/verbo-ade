import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { connectionsContract } from '../../../../shared/contracts/connections.contract';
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

describe('BindHandler (contract)', () => {
  test('[CNBINH-CTR-U01] serves the bind operation of the connections contract', () => {
    expect(machine().handler.contract).toBe(connectionsContract.bind);
  });

  test('[CNBINH-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    expect(
      await dispatch(machine().handler, { agent: 'autor', connection: 'codex-trabalho' }),
    ).toStrictEqual({
      ok: true,
      value: { agent: 'autor', connection: 'codex-trabalho' },
    });
  });
});
