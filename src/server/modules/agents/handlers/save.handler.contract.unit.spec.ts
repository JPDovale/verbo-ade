import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { agentsContract } from '../../../../shared/contracts/agents.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { DefinitionsRepository } from '../repositories/definitions.repository';
import { SaveService } from '../services/save.service';
import { SaveHandler } from './save.handler';
import { ScriptedMock } from '../../../shared/providers/harness/mocks/scripted.mock';
import { RuntimeService } from '../../connections/services/runtime.service';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-agents-save-contract-'));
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

describe('SaveHandler (contract)', () => {
  test('[AGSAVH-CTR-U01] serves the save operation of the agents contract', () => {
    expect(handler(root()).contract).toBe(agentsContract.save);
  });

  test('[AGSAVH-CTR-U02] what comes back through the IPC is the agent with the defaults of the contract', async () => {
    expect(
      await dispatch(handler(root()), {
        name: 'Revisor',
        runtime: {
          provider: 'claude-code',
          model: 'sonnet',
          effort: 'high',
          permissionMode: 'auto',
        },
        slug: 'reviewer',
        systemPrompt: 'Revise.',
      }),
    ).toStrictEqual({
      ok: true,
      value: {
        name: 'Revisor',
        description: '',
        runtime: {
          provider: 'claude-code',
          model: 'sonnet',
          effort: 'high',
          permissionMode: 'auto',
        },
        slug: 'reviewer',
        systemPrompt: 'Revise.',
      },
    });
  });

  test('[AGSAVH-CTR-U03] what was saved through the IPC reads back the same', async () => {
    const dir = root();
    const agent = {
      name: 'Escritor',
      description: 'Escreve.',
      runtime: {
        provider: 'codex',
        model: 'gpt-5',
        reasoningEffort: 'max',
        approvalPolicy: 'on-failure',
        sandbox: 'read-only',
      },
      slug: 'writer',
      systemPrompt: 'Escreva.\n\nCom calma.\n',
    } as const;
    expect(await dispatch(handler(dir), agent)).toStrictEqual({ ok: true, value: agent });
    expect(
      new DefinitionsRepository(new FsAdapter(dir), new FsAdapter('/')).read('writer'),
    ).toStrictEqual({
      ok: true,
      value: agent,
    });
  });
});
