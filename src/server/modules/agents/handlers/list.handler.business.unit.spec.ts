import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { AppError } from '../../../../shared/kernel/error';
import { fail, type Result } from '../../../../shared/kernel/result';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import type { Entry } from '../../../shared/providers/documents/documents.provider';
import { DefinitionsRepository } from '../repositories/definitions.repository';
import { ListService } from '../services/list.service';
import { ListHandler } from './list.handler';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-agents-list-handler-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const unreadable: AppError = { code: 'unreadable', message: 'Sem acesso à pasta.' };

/** Uma pasta que não se deixa listar. */
class UnlistableAdapter extends FsAdapter {
  override list(_folder: string): Result<readonly Entry[], AppError> {
    return fail(unreadable);
  }
}

/** A revisão que o disco dá ao arquivo: os 16 primeiros dígitos do sha256 do conteúdo. */
function revisionAt(dir: string, path: string): string {
  return createHash('sha256')
    .update(readFileSync(join(dir, path)))
    .digest('hex')
    .slice(0, 16);
}

describe('ListHandler', () => {
  test('[AGLISH-BUS-U01] answers the agents of the folder and the files that are not one', async () => {
    const dir = root();
    mkdirSync(join(dir, 'agents/drafts'), { recursive: true });
    mkdirSync(join(dir, 'agents/reviewer'), { recursive: true });
    writeFileSync(
      join(dir, 'agents/reviewer/agent.md'),
      '---\nname: Revisor\nruntime:\n  provider: claude-code\n  model: sonnet\n  effort: low\n  permissionMode: plan\n---\nRevise.',
    );
    const handler = new ListHandler(
      new ListService(new DefinitionsRepository(new FsAdapter(dir), new FsAdapter('/'))),
    );
    expect(await handler.handle({})).toStrictEqual({
      ok: true,
      value: {
        agents: [
          {
            name: 'Revisor',
            description: '',
            runtime: {
              provider: 'claude-code',
              model: 'sonnet',
              effort: 'low',
              permissionMode: 'plan',
            },
            slug: 'reviewer',
            systemPrompt: 'Revise.',
          },
        ],
        invalid: [
          {
            scope: 'config',
            path: 'agents/drafts/agent.md',
            message: 'agents/drafts/agent.md não existe.',
          },
        ],
        revisions: { reviewer: revisionAt(dir, 'agents/reviewer/agent.md') },
      },
    });
  });

  test('[AGLISH-BUS-U02] a folder that cannot be listed fails the same way', async () => {
    const handler = new ListHandler(
      new ListService(new DefinitionsRepository(new UnlistableAdapter(root()), new FsAdapter('/'))),
    );
    expect(await handler.handle({})).toStrictEqual({ ok: false, error: unreadable });
  });

  test('[AGLISH-BUS-U03] serves the agents:list operation', () => {
    const handler = new ListHandler(
      new ListService(new DefinitionsRepository(new FsAdapter(root()), new FsAdapter('/'))),
    );
    expect(handler.contract.channel).toBe('agents:list');
  });
});
