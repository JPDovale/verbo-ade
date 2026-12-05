import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { agentsContract } from '../../../../shared/contracts/agents.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { DefinitionsRepository } from '../repositories/definitions.repository';
import { ListService } from '../services/list.service';
import { ListHandler } from './list.handler';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-agents-list-contract-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function handler(dir: string): ListHandler {
  return new ListHandler(
    new ListService(new DefinitionsRepository(new FsAdapter(dir), new FsAdapter('/'))),
  );
}

/** A revisão que o disco dá ao arquivo: os 16 primeiros dígitos do sha256 do conteúdo. */
function revisionAt(dir: string, path: string): string {
  return createHash('sha256')
    .update(readFileSync(join(dir, path)))
    .digest('hex')
    .slice(0, 16);
}

describe('ListHandler (contract)', () => {
  test('[AGLISH-CTR-U01] serves the list operation of the agents contract', () => {
    expect(handler(root()).contract).toBe(agentsContract.list);
  });

  test('[AGLISH-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    const dir = root();
    mkdirSync(join(dir, 'agents'));
    mkdirSync(join(dir, 'agents/writer'), { recursive: true });
    writeFileSync(
      join(dir, 'agents/writer/agent.md'),
      '---\nname: Escritor\ndescription: Escreve.\nruntime:\n  provider: codex\n  model: gpt-5\n  reasoningEffort: low\n  approvalPolicy: never\n  sandbox: read-only\n---\nEscreva.',
    );
    writeFileSync(join(dir, 'agents/README'), '');
    expect(await dispatch(handler(dir), {})).toStrictEqual({
      ok: true,
      value: {
        agents: [
          {
            name: 'Escritor',
            description: 'Escreve.',
            runtime: {
              provider: 'codex',
              model: 'gpt-5',
              reasoningEffort: 'low',
              approvalPolicy: 'never',
              sandbox: 'read-only',
            },
            slug: 'writer',
            systemPrompt: 'Escreva.',
          },
        ],
        invalid: [
          {
            scope: 'config',
            path: 'agents/README',
            message: 'agents/README: a pasta agents só guarda uma pasta por agente.',
          },
        ],
        revisions: { writer: revisionAt(dir, 'agents/writer/agent.md') },
      },
    });
  });

  test('[AGLISH-CTR-U03] an empty folder answers empty lists', async () => {
    expect(await dispatch(handler(root()), {})).toStrictEqual({
      ok: true,
      value: { agents: [], invalid: [], revisions: {} },
    });
  });
});
