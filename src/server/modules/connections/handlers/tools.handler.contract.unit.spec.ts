import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { connectionsContract } from '../../../../shared/contracts/connections.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ok } from '../../../../shared/kernel/result';
import type { McpInventory } from '../../../../shared/schemas/mcp.schema';
import { ScriptedMock as ClaudeMock } from '../../../shared/providers/claude-code/mocks/scripted.mock';
import { ScriptedMock as CodexMock } from '../../../shared/providers/codex/mocks/scripted.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { MemoryMock } from '../../../shared/providers/secrets/mocks/memory.mock';
import { McpsRepository } from '../repositories/mcps.repository';
import { RegistryRepository } from '../repositories/registry.repository';
import { AccountService } from '../services/account.service';
import { RuntimeService } from '../services/runtime.service';
import { ToolsService } from '../services/tools.service';
import { ToolsHandler } from './tools.handler';

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const GITHUB = {
  name: 'github',
  transport: 'stdio' as const,
  command: 'npx',
  args: ['-y', 'server-github'],
  env: { GITHUB_TOKEN: 'ghp-1' },
};

const SEEN: McpInventory[] = [
  { server: 'github', status: 'failed', detail: 'sem token', tools: [] },
];

/** A conta `claude-casa` com o servidor `github`, e o Claude Code roteirizado. */
function handler(): ToolsHandler {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-tools-handler-'));
  dirs.push(dir);
  const documents = new FsAdapter(dir);
  const registry = new RegistryRepository(documents);
  registry.add({ id: 'claude-casa', provider: 'claude-code', label: 'Casa', auth: 'subscription' });
  const secrets = new MemoryMock({ 'mcp-claude-casa': JSON.stringify([GITHUB]) });
  const accounts = new AccountService(registry, secrets, documents, new McpsRepository(secrets));
  const runtimes = new RuntimeService(new ClaudeMock({ tools: ok(SEEN) }), new CodexMock());
  return new ToolsHandler(new ToolsService(accounts, runtimes));
}

describe('ToolsHandler (contract)', () => {
  test('[CNTOLH-CTR-U01] serves the tools operation of the connections contract', () => {
    expect(handler().contract).toBe(connectionsContract.tools);
  });

  test('[CNTOLH-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    expect(await dispatch(handler(), { id: 'claude-casa' })).toStrictEqual({
      ok: true,
      value: { id: 'claude-casa', servers: SEEN },
    });
  });
});
