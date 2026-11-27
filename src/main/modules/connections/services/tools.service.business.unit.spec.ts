import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import type { McpInventory } from '../../../../shared/schemas/mcp.schema';
import { ScriptedMock as ClaudeMock } from '../../../shared/providers/claude-code/mocks/scripted.mock';
import { ScriptedMock as CodexMock } from '../../../shared/providers/codex/mocks/scripted.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { MemoryMock } from '../../../shared/providers/secrets/mocks/memory.mock';
import { McpsRepository } from '../repositories/mcps.repository';
import { RegistryRepository } from '../repositories/registry.repository';
import { AccountService } from './account.service';
import { RuntimeService } from './runtime.service';
import { ToolsService } from './tools.service';

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const GITHUB = {
  name: 'github',
  transport: 'stdio' as const,
  command: 'npx',
  args: ['-y', 'server-github'],
  env: {},
};

const SEEN: McpInventory[] = [
  {
    server: 'github',
    status: 'connected',
    tools: [{ name: 'create_issue', description: 'Abre uma issue' }],
  },
];

/** A conta `codex-trabalho` com o servidor `github`, e o Codex roteirizado. */
function world(codex: CodexMock): { dir: string; service: ToolsService } {
  const dir = mkdtempSync(join(tmpdir(), 'imago-tools-'));
  dirs.push(dir);
  const documents = new FsAdapter(dir);
  const registry = new RegistryRepository(documents);
  registry.add({
    id: 'codex-trabalho',
    provider: 'codex',
    label: 'Trabalho',
    auth: 'subscription',
  });
  const secrets = new MemoryMock({ 'mcp-codex-trabalho': JSON.stringify([GITHUB]) });
  const accounts = new AccountService(registry, secrets, documents, new McpsRepository(secrets));
  return { dir, service: new ToolsService(accounts, new RuntimeService(new ClaudeMock(), codex)) };
}

describe('ToolsService', () => {
  test('[CNTOLS-BUS-U01] asks the provider of the account about its MCP servers', async () => {
    const codex = new CodexMock({ tools: ok(SEEN) });
    const { dir, service } = world(codex);
    expect(await service.execute('codex-trabalho')).toStrictEqual({
      ok: true,
      value: { id: 'codex-trabalho', servers: SEEN },
    });
    expect(codex.calls).toStrictEqual([
      {
        method: 'tools',
        account: { home: join(dir, 'connections/codex-trabalho/home'), apiKey: undefined },
        servers: [GITHUB],
      },
    ]);
  });

  test('[CNTOLS-BUS-U02] a provider that cannot list, or an unknown account, fail', async () => {
    const broken = { code: 'tools-unavailable', message: 'O Codex não listou os MCPs.' };
    expect(
      await world(new CodexMock({ tools: fail(broken) })).service.execute('codex-trabalho'),
    ).toStrictEqual({ ok: false, error: broken });
    expect(await world(new CodexMock()).service.execute('codex-fantasma')).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'Não há conta "codex-fantasma".' },
    });
  });
});
