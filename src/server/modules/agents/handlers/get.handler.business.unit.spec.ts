import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { DefinitionsRepository } from '../repositories/definitions.repository';
import { GetService } from '../services/get.service';
import { GetHandler } from './get.handler';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-agents-get-handler-'));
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

describe('GetHandler', () => {
  test('[AGGETH-BUS-U01] answers the agent of the slug', async () => {
    const dir = root();
    mkdirSync(join(dir, 'agents'));
    mkdirSync(join(dir, 'agents/writer'), { recursive: true });
    writeFileSync(
      join(dir, 'agents/writer/agent.md'),
      '---\nname: Escritor\nruntime:\n  provider: codex\n  model: gpt-5\n  reasoningEffort: minimal\n  approvalPolicy: untrusted\n  sandbox: danger-full-access\n---\n\nEscreva.\n',
    );
    expect(await handler(dir).handle({ slug: 'writer' })).toStrictEqual({
      ok: true,
      value: {
        name: 'Escritor',
        description: '',
        runtime: {
          provider: 'codex',
          model: 'gpt-5',
          reasoningEffort: 'minimal',
          approvalPolicy: 'untrusted',
          sandbox: 'danger-full-access',
        },
        slug: 'writer',
        systemPrompt: 'Escreva.\n',
      },
    });
  });

  test('[AGGETH-BUS-U02] an invalid agent file fails with its problems', async () => {
    const dir = root();
    mkdirSync(join(dir, 'agents'));
    mkdirSync(join(dir, 'agents/writer'), { recursive: true });
    writeFileSync(
      join(dir, 'agents/writer/agent.md'),
      '---\nname: Escritor\nruntime:\n  provider: codex\n  model: gpt-5\n  effort: low\n---\nEscreva.',
    );
    expect(await handler(dir).handle({ slug: 'writer' })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-agent',
        message:
          'agents/writer/agent.md: runtime.reasoningEffort: Invalid option: expected one of "minimal"|"low"|"medium"|"high"|"xhigh"|"max"; runtime.approvalPolicy: Invalid option: expected one of "untrusted"|"on-failure"|"on-request"|"never"; runtime.sandbox: Invalid option: expected one of "read-only"|"workspace-write"|"danger-full-access"; runtime: Unrecognized key: "effort"',
      },
    });
  });

  test('[AGGETH-BUS-U03] an agent without a file is not found', async () => {
    expect(await handler(root()).handle({ slug: 'ghost' })).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'agents/ghost/agent.md não existe.' },
    });
  });

  test('[AGGETH-BUS-U04] serves the agents:get operation', () => {
    expect(handler(root()).contract.channel).toBe('agents:get');
  });
});
