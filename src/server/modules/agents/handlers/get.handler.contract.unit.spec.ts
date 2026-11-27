import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { agentsContract } from '../../../../shared/contracts/agents.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { DefinitionsRepository } from '../repositories/definitions.repository';
import { GetService } from '../services/get.service';
import { GetHandler } from './get.handler';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-agents-get-contract-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function handler(dir: string): GetHandler {
  return new GetHandler(
    new GetService(new DefinitionsRepository(new FsAdapter(dir), new FsAdapter('/'))),
  );
}

describe('GetHandler (contract)', () => {
  test('[AGGETH-CTR-U01] serves the get operation of the agents contract', () => {
    expect(handler(root()).contract).toBe(agentsContract.get);
  });

  test('[AGGETH-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    const dir = root();
    mkdirSync(join(dir, 'agents'));
    mkdirSync(join(dir, 'agents/reviewer'), { recursive: true });
    writeFileSync(
      join(dir, 'agents/reviewer/agent.md'),
      '---\nname: Revisor\ndescription: Revisa.\nruntime:\n  provider: claude-code\n  model: opus\n  effort: xhigh\n  permissionMode: acceptEdits\n  disallowedTools: [Bash]\n---\nRevise.',
    );
    expect(await dispatch(handler(dir), { slug: 'reviewer' })).toStrictEqual({
      ok: true,
      value: {
        name: 'Revisor',
        description: 'Revisa.',
        runtime: {
          provider: 'claude-code',
          model: 'opus',
          effort: 'xhigh',
          permissionMode: 'acceptEdits',
          allowedTools: [],
          disallowedTools: ['Bash'],
        },
        slug: 'reviewer',
        systemPrompt: 'Revise.',
      },
    });
  });

  test('[AGGETH-CTR-U03] a failure comes back through the IPC as it is', async () => {
    expect(await dispatch(handler(root()), { slug: 'ghost' })).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'agents/ghost/agent.md não existe.' },
    });
  });
});
