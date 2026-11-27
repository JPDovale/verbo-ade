import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { agentsContract } from '../../../../shared/contracts/agents.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { BindingsRepository } from '../../connections/repositories/bindings.repository';
import { DefinitionsRepository } from '../repositories/definitions.repository';
import { RemoveService } from '../services/remove.service';
import { RemoveHandler } from './remove.handler';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-agents-remove-contract-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function handler(config: string): RemoveHandler {
  return new RemoveHandler(
    new RemoveService(
      new DefinitionsRepository(new FsAdapter(config), new FsAdapter('/')),
      new BindingsRepository(new FsAdapter(root())),
    ),
  );
}

describe('RemoveHandler (contract)', () => {
  test('[AGREMH-CTR-U01] serves the remove operation of the agents contract', () => {
    expect(handler(root()).contract).toBe(agentsContract.remove);
  });

  test('[AGREMH-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    const config = root();
    mkdirSync(join(config, 'agents'));
    mkdirSync(join(config, 'agents/reviewer'), { recursive: true });
    writeFileSync(
      join(config, 'agents/reviewer/agent.md'),
      '---\nname: Revisor\nruntime:\n  provider: claude-code\n  model: sonnet\n  effort: low\n  permissionMode: plan\n---\nRevise.',
    );
    expect(await dispatch(handler(config), { slug: 'reviewer' })).toStrictEqual({
      ok: true,
      value: { slug: 'reviewer' },
    });
  });
});
